package cn.ayeez.blogserver.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MediaStoreTest {
    private final String id = "17ccbc2c-af2e-4c18-9bad-bf28d3035135";

    @Test
    void onlyGeneratedKeysCanBeSigned() {
        KodoObjects.checkPath("blog/covers/" + id + ".png");
        for (String key : new String[]{"other/covers/" + id + ".png","blog/../secret","blog/covers/a.svg",
                "blog/covers/" + id + ".jpeg?url=x","blog/avatars/%2f"}) {
            assertThrows(IllegalArgumentException.class, () -> KodoObjects.checkPath(key));
        }
    }

    @Test
    void privateResourcesHaveNoGenericUploadRoute() {
        for (String folder : new String[]{"avatars","backgrounds","wechat","alipay"}) {
            assertFalse(MediaStore.PUBLIC.contains(folder));
        }
        assertTrue(MediaStore.managed("/api/media/images/" + id));
        assertFalse(MediaStore.managed("//other/api/media/images/" + id));
        assertFalse(MediaStore.managed("/api/media/images/" + id + "/.."));
    }

    @Test
    void noFallbackToSystemCredentials() {
        var client = new KodoObjects("", "cn-south-1", "test-blog");
        assertFalse(client.configured());
        assertThrows(IllegalStateException.class, () -> client.download("blog/covers/" + id + ".png",""));
    }
}
