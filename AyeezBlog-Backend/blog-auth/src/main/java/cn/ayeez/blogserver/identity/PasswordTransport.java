package cn.ayeez.blogserver.identity;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Cipher;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.MGF1ParameterSpec;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

import static cn.ayeez.blogserver.identity.AuthPolicy.require;
import static java.nio.charset.StandardCharsets.UTF_8;

@RestController
public class PasswordTransport {
    private static final int KEY_BITS = 2048;
    private static final long CHALLENGE_TTL_MS = 120_000;
    private static final int MAX_PENDING = 8192;
    private final LinkedHashMap<String, Long> pending = new LinkedHashMap<>();
    private final KeyPair keys;
    private final LongSupplier clock;

    public PasswordTransport() throws GeneralSecurityException {
        this(System::currentTimeMillis);
    }

    PasswordTransport(LongSupplier clock) throws GeneralSecurityException {
        this.clock = clock;
        // 进程内独立密钥，不复用登录令牌签名密钥。
        var generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(KEY_BITS);
        keys = generator.generateKeyPair();
    }

    @GetMapping("/auth/password-key")
    public ResponseEntity<Map<String,String>> issue() {
        String challenge = AuthPolicy.random();
        synchronized (pending) {
            long now = clock.getAsLong();
            while (!pending.isEmpty() && (pending.size() >= MAX_PENDING || pending.firstEntry().getValue() <= now)) {
                pending.pollFirstEntry();
            }
            pending.put(challenge, now + CHALLENGE_TTL_MS);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "publicKey", Base64.getEncoder().encodeToString(keys.getPublic().getEncoded()),
                "challenge", challenge));
    }

    public String decrypt(String path, String value) {
        require(value != null && value.length() <= 512, 400, "请刷新页面后重试密码加密");
        int separator = value.indexOf('.');
        require(separator > 0, 400, "请刷新页面后重试密码加密");
        String challenge = value.substring(0, separator);
        Long expires;
        synchronized (pending) {
            expires = pending.remove(challenge);
        }
        require(expires != null && expires > clock.getAsLong(), 400, "密码加密凭证已失效，请重新提交");
        try {
            byte[] encrypted = Base64.getDecoder().decode(value.substring(separator + 1));
            require(encrypted.length == KEY_BITS / 8, 400, "密码加密校验失败，请重新提交");
            // 与 Web Crypto 一致，主摘要与 MGF1 均使用 SHA-256，密文仅限本接口、本次提交。
            var label = new PSource.PSpecified((path + ":" + challenge).getBytes(UTF_8));
            var cipher = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");
            cipher.init(Cipher.DECRYPT_MODE, keys.getPrivate(),
                    new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, label));
            String password = UTF_8.newDecoder().decode(ByteBuffer.wrap(cipher.doFinal(encrypted))).toString();
            require(!password.isBlank(), 400, "请填写密码");
            return password;
        } catch (GeneralSecurityException | IllegalArgumentException | CharacterCodingException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "密码加密校验失败，请重新提交");
        }
    }
}
