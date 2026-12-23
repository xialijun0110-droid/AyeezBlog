package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static cn.ayeez.blogserver.identity.ImageCaptcha.Purpose.*;

class RegistrationTest {
    private ImageCaptcha images(Policy policy) {
        return new ImageCaptcha(policy, new Registration(policy));
    }

    // 用内存凭证模拟一次性领取，不在运行服务上暴露答案或测试后门。
    static class Quotas extends JdbcTemplate {
        final Map<String,Map<String,Object>> data = new java.util.HashMap<>();
        @Override public java.util.List<Map<String,Object>> queryForList(String sql) { return java.util.List.of(); }
        @Override public <T> java.util.List<T> queryForList(String sql,Class<T> type) { return java.util.List.of(); }
        @Override public void query(String sql,org.springframework.jdbc.core.RowCallbackHandler h) {}
        @Override public java.util.List<Map<String,Object>> queryForList(String sql,Object... args) {
            var row = data.get(args[0]);
            return row == null ? java.util.List.of() : java.util.List.of(row);
        }
        @Override public int update(String sql, Object... args) {
            if (sql.startsWith("update auth_quota")) {
                data.put((String)args[2],Map.of("hits",args[0],"expires",args[1]));
            } else if (sql.startsWith("delete from auth_quota")) {
                data.remove(args[0]);
            }
            return 1;
        }
    }

    static class Policy extends AuthPolicy {
        private String proof;
        private boolean consumed;
        private String expectedPurpose = REGISTER.ticket;
        Policy() {
            super(new Quotas(), event -> {}, "http://localhost:45173", Base64.getEncoder().encodeToString(new byte[32]));
            registration=true;
        }
        @Override void limit(String name, int max, int seconds) {}
        @Override String ticket(String purpose, String salt, String digest, int ttl) {
            assertEquals(120, ttl);
            expectedPurpose=purpose;
            consumed=false;
            proof=digest;
            return "ticket";
        }
        @Override Map<String,Object> challenge(String id, String purpose) {
            require(expectedPurpose.equals(purpose) && !consumed && "ticket".equals(id),400,"过期");
            return Map.of("subject","test","proof",digest("test:0468"));
        }
        @Override void consume(String id) { consumed=true; }
    }
    @Test void generatesFourDecimalDigits() {
        for (int i = 0; i < 100; i++) {
            assertTrue(ImageCaptcha.generateCode().matches("[0-9]{4}"));
        }
    }

    @Test void imageDoesNotExposeAnswer() throws Exception {
        var db=new Policy();
        var registration=images(db);
        var r=registration.issue(REGISTER, "127.0.0.1");
        assertEquals(java.util.Set.of("id","image","ttl"),r.keySet());
        assertEquals(64,db.proof.length());
        var image=ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(
                r.get("image").toString().split(",")[1])));
        assertEquals(152,image.getWidth());
        assertEquals(48,image.getHeight());
    }

    @Test void validAnswerCanBeUsedOnce() {
        var registration=images(new Policy());
        var body=Map.of("captchaId","ticket","captcha","0468");
        registration.verify(REGISTER, body,"127.0.0.1");
        assertThrows(ResponseStatusException.class,()->registration.verify(REGISTER, body,"127.0.0.1"));
    }

    @Test void wrongOrMissingAnswersFailClosed() {
        var policy=new Policy();
        var registration=images(policy);
        assertThrows(ResponseStatusException.class,()->registration.verify(REGISTER, Map.of(),"local"));
        assertThrows(ResponseStatusException.class,()->registration.verify(REGISTER,
                Map.of("captchaId","ticket","captcha","1456"),"local"));
        assertTrue(policy.consumed);
        policy.registration=false;
        assertThrows(ResponseStatusException.class,()->registration.issue(REGISTER, "local"));
    }

    @Test void limitSurvivesNewImagesAndResetsOnSuccessOrExpiry() throws Exception {
        var policy = new Policy();
        var signup = images(policy);
        var wrong = Map.of("captchaId","ticket","captcha","1456");
        var correct = Map.of("captchaId","ticket","captcha","0468");
        for (int i = 1; i < 5; i++) {
            policy.consumed = false;
            var error = assertThrows(ResponseStatusException.class, () -> signup.verify(REGISTER, wrong,"test"));
            assertTrue(error.getReason().contains((5-i) + " 次"));
            signup.issue(REGISTER, "test");
        }
        policy.consumed = false;
        var locked = assertThrows(ImageCaptcha.CaptchaLocked.class, () -> signup.verify(REGISTER, wrong,"test"));
        assertEquals(429,locked.getStatusCode().value());
        assertEquals("600",new IdentityErrors().captchaLocked(locked).getHeaders().getFirst("Retry-After"));
        assertThrows(ImageCaptcha.CaptchaLocked.class, () -> signup.issue(REGISTER, "test"));
        policy.consumed = false;
        assertThrows(ImageCaptcha.CaptchaLocked.class, () -> signup.verify(REGISTER, correct,"test"));
        signup.issue(REGISTER, "another");
        var quotas = (Quotas)policy.db;
        quotas.data.replaceAll((k,v) -> Map.of("hits",5,"expires",AuthPolicy.now()-1));
        signup.issue(REGISTER, "test");
        assertThrows(ResponseStatusException.class, () -> signup.verify(REGISTER, wrong,"test"));
        policy.consumed = false;
        signup.verify(REGISTER, correct,"test");
        assertTrue(quotas.data.isEmpty());
    }

    @Test void loginIsIndependentOfRegistrationAndCannotReuseItsImage() throws Exception {
        var policy = new Policy();
        var captcha = images(policy);
        var body = Map.of("captchaId", "ticket", "captcha", "0468");
        captcha.issue(REGISTER, "ip");
        assertThrows(ResponseStatusException.class, () -> captcha.verify(LOGIN, body, "ip"));
        captcha.verify(REGISTER, body, "ip");
        policy.registration = false;
        assertThrows(ResponseStatusException.class, () -> captcha.issue(REGISTER, "ip"));
        captcha.issue(LOGIN, "ip");
        captcha.verify(LOGIN, body, "ip");
        assertThrows(ResponseStatusException.class, () -> captcha.verify(LOGIN, body, "ip"));
    }

    @Test void loginLockIsSharedAcrossRequestsButNotWithRegistration() throws Exception {
        var policy = new Policy();
        var captcha = images(policy);
        var wrong = Map.of("captchaId", "ticket", "captcha", "1456");
        for (int i=1; i<=5; i++) {
            captcha.issue(LOGIN, "ip");
            var failure = assertThrows(ResponseStatusException.class, () -> images(policy).verify(LOGIN, wrong, "ip"));
            assertEquals(i < 5 ? 400 : 429, failure.getStatusCode().value());
        }
        assertThrows(ImageCaptcha.CaptchaLocked.class, () -> captcha.issue(LOGIN, "ip"));
        assertThrows(ImageCaptcha.CaptchaLocked.class, () -> captcha.verify(LOGIN, wrong, "ip"));
        captcha.issue(LOGIN, "other");
        captcha.issue(REGISTER, "ip");
        captcha.verify(REGISTER, Map.of("captchaId","ticket","captcha","0468"), "ip");
        assertThrows(ImageCaptcha.CaptchaLocked.class, () -> captcha.issue(LOGIN, "ip"));
    }
}
