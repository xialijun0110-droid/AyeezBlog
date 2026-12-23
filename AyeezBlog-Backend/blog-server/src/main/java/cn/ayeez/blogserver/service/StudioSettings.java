package cn.ayeez.blogserver.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

@Service
public class StudioSettings {
    public record Site(String name, String logo, String accent, String owner, String bio,
                       String github, String comments, String skills, String experience, String cases,
                       List<String> menu, boolean publicAi, boolean analytics, Boolean independentNav) {
        public Site {
            name = clean(name, 40);
            owner = clean(owner, 60);
            logo = clean(logo, 500);
            github = clean(github, 39);
            comments = clean(comments, 400);
            if (!comments.isEmpty() && !comments.matches("https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._/-]*)?")) {
                throw new IllegalArgumentException("请填写公开的 Twikoo HTTPS 服务地址，不要包含凭据或查询参数");
            }
            bio = clean(bio, 300);
            skills = clean(skills, 500);
            experience = clean(experience, 5000);
            cases = clean(cases, 5000);
            if (name.isBlank() || (!logo.isEmpty() && !MediaStore.managed(logo) && !logo.matches("https://[^\\s]+"))
                    || !github.matches("[a-zA-Z0-9-]*") || accent == null || !accent.matches("#[a-fA-F0-9]{6}")
                    || menu == null || !MENUS.containsAll(menu)) {
                throw new IllegalArgumentException("请检查站点名称、菜单、GitHub 用户名、主题色和 HTTPS 图标地址");
            }
            // 旧版「开源」跟随项目，「支持」始终展示，首次读取时保留原有外观。
            if (!Boolean.TRUE.equals(independentNav)) {
                menu = new java.util.ArrayList<>(menu);
                if (menu.contains("projects")) menu.add("open-source");
                if (menu.contains("resume")) menu.add("about");
                menu.add("support-me");
            }
            independentNav = true;
            menu = menu.stream().distinct().toList();
        }
    }

    private static final List<String> MENUS = List.of("explore","projects","resume","archive","links",
            "talks","albums","comments","logs","about","open-source","support-me");

    private static String clean(String value, int max) {
        if (value == null) return "";
        if (value.length() > max) throw new IllegalArgumentException("配置内容过长");
        return value.strip();
    }

    private final JdbcTemplate db;
    private final ObjectMapper json;

    public StudioSettings(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    public Showcase showcase() {
        return read(Showcase.KEY, Showcase.class, Showcase.defaults());
    }

    public Site site() {
        return read("site", Site.class, new Site("技术博客", "", "#91efc0", "站长",
                "技术笔记与开源项目", "", "", "", "", "",
                List.of("explore","projects","resume","archive","talks","albums"), false, true, null));
    }

    public <T> T read(String key, Class<T> type, T fallback) {
        List<String> rows = db.queryForList("SELECT payload FROM blog_setting WHERE setting_key=?", String.class, key);
        return rows.isEmpty() ? fallback : json.readValue(rows.getFirst(), type);
    }

    public void save(String key, Object value) {
        String data = json.writeValueAsString(value);
        db.update("INSERT INTO blog_setting(setting_key,payload) VALUES(?,?) ON DUPLICATE KEY UPDATE payload=?",
                key, data, data);
    }
}
