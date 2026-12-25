package cn.ayeez.blogserver.service;

import javax.imageio.ImageIO;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

final class MediaThumbnails {
    private static final int MAX_EDGE = 960;

    private MediaThumbnails() {}

    static byte[] fromOriginal(byte[] original) {
        try {
            var image = ImageIO.read(new ByteArrayInputStream(original));
            if (image == null) throw new IllegalStateException("无法解码备份原图");
            try {
                return encode(image);
            } finally {
                image.flush();
            }
        } catch (IOException e) {
            throw new IllegalStateException("无法生成备份图片的缩略图", e);
        }
    }

    static byte[] encode(BufferedImage image) throws IOException {
        int width = image.getWidth(), height = image.getHeight();
        double scale = Math.min(1.0, (double) MAX_EDGE / Math.max(width, height));
        int w = Math.max(1, (int) Math.round(width * scale));
        int h = Math.max(1, (int) Math.round(height * scale));
        int type = image.getColorModel().hasAlpha() ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        var card = new BufferedImage(w, h, type);
        var graphics = card.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.drawImage(image, 0, 0, w, h, null);
        } finally {
            graphics.dispose();
        }
        try {
            var out = new ByteArrayOutputStream();
            if (!ImageIO.write(card, "webp", out)) throw new IllegalStateException("缺少 WebP 编码器");
            return out.toByteArray();
        } finally {
            card.flush();
        }
    }
}
