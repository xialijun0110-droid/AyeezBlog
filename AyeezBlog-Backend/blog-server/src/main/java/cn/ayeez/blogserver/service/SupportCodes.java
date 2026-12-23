package cn.ayeez.blogserver.service;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import com.google.zxing.qrcode.detector.FinderPattern;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SupportCodes {
    private static final String KEY = "support_codes";
    private static final int MAX_BYTES = 1024 * 1024;
    private final StudioSettings settings;
    private final MediaStore media;
    private final JdbcTemplate db;
    private final ObjectMapper json;

    public record Code(boolean enabled, String image, int width, int height, String viewBox) {
        Code visible(boolean value) {
            return new Code(value, image, width, height, viewBox);
        }
    }

    public record Pair(String version, Code wechat, Code alipay) {
        public Pair published() {
            return new Pair(null, wechat != null && wechat.enabled ? wechat : null,
                    alipay != null && alipay.enabled ? alipay : null);
        }
    }

    // 图片不随全站配置下发。前台只在支持页读取启用的渠道。
    public Pair read() {
        return settings.read(KEY, Pair.class, new Pair("", null, null));
    }

    @Transactional
    public Pair save(Showcase showcase, String version, boolean wechatEnabled, MultipartFile wechat,
                     boolean alipayEnabled, MultipartFile alipay) {
        Pair old = read();
        Pair value = new Pair(UUID.randomUUID().toString(),
                update(old.wechat, wechat, wechatEnabled, true),
                update(old.alipay, alipay, alipayEnabled, false));
        // 保护其他管理窗口刚保存的收款码，过期表单不能覆盖收款人。
        String payload = json.writeValueAsString(value);
        try {
            if (version.isEmpty()) {
                db.update("INSERT INTO blog_setting(setting_key,payload) VALUES (?,?)", KEY, payload);
            } else if (db.update("UPDATE blog_setting SET payload=? WHERE setting_key=? AND payload->>'$.version'=?",
                    payload, KEY, version) != 1) {
                throw new IllegalArgumentException("收款码已更新，请刷新后重新编辑");
            }
        } catch (DuplicateKeyException e) {
            throw new IllegalArgumentException("收款码已更新，请刷新后重新编辑");
        }
        if (showcase != null) settings.save(Showcase.KEY, showcase);
        return value;
    }

    private Code update(Code old, MultipartFile file, boolean enabled, boolean wechat) {
        if (file == null) {
            if (old == null && enabled) throw new IllegalArgumentException("请先上传对应收款码");
            return old == null ? null : old.visible(enabled);
        }
        if (file.isEmpty() || file.getSize() > MAX_BYTES) throw new IllegalArgumentException("单张收款码限 1 MB");
        try {
            byte[] data = file.getBytes();
            Code parsed = parse(data, enabled, wechat);
            media.payment(wechat ? "wechat" : "alipay",
                    parsed.image.startsWith("data:image/png") ? "image/png" : "image/jpeg", data);
            return parsed;
        } catch (IOException e) {
            throw new IllegalArgumentException("无法读取图片，请重新选择");
        }
    }

    static Code parse(byte[] bytes, boolean enabled, boolean wechat) throws IOException {
        try (var input = new MemoryCacheImageInputStream(new java.io.ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new IllegalArgumentException("请选择有效的 JPG 或 PNG 图片");
            var reader = readers.next();
            try {
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!Set.of("jpeg", "png").contains(format)) throw new IllegalArgumentException("只支持 JPG 和 PNG");
                reader.setInput(input, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);
                if (w > 4096 || h > 4096 || (long) w * h > 6000000) {
                    throw new IllegalArgumentException("图片尺寸过大，请使用原始收款码截图");
                }
                var img = reader.read(0);
                var pixels = new RGBLuminanceSource(w, h, img.getRGB(0, 0, w, h, null, 0, w));
                var qr = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(pixels)));
                checkChannel(qr.getText(), wechat);
                // 只计算预览窗口，保留原始文件。定位点是三个角上引导图案的中心。
                var pts = qr.getResultPoints();
                float edge = ((FinderPattern) pts[1]).getEstimatedModuleSize() * 5;
                float x = (pts[0].getX() + pts[2].getX()) / 2;
                float y = (pts[0].getY() + pts[2].getY()) / 2;
                float side = Math.max(Math.abs(pts[0].getX() - pts[2].getX()),
                        Math.abs(pts[0].getY() - pts[2].getY())) + 2 * edge;
                String box = (x - side / 2) + " " + (y - side / 2) + " " + side + " " + side;
                return new Code(enabled, "data:image/" + format + ";base64," + Base64.getEncoder().encodeToString(bytes),
                        w, h, box);
            } catch (ReaderException e) {
                throw new IllegalArgumentException("未识别到清晰的标准收款二维码，请使用原图");
            } finally {
                reader.dispose();
            }
        }
    }

    static void checkChannel(String text, boolean wechat) {
        if (wechat && text.startsWith("wxp://") && text.length() > 6) return;
        if (!wechat && text.startsWith("https://qr.alipay.com/") && text.length() > "https://qr.alipay.com/".length()) return;
        throw new IllegalArgumentException(wechat ? "请上传微信支付收款码" : "请上传支付宝收款码");
    }
}
