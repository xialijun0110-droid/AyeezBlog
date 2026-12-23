package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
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
    private final LoginController api = new LoginController(policy, sessions, null, factors,
            passwords, null, registration, images);

    private HttpServletRequest request(String path) {
        return (HttpServletRequest) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class[]{HttpServletRequest.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "getRemoteAddr" -> "test";
                    case "getServletPath" -> path;
                    case "getHeader" -> null;
                    default -> throw new AssertionError(method.getName());
                });
    }

    @Test void bothLoginsRequireFreshImagesAndAdminStillNeedsTotp() throws Exception {
        var web = request("/auth/login/password");
        var admin = request("/admin/login");
        var body = new HashMap<>(Map.of("username", "reader", "password", password));
        assertThrows(ResponseStatusException.class, () -> api.login(body, web, null));
        assertThrows(ResponseStatusException.class, () -> api.login(body, admin, null));
        api.loginCaptcha(web);
        body.put("captchaId", "ticket");
        body.put("captcha", "0468");
        assertEquals(Map.of("next", "mfa"), api.login(body, web, null));
        assertThrows(ResponseStatusException.class, () -> api.login(body, admin, null));
        api.loginCaptcha(admin);
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> api.login(body, admin, null)).getStatusCode().value());
        body.put("code", "123456");
        api.loginCaptcha(admin);
        assertEquals(LoginController.ok(Map.of("method", "password+totp")), api.login(body, admin, null));
    }
}
