package cn.ayeez.blogserver.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Font;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;

@Service
@ConditionalOnProperty(name="xia.auth.enabled", havingValue="true")
class ImageCaptcha {
    enum Purpose {
        REGISTER("signup-image"), LOGIN("login-image");
        final String ticket;

        Purpose(String ticket) { this.ticket = ticket; }
    }

    private final Registration registration;
    private static final int TTL = 120;
    private static final int MAX_ERRORS = 5;
    private static final int COOLDOWN = 600;
    private final AuthPolicy policy;

    static final class CaptchaLocked extends ResponseStatusException {
        final long seconds;

        CaptchaLocked(long seconds) {
            super(HttpStatus.TOO_MANY_REQUESTS, "图形验证码输错次数过多，请稍后重试");
            this.seconds = seconds;
        }
    }

    private String quotaKey(Purpose purpose, String address) {
        return policy.digest(purpose.ticket + "-errors:" + address);
    }

    private int failures(String key) {
        var rows = policy.db.queryForList("select hits,expires from auth_quota where digest=?", key);
        if (rows.isEmpty()) return 0;
        var row = rows.getFirst();
        long remaining = ((Number) row.get("expires")).longValue() - now();
        if (remaining <= 0) return 0;
        int hits = ((Number) row.get("hits")).intValue();
        if (hits >= MAX_ERRORS) throw new CaptchaLocked(remaining);
        return hits;
    }

    ImageCaptcha(AuthPolicy policy, Registration registration) {
        this.policy = policy;
        this.registration = registration;
    }

    Map<String,Object> issue(Purpose purpose, String address) throws IOException {
        require(purpose != Purpose.REGISTER || registration.open(), 403, "暂未开放注册");
        AuthConnections.read(() -> failures(quotaKey(purpose, address)));
        policy.limit(purpose.ticket + ":issue:" + address, 30, 300);
        String answer = generateCode();
        String salt = random();
        String id = policy.ticket(purpose.ticket, salt, policy.digest(salt + ":" + answer), TTL);
        return Map.of("id", id, "image", "data:image/png;base64," + picture(answer), "ttl", TTL);
    }

    static String generateCode() {
        // 保留开头的 0，图片、输入和校验均按字符串处理。
        return String.format(Locale.ROOT, "%04d", RNG.nextInt(10_000));
    }

    // 失败也必须提交已消耗的图片和计数。共用数据库行锁，换图、换账号或并发请求不能绕过。
    @Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = ResponseStatusException.class)
    public void verify(Purpose purpose, Map<String,String> body, String address) {
        require(purpose != Purpose.REGISTER || registration.open(), 403, "暂未开放注册");
        String key = quotaKey(purpose, address);
        policy.db.update("""
            insert into auth_quota(digest,hits,expires) values(?,0,?)
            on duplicate key update hits=hits
            """, key, now() + COOLDOWN);
        int errors = failures(key);
        if (purpose == Purpose.REGISTER) policy.limit("signup:" + address, 15, 600);
        else policy.limit("login-image:verify:" + address, 30, 600);
        String id = field(body, "captchaId");
        String answer = field(body, "captcha").strip();
        var row = policy.challenge(id, purpose.ticket);
        // 以数据库删除成功作为领取凭证，输错也作废，不允许并发复用。
        policy.consume(id);
        String expected = policy.digest(row.get("subject") + ":" + answer);
        if (!answer.matches("[0-9]{4}") || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                row.get("proof").toString().getBytes(StandardCharsets.US_ASCII))) {
            errors++;
            int remaining = MAX_ERRORS - errors;
            policy.db.update("update auth_quota set hits=?, expires=? where digest=?", errors, now() + COOLDOWN, key);
            if (remaining == 0) throw new CaptchaLocked(COOLDOWN);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "图形验证码错误，还可尝试 " + remaining + " 次");
        }
        policy.db.update("delete from auth_quota where digest=?", key);
    }

    static String picture(String value) throws IOException {
        var image = new BufferedImage(152, 48, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(new Color(0xfff6cf));
            g.fillRect(0, 0, 152, 48);
            g.setColor(new Color(0xd9bb54));
            for (int i = 0; i < 6; i++)
                g.drawLine(0, RNG.nextInt(48), 152, RNG.nextInt(48));
            g.setFont(new Font(Font.MONOSPACED, Font.BOLD, 30));
            for (int i = 0; i < value.length(); i++) {
                int x = 16 + i * 34;
                var original = g.getTransform();
                g.setColor(i % 2 == 0 ? new Color(0x222224) : new Color(0x12584d));
                g.rotate((RNG.nextDouble() - .5) * .47, x + 9, 24);
                g.drawString(value.substring(i, i + 1), x, 32 + RNG.nextInt(6));
                g.setTransform(original);
            }
        } finally {
            g.dispose();
        }
        var out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return Base64.getEncoder().encodeToString(out.toByteArray());
    }
}
