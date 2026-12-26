package cn.ayeez.blogserver.service;

import cn.ayeez.blogserver.controller.studio.AdminStudioController;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class LifeBannerTest {
    private static final String IMAGE = MediaStore.PREFIX + "057d0945-b842-4026-87a8-0e8945bbae66";
    private final ObjectMapper json = new ObjectMapper();
    private final Records db = new Records();
    private final StudioSettings settings = new StudioSettings(db, json, true);

    // 只模拟配置存储和图片的公开分类，读写仍经过实际的序列化与校验。
    private static class Records extends JdbcTemplate {
        final Map<String, String> values = new HashMap<>();
        String folder = "site";

        @Override
        public <T> List<T> queryForList(String sql, Class<T> type, Object... args) {
            if (sql.contains("blog_media")) {
                assertEquals(IMAGE, MediaStore.PREFIX + args[0]);
                return folder == null ? List.of() : List.of(type.cast(folder));
            }
            String value = values.get(args[0]);
            return value == null ? List.of() : List.of(type.cast(value));
        }

        @Override
        public int update(String sql, Object... args) {
            values.put((String) args[0], (String) args[1]);
            return 1;
        }
    }

    private Showcase config(Showcase.LifeBanner banner) {
        ObjectNode data = json.valueToTree(Showcase.defaults());
        if (banner == null) data.remove("lifeBanner");
        else data.set("lifeBanner", json.valueToTree(banner));
        return json.treeToValue(data, Showcase.class);
    }

    @Test
    void oldSettingsUseOriginalBannerAndOldClientPreservesEdits() {
        ObjectNode old = json.valueToTree(Showcase.defaults());
        old.remove("lifeBanner");
        old.putArray("cards");
        db.values.put(Showcase.KEY, old.toString());
        assertEquals(Showcase.LifeBanner.DEFAULT, settings.showcase().published().lifeBanner());

        var banner = new Showcase.LifeBanner("山与海", "周末随记", IMAGE);
        old.set("lifeBanner", json.valueToTree(banner));
        db.values.put(Showcase.KEY, old.toString());
        assertEquals(banner, settings.showcase().lifeBanner());
        var admin = new AdminStudioController(settings, null, null, null, null, null);
        var result = (Showcase) admin.saveShowcase(config(null)).getData();
        assertEquals(banner, result.lifeBanner());
        assertEquals(banner, settings.showcase().published().lifeBanner());
    }

    @Test
    void bothSavePathsSupportChangingAndClearingImage() {
        try (var ctx = new AnnotationConfigApplicationContext()) {
            ctx.getEnvironment().getPropertySources().addFirst(
                    new MapPropertySource("test", Map.of("blog.media.enabled", true)));
            ctx.getBeanFactory().registerSingleton("jdbcTemplate", db);
            ctx.getBeanFactory().registerSingleton("objectMapper", json);
            ctx.register(StudioSettings.class);
            ctx.refresh();
            var service = ctx.getBean(StudioSettings.class);
            var codes = new SupportCodes(service, null, db, json);
            var admin = new AdminStudioController(service, codes, null, null, null, null);
            var banner = new Showcase.LifeBanner(" 出发 ", "周末", IMAGE);
            admin.saveShowcase(config(banner));
            assertEquals("出发", service.showcase().lifeBanner().title());
            assertEquals(IMAGE, service.showcase().published().lifeBanner().image());
            var blank = new Showcase.LifeBanner("归来", "", "");
            admin.saveWithCodes(config(blank), "", false, false, null, null);
            assertEquals(blank, service.showcase().published().lifeBanner());
        }
    }

    @Test
    void rejectsMissingPrivateOrUnmanagedImagesWithoutChangingSettings() {
        var input = config(new Showcase.LifeBanner("周末", "", IMAGE));
        db.folder = "avatars";
        assertThrows(IllegalArgumentException.class, () -> settings.saveShowcase(input));
        db.folder = null;
        assertThrows(IllegalArgumentException.class, () -> settings.saveShowcase(input));
        assertTrue(db.values.isEmpty());
        for (String invalid : List.of("https://example.com/test.png", IMAGE + "?size=card", "/api/media/images/123")) {
            assertThrows(Showcase.Invalid.class, () -> new Showcase.LifeBanner("周末", "", invalid));
        }
        assertThrows(Showcase.Invalid.class, () -> new Showcase.LifeBanner(" ", "", ""));
        assertThrows(Showcase.Invalid.class, () -> new Showcase.LifeBanner("长".repeat(25), "", ""));
        assertThrows(Showcase.Invalid.class, () -> new Showcase.LifeBanner("周末", "长".repeat(81), ""));
    }

    @Test
    void mediaDisabledAllowsSavingExistingImageButNotSelectingNewOne() {
        var disabled = new StudioSettings(db, json, false);
        disabled.saveShowcase(Showcase.defaults());
        var updated = config(new Showcase.LifeBanner("周末", "", IMAGE));
        assertThrows(IllegalArgumentException.class, () -> disabled.saveShowcase(updated));
        assertEquals(Showcase.LifeBanner.DEFAULT, disabled.showcase().lifeBanner());
    }
}
