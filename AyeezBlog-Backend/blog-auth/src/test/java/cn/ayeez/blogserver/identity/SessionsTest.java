package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class SessionsTest {
    private static final Sessions.Account ADMIN = new Sessions.Account(42, "admin", null, 1, true, null);
    private final List<String> cookies = new ArrayList<>();

    @Test
    void passwordAfterResetRequiresEnrollmentWithoutGrantingAccess() {
        var result = sessions(false).start(ADMIN, "password", null, null);
        assertEquals("enroll", result.get("next"));
        var setup = assertInstanceOf(Map.class, result.get("setup"));
        assertEquals("challenge", setup.get("ticket"));
        assertFalse(setup.get("path").toString().isBlank());
        assertTrue(cookies.isEmpty());
    }

    @Test
    void githubAdminMustVerifySecondFactorBeforeReceivingSession() {
        var result = sessions(true).start(ADMIN, "github", null, null);
        assertEquals(Map.of("next", "mfa"), result);
        assertEquals(List.of("xia-step=challenge"), cookies);
    }

    @Test
    void githubAdminWithoutAuthenticatorMustEnrollThroughPasswordLogin() {
        var sessions = sessions(false);
        var error = assertThrows(ResponseStatusException.class,
                () -> sessions.start(ADMIN, "github", null, null));
        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        assertTrue(cookies.isEmpty());
    }

    private Sessions sessions(boolean enrolled) {
        // 只模拟启动时的空表检查，避免测试依赖数据库或真实验证器。
        var db = new JdbcTemplate() {
            @Override public List<Map<String, Object>> queryForList(String sql) { return List.of(); }
            @Override public void query(String sql, RowCallbackHandler handler) {}
        };
        var policy = new AuthPolicy(db, event -> {}, "https://test.invalid",
                Base64.getEncoder().encodeToString(AuthPolicy.bytes(32))) {
            @Override String ticket(String purpose, String subject, String proof, int ttl) {
                assertEquals(enrolled ? "mfa" : "first-setup", purpose);
                assertEquals(Long.toString(ADMIN.id()), subject);
                assertEquals(300, ttl);
                if (enrolled) assertEquals("github", proof);
                return "challenge";
            }
        };
        var factors = new Factors(policy) {
            @Override boolean enabled(long id) { return enrolled; }
        };
        return new Sessions(policy, factors) {
            @Override void set(HttpServletResponse res, String name, String value, long ttl) {
                cookies.add(name + "=" + value);
            }
            @Override Map<String, Object> issue(Account account, String method,
                                                HttpServletRequest req, HttpServletResponse res) {
                return fail("通过动态码验证前不得签发管理员会话");
            }
        };
    }
}
