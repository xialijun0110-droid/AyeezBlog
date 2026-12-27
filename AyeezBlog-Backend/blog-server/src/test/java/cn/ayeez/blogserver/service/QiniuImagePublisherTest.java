package cn.ayeez.blogserver.service;

import cn.ayeez.blogserver.config.ArticleCoverImageProperties;
import cn.ayeez.blogserver.config.QiniuProperties;
import cn.ayeez.blogserver.service.ai.ArticleCoverImageService;
import com.qiniu.http.Response;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static java.nio.charset.StandardCharsets.US_ASCII;
import static org.junit.jupiter.api.Assertions.*;

class QiniuImagePublisherTest {
    private static final String PREVIOUS_HEADLESS = System.getProperty("java.awt.headless");
    private final QiniuProperties properties = new QiniuProperties();

    @BeforeAll
    static void useHeadlessImageIO() {
        // 无桌面权限的测试进程不能初始化 macOS 窗口系统。
        System.setProperty("java.awt.headless", "true");
    }

    @AfterAll
    static void restoreHeadlessSetting() {
        if (PREVIOUS_HEADLESS == null) System.clearProperty("java.awt.headless");
        else System.setProperty("java.awt.headless", PREVIOUS_HEADLESS);
    }

    private ByteArrayInputStream image(String format) throws IOException {
        var output = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(16, 12, BufferedImage.TYPE_INT_RGB), format, output));
        return new ByteArrayInputStream(output.toByteArray());
    }

    @Test
    void checksDirectoryThenConfigurationBeforeReadingTheImage() {
        var publisher = new QiniuImagePublisher(properties, new MediaStore(null, null, null, false));
        assertEquals("不支持的上传用途", assertThrows(IllegalArgumentException.class,
                () -> publisher.publish("articles", null)).getMessage());
        assertEquals("Image storage is not configured", assertThrows(IOException.class,
                () -> publisher.publish("covers", null)).getMessage());
        var managed = new QiniuImagePublisher(properties, new MediaStore(null, null, null, true));
        assertEquals("不支持的上传用途", assertThrows(IllegalArgumentException.class,
                () -> managed.publish("avatars", null)).getMessage());
    }

    @Test
    void directUploadKeepsThePolicyAndHttpsUrlAndReportsRejections() throws Exception {
        properties.setAccessKey("test-access");
        properties.setSecretKey("test-secret");
        properties.setBucket("test-bucket");
        properties.setDomain(" http://cdn.example/// ");
        // 截获 SDK 调用前的请求，不向七牛上传。
        var publisher = new QiniuImagePublisher(properties, new MediaStore(null, null, null, false)) {
            String sentKey;
            @Override
            Response upload(byte[] bytes, String key, String token, String mime) throws IOException {
                assertEquals(16, ImageIO.read(new ByteArrayInputStream(bytes)).getWidth());
                assertEquals("image/png", mime);
                var policy = JsonMapper.builder().build().readTree(
                        Base64.getUrlDecoder().decode(token.substring(token.lastIndexOf(':') + 1)));
                assertEquals("test-bucket:" + key, policy.path("scope").stringValue());
                assertEquals(1, policy.path("insertOnly").intValue());
                assertEquals(1, policy.path("detectMime").intValue());
                assertEquals(MAX_BYTES, policy.path("fsizeLimit").intValue());
                assertEquals(mime, policy.path("mimeLimit").stringValue());
                sentKey = key;
                return key.startsWith("covers/") ? Response.createError(null, "", 0, "rejected")
                        : Response.createSuccessResponse();
            }
        };
        var result = publisher.publish("talks", image("png"));
        assertEquals(publisher.sentKey, result.key());
        assertTrue(result.key().matches("talks/[0-9]{4}/[0-9]{2}/[0-9]{2}/[0-9a-f-]{36}[.]png"));
        assertEquals("https://cdn.example/" + result.key(), result.url());
        assertEquals("Image storage rejected the file: -1", assertThrows(IOException.class,
                () -> publisher.publish("covers", image("png"))).getMessage());
    }

    @Test
    void managedUploadKeepsLocalImageAndThumbnailWhenBackupFails() throws Exception {
        var inserted = new AtomicBoolean();
        var attempted = new AtomicBoolean();
        var db = new JdbcTemplate() {
            @Override
            public int update(String sql, Object... args) {
                assertTrue(sql.contains("insert into blog_media"));
                assertEquals("articles", args[1]);
                assertEquals("articles-" + args[0].toString().substring(0, 8), args[2]);
                assertEquals("image/png", args[3]);
                assertEquals(KodoObjects.hash((byte[]) args[6]), args[5]);
                assertEquals("WEBP", new String((byte[]) args[7], 8, 4, US_ASCII));
                inserted.set(true);
                return 1;
            }
        };
        var settings = new StudioSettings(null, null) {
            @Override
            public <T> T read(String key, Class<T> type, T fallback) {
                assertEquals("media_cloud", key);
                return type.cast(true);
            }
        };
        var backup = new KodoObjects("", "", "") {
            @Override
            public void upload(String key, String mime, byte[] bytes) {
                assertTrue(inserted.get());
                attempted.set(true);
                throw new IllegalStateException("模拟备份失败");
            }
        };
        var publisher = new QiniuImagePublisher(properties, new MediaStore(db, settings, backup, true));
        var result = publisher.publish("articles", image("png"));
        assertTrue(attempted.get());
        assertEquals("/api/media/images/" + UUID.fromString(result.key()), result.url());
    }

    @Test
    void invalidImagesReleasePermitsAndReplacementStillUsesTheStore() throws Exception {
        var replaced = new AtomicBoolean();
        var store = new MediaStore(null, null, null, true) {
            @Override
            public void replace(String id, String sha, QiniuImagePublisher.ImageData data) {
                assertEquals("id", id);
                assertEquals("expected", sha);
                assertEquals("jpeg", data.type());
                assertNotNull(data.thumbnail());
                replaced.set(true);
            }
        };
        var publisher = new QiniuImagePublisher(properties, store);
        for (int i = 0; i < 3; i++) {
            var invalid = new ByteArrayInputStream(new byte[]{1, 2, 3});
            var error = assertThrows(IllegalArgumentException.class, () -> publisher.publish("covers", invalid));
            assertEquals("仅支持有效的 JPEG 或 PNG 图片", error.getMessage());
        }
        publisher.replace("id", "expected", image("jpeg"));
        assertTrue(replaced.get());
    }

    @Test
    void coverPreflightRequiresQiniuCredentialsOnlyForDirectUpload() {
        var cover = new ArticleCoverImageProperties();
        cover.setEnabled(true);
        cover.setAccessKey("test");
        cover.setSecretKey("test");
        var client = RestClient.builder().requestFactory((uri, method) -> {
            throw new IOException("在请求边界拦截，不调用生图服务");
        }).build();
        var direct = new QiniuImagePublisher(properties, new MediaStore(null, null, null, false));
        var service = new ArticleCoverImageService(cover, direct, client);
        assertEquals("七牛配置不完整，无法保存封面图", assertThrows(IllegalStateException.class,
                () -> service.generateAndUploadCover("标题", "摘要", "")).getMessage());
        var managed = new QiniuImagePublisher(properties, new MediaStore(null, null, null, true));
        var hosted = new ArticleCoverImageService(cover, managed, client);
        assertThrows(ResourceAccessException.class, () -> hosted.generateAndUploadCover("标题", "摘要", ""));
    }
}
