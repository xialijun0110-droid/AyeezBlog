package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Cipher;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import java.security.KeyFactory;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.concurrent.atomic.AtomicLong;
import java.util.Base64;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class PasswordTransportTest {
    static String encrypt(PasswordTransport transport, String path, String password) throws Exception {
        var response = transport.issue();
        assertEquals("no-store", response.getHeaders().getCacheControl());
        var data = response.getBody();
        String challenge = data.get("challenge");
        var key = KeyFactory.getInstance("RSA").generatePublic(
                new X509EncodedKeySpec(Base64.getDecoder().decode(data.get("publicKey"))));
        var cipher = Cipher.getInstance("RSA/ECB/OAEPPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key, new OAEPParameterSpec("SHA-256", "MGF1",
                MGF1ParameterSpec.SHA256, new PSource.PSpecified((path + ":" + challenge).getBytes(UTF_8))));
        return challenge + "." + Base64.getEncoder().encodeToString(cipher.doFinal(password.getBytes(UTF_8)));
    }

    @Test void roundTripAndRejectInvalidSubmissions() throws Exception {
        var clock = new AtomicLong();
        var transport = new PasswordTransport(clock::get);
        String path = "/auth/login/password";
        String password = "密".repeat(24);
        String encrypted = encrypt(transport, path, password);
        assertEquals(password, transport.decrypt(path, encrypted));
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, encrypted));
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, password));
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, null));
        String other = encrypt(transport, "/auth/register", password);
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, other));
        String damaged = encrypt(transport, path, password);
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, damaged.substring(0, 50)));
        String expired = encrypt(transport, path, password);
        clock.set(120_000L);
        assertThrows(ResponseStatusException.class, () -> transport.decrypt(path, expired));
    }
}
