package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletResponse;
import java.lang.reflect.Proxy;
import java.util.Map;
import java.util.List;
import java.util.Collection;
import java.nio.ByteBuffer;
import org.apache.commons.codec.binary.Base32;
import org.apache.commons.codec.digest.HmacUtils;
import org.apache.commons.codec.digest.HmacAlgorithms;
import org.springframework.jdbc.core.ParameterizedPreparedStatementSetter;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class EnrollmentTest {
    private boolean bound;
    private int issued;
    private String purpose;
    private String proof;
    private int attempts;
    private int savedCodes;

    private final AuthPolicy policy = new AuthPolicy(new RegistrationTest.Quotas() {
        @Override public <T> List<T> queryForList(String sql, Class<T> type, Object... args) {
            assertTrue(sql.contains("role=1 and status=1 for update"));
            return List.of(type.cast(1L));
        }
        @Override public int update(String sql, Object... args) {
            if (sql.contains("attempts=attempts+1")) attempts++;
            if (sql.startsWith("insert into auth_factor")) bound = true;
            return 1;
        }
        @Override public <T> int[][] batchUpdate(String sql, Collection<T> args, int size,
                                                ParameterizedPreparedStatementSetter<T> setter) {
            assertTrue(sql.startsWith("insert into auth_recovery"));
            savedCodes = args.size();
            return new int[0][];
        }
    }, event -> {}, "http://localhost:45173", Base64.getEncoder().encodeToString(new byte[32])) {
        @Override String ticket(String kind, String subject, String value, int ttl) {
            assertEquals(300, ttl);
            purpose = kind;
            proof = value;
            return "test-ticket";
        }
        @Override Map<String,Object> challenge(String raw, String kind) {
            require(kind.equals(purpose) && attempts < 5, 400, "验证已过期");
            return Map.of("subject", "1", "proof", proof);
        }
    };
    private final Factors factors = new Factors(policy, "", "") {
        @Override boolean enabled(long id) { return bound; }
    };
    private final Sessions sessions = new Sessions(policy, factors) {
        @Override Map<String,Object> issue(Account a, String method, jakarta.servlet.http.HttpServletRequest req,
                                          HttpServletResponse res) {
            issued++;
            return Map.of("next", "ok");
        }
    };
    private final Sessions.Account admin = new Sessions.Account(1,"test",null,1,true,null);

    @Test void onlyUnboundAdminWithPasswordCanStartEnrollment() {
        var reader = new Sessions.Account(2,"reader",null,0,true,null);
        assertEquals("ok", sessions.start(reader, "register", null, null).get("next"));
        assertThrows(ResponseStatusException.class, () -> sessions.start(admin, "github", null, null));
        assertThrows(ResponseStatusException.class, () -> sessions.start(admin, "email", null, null));
        var response = sessions.start(admin, "password", null, null);
        assertEquals("enroll", response.get("next"));
        assertTrue(((Map<?,?>) response.get("setup")).containsKey("path"));
        assertEquals("first-setup", purpose);
        assertEquals(1, issued);
        assertThrows(ResponseStatusException.class, () -> factors.enable(1,"test-ticket","123456"));
        bound = true;
        assertThrows(ResponseStatusException.class, () -> factors.enroll("test-ticket","123456"));
        var out = (HttpServletResponse) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class[]{HttpServletResponse.class}, (obj,method,args) -> null);
        assertEquals(Map.of("next","mfa"), sessions.start(admin,"password",null,out));
        assertEquals(1, issued);
    }

    @Test void successfulFirstSetupReturnsTenCodesWithoutSigningInOrAllowingReplacement() {
        var setup = factors.beginFirst(1);
        byte[] secret = new Base32().decode(setup.get("secret").toString());
        byte[] counter = ByteBuffer.allocate(8).putLong(AuthPolicy.now() / 30).array();
        byte[] mac = new HmacUtils(HmacAlgorithms.HMAC_SHA_1, secret).hmac(counter);
        int value = ByteBuffer.wrap(mac, mac[19] & 15, 4).getInt() & Integer.MAX_VALUE;
        String digits = String.format(java.util.Locale.ROOT, "%06d", value % 1000000);
        var codes = factors.enroll("test-ticket", digits);
        assertEquals(10, savedCodes);
        assertEquals(10, codes.stream().distinct().count());
        assertEquals(0, issued);
        assertThrows(ResponseStatusException.class, () -> factors.enroll("test-ticket", digits));
    }

    @Test void firstSetupDoesNotAcceptRegularTicketsAndLimitsAttempts() {
        factors.begin(1);
        assertThrows(ResponseStatusException.class, () -> factors.enroll("test-ticket","bad"));
        factors.beginFirst(1);
        for (int i=0; i<5; i++) {
            assertThrows(ResponseStatusException.class, () -> factors.enroll("test-ticket","bad"));
        }
        assertEquals(5, attempts);
        var failure = assertThrows(ResponseStatusException.class, () -> factors.enroll("test-ticket","123456"));
        assertEquals("验证已过期", failure.getReason());
        assertEquals(0, issued);
    }
}
