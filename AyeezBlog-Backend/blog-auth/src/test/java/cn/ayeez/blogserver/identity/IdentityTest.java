package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class IdentityTest {
    private static final byte[] RFC6238 = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);

    @Test void verifiesTotpWithOneStepTolerance() {
        assertEquals(1, Factors.step(RFC6238, "287082", 59));
        assertEquals(1, Factors.step(RFC6238, "287082", 60));
        assertEquals(-1, Factors.step(RFC6238, "287082", 90));
        assertEquals(-1, Factors.step(RFC6238, null, 59));
        assertEquals(-1, Factors.step(RFC6238, "94287082", 59));
    }

    @Test void normalizesMailboxAndRejectsHeaderCharacters() {
        assertEquals("xia+blog@example.org", MailCodes.email(Map.of("email","Xia+Blog@EXAMPLE.org")));
        assertThrows(ResponseStatusException.class,
                () -> MailCodes.email(Map.of("email","a@example.org\r\nBCC:b@example.org")));
    }

    @Test void invalidFeatureFlagCannotLeaveAdminRoutesUnprotected() {
        assertDoesNotThrow(() -> new AuthModeGuard("true"));
        assertDoesNotThrow(() -> new AuthModeGuard("false"));
        assertThrows(IllegalStateException.class, () -> new AuthModeGuard("1"));
    }
}
