package cn.ayeez.blogserver.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.qrcode.QRCodeWriter;
import org.junit.jupiter.api.Test;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import static org.junit.jupiter.api.Assertions.*;

class SupportCodesTest {
    @Test
    void disabledCodesNeverReachVisitors() {
        var code = new SupportCodes.Code(true, "test", 230, 230, "0 0 230 230");
        var pair = new SupportCodes.Pair("1", code.visible(false), code);
        assertNull(pair.published().wechat());
        assertSame(code, pair.published().alipay());
        assertNull(pair.published().version());
        assertNull(new SupportCodes.Pair("", null, null).published().alipay());
    }

    @Test
    void rejectsWrongChannelAndInvalidImages() {
        assertThrows(IllegalArgumentException.class, () -> SupportCodes.parse(new byte[]{1, 2}, true, true));
        assertThrows(IllegalArgumentException.class, () -> SupportCodes.checkChannel("wxp://demo", false));
        assertThrows(IllegalArgumentException.class, () -> SupportCodes.checkChannel("https://qr.alipay.com.example/demo", false));
        assertDoesNotThrow(() -> SupportCodes.checkChannel("https://qr.alipay.com/demo", false));
    }

    @Test
    void locatesCodeInsidePosterWithoutChangingImage() throws Exception {
        var matrix = new QRCodeWriter().encode("wxp://demo", BarcodeFormat.QR_CODE, 300, 300);
        var img = new BufferedImage(400, 570, BufferedImage.TYPE_INT_RGB);
        var pen = img.createGraphics();
        pen.setColor(java.awt.Color.WHITE);
        pen.fillRect(0, 0, 400, 570);
        pen.dispose();
        for (int y = 0; y < 300; y++) {
            for (int x = 0; x < 300; x++) {
                if (matrix.get(x,y)) img.setRGB(x + 50, y + 90, 0);
            }
        }
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        var code = SupportCodes.parse(out.toByteArray(), true, true);
        assertEquals(400, code.width());
        assertEquals(570, code.height());
        assertEquals("data:image/png;base64," + java.util.Base64.getEncoder().encodeToString(out.toByteArray()), code.image());
        assertThrows(IllegalArgumentException.class, () -> SupportCodes.parse(out.toByteArray(), true, false));
    }
}
