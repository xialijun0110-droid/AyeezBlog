package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class MemberMediaTest {
    private static ByteArrayInputStream sample(int w, int h) throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "jpeg", out);
        return new ByteArrayInputStream(out.toByteArray());
    }

    @Test
    void verifiesAvatarAndCoverSeparately() throws Exception {
        var avatar = MemberController.cleanImage(sample(384, 384), true);
        var cover = MemberController.cleanImage(sample(1200, 400), false);
        assertEquals(384, ImageIO.read(new ByteArrayInputStream(avatar)).getWidth());
        assertEquals(400, ImageIO.read(new ByteArrayInputStream(cover)).getHeight());
        assertThrows(ResponseStatusException.class, () -> MemberController.cleanImage(sample(384, 384), false));
        assertThrows(ResponseStatusException.class, () -> MemberController.cleanImage(sample(1200, 400), true));
    }

    @Test
    void rejectsOversizeAndInvalidFiles() {
        assertThrows(ResponseStatusException.class, () -> MemberController.cleanImage(sample(513, 513), true));
        assertThrows(IllegalArgumentException.class,
                () -> MemberController.cleanImage(new ByteArrayInputStream(new byte[]{1, 2, 3}), true));
    }

    @Test
    void checksProfileInputBeforeWriting() {
        assertEquals("小夏", MemberStore.text(Map.of("nickname", " 小夏 "), "nickname", 40));
        assertThrows(ResponseStatusException.class, () -> MemberStore.required(Map.of(), "label", 60));
        assertThrows(ResponseStatusException.class,
                () -> MemberStore.text(Map.of("bio", "a".repeat(301)), "bio", 300));
    }
}
