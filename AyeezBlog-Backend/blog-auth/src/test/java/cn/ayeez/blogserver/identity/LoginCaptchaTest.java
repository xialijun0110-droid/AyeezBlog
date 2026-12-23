package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class LoginCaptchaTest {
    private final RegistrationTest.Policy policy = new RegistrationTest.Policy();
    private final Registration registration = new Registration(policy);
    private final ImageCaptcha images = new ImageCaptcha(policy, registration);
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(4);
    private final String password = AuthPolicy.random();
    private final String hash = passwords.encode(password);

    // 独立测试账号，不连接运行中的数据库，也不修改真实管理员验证器。
    private final Factors factors = new Factors(policy, "", "") {
        @Override boolean verify(long id, String code) { return "123456".equals(code); }
    };
    private final Sessions sessions = new Sessions(policy, factors) {
        @Override Account find(String key, Object value) {
            return new Account(1, "reader", null, 1, true, hash);
        }
        @Override Map<String,Object> start(Account a, String method, HttpServletRequest req, HttpServletResponse res) {
            return Map.of("next", "mfa");
        }
        @Override Map<String,Object> issue(Account a, String method, HttpServletRequest req, HttpServletResponse res) {
            return Map.of("method", method);
        }
    };
    LoginCaptchaTest() throws java.security.GeneralSecurityException {}

    private final PasswordTransport transport = new PasswordTransport();
    private final LoginController api = new LoginController(policy, sessions, null, factors,
            passwords, null, registration, images, transport);

    private Object login(Map<String,String> body, HttpServletRequest request) throws Exception {
        body.put("password", PasswordTransportTest.encrypt(transport, request.getServletPath(), password));
        return api.login(body, request, null);
    }

    private HttpServletRequest request(String path) {
        return (HttpServletRequest) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class[]{HttpServletRequest.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "getRemoteAddr" -> "test";
                    case "getServletPath" -> path;
                    case "getSession" -> Proxy.newProxyInstance(getClass().getClassLoader(),
                            new Class[]{HttpSession.class}, (session, call, values) -> {
                                assertEquals("setAttribute", call.getName());
                                assertEquals("xia-link", values[0]);
                                assertEquals("oauth-ticket", values[1]);
                                return null;
                            });
                    case "getHeader" -> null;
                    default -> throw new AssertionError(method.getName());
                });
    }

    @Test void onlyExplicitGithubLoginSkipsProviderCaptcha() {
        var env = new StandardEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource("test", Map.of(
                "xia.auth.github.id", "test", "xia.auth.github.secret", "test",
                "xia.auth.google.id", "test", "xia.auth.google.secret", "test")));
        var oauth = new RegistrationTest.Policy() {
            @Override String ticket(String purpose, String subject, String proof, int ttl) {
                assertEquals("oauth", purpose);
                assertEquals("login", subject);
                assertEquals("github", proof);
                return "oauth-ticket";
            }
        };
        var providers = new Providers(oauth, env, sessions, null, registration, images);
        var github = request("/auth/provider/github");
        var login = Map.of("intent", "login");
        assertEquals(Map.of("url", oauth.issuer + "/oauth2/authorization/github"),
                providers.prepare("github", login, github));
        assertThrows(ResponseStatusException.class, () -> providers.prepare("github", Map.of(), github));
        assertThrows(ResponseStatusException.class, () -> providers.prepare("github", Map.of("intent", "register"), github));
        assertThrows(ResponseStatusException.class, () -> providers.prepare("google", login, request("/auth/provider/google")));
    }

    @Test void bothLoginsRequireFreshImagesAndAdminStillNeedsTotp() throws Exception {
        var web = request("/auth/login/password");
        var admin = request("/admin/login");
        var body = new HashMap<>(Map.of("username", "reader"));
        assertThrows(ResponseStatusException.class, () -> login(body, web));
        assertThrows(ResponseStatusException.class, () -> login(body, admin));
        api.loginCaptcha(web);
        body.put("captchaId", "ticket");
        body.put("captcha", "0468");
        assertEquals(Map.of("next", "mfa"), login(body, web));
        assertThrows(ResponseStatusException.class, () -> login(body, admin));
        api.loginCaptcha(admin);
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> login(body, admin)).getStatusCode().value());
        body.put("code", "123456");
        api.loginCaptcha(admin);
        assertEquals(LoginController.ok(Map.of("method", "password+totp")), login(body, admin));
    }
}
