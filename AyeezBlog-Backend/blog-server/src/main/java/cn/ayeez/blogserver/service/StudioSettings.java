package cn.ayeez.blogserver.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.annotation.JsonDeserialize;
import tools.jackson.databind.node.ObjectNode;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class StudioSettings {
    /** 个人站点的公开资料独立维护，不从登录账号推断联系方式。 */
    public record Profile(String resumeName, String role, String summary, String about, String now,
                          String nowUpdated, String email,
                          @JsonDeserialize(converter = Journey.PublicationFlag.class) Boolean publishEmail,
                          String version) {
        private static final Profile EMPTY = new Profile("", "", "", "", "", "", "", false, "");
        private static final String DOMAIN_PART = "[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?";

        public static final class Conflict extends RuntimeException {
            private Conflict() { super("个人资料已在其他窗口更新，请刷新后重新编辑"); }
        }

        public Profile {
            resumeName = clean(resumeName, 60);
            role = clean(role, 80);
            summary = clean(summary, 500);
            about = clean(about, 1200);
            now = clean(now, 500).replace("\r\n", "\n");
            nowUpdated = now.isEmpty() || nowUpdated == null ? "" : nowUpdated;
            email = clean(email, 254);
            publishEmail = Boolean.TRUE.equals(publishEmail);
            version = clean(version, 36);
            if ((publishEmail || !email.isEmpty()) && !email.matches(
                    "[A-Za-z0-9_+-]+(?:\\.[A-Za-z0-9_+-]+)*@" + DOMAIN_PART + "(?:\\." + DOMAIN_PART + ")+")) {
                throw new IllegalArgumentException("请填写有效的联系邮箱");
            }
        }

        private Profile updatedFrom(Profile previous) {
            // 日期只取数据库中的旧值或服务端当天日期，客户端提交的日期不作为依据。
            String date = now.equals(previous.now) ? previous.nowUpdated : LocalDate.now().toString();
            Profile candidate = new Profile(resumeName, role, summary, about, now, date, email, publishEmail, previous.version);
            if (candidate.equals(previous)) return previous;
            // 避免旧窗口修改站名时，将另一个窗口刚撤下的邮箱重新公开。
            if (!version.equals(previous.version)) throw new Conflict();
            return new Profile(resumeName, role, summary, about, now, date, email, publishEmail, UUID.randomUUID().toString());
        }

        private Profile published() {
            return new Profile(resumeName, role, summary, about, now, nowUpdated, publishEmail ? email : "", publishEmail, "");
        }
    }

    public record Site(String name, String logo, String accent, String owner, String bio,
                       String github, String comments, String skills, String experience, String cases,
                       List<String> menu, boolean publicAi, boolean analytics, Boolean independentNav,
                       Profile profile) {
        public Site(String name, String logo, String accent, String owner, String bio,
                    String github, String comments, String skills, String experience, String cases,
                    List<String> menu, boolean publicAi, boolean analytics, Boolean independentNav) {
            this(name, logo, accent, owner, bio, github, comments, skills, experience, cases, menu,
                    publicAi, analytics, independentNav, null);
        }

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

        private Site withProfile(Profile value) {
            return new Site(name, logo, accent, owner, bio, github, comments, skills, experience, cases, menu,
                    publicAi, analytics, independentNav, value);
        }

        public Site published() {
            return withProfile(profile == null ? Profile.EMPTY : profile.published());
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
    private final boolean mediaEnabled;

    public StudioSettings(JdbcTemplate db, ObjectMapper json) {
        this(db, json, false);
    }

    @Autowired
    public StudioSettings(JdbcTemplate db, ObjectMapper json, @Value("${blog.media.enabled:false}") boolean mediaEnabled) {
        this.db = db;
        this.json = json;
        this.mediaEnabled = mediaEnabled;
    }

    public Showcase showcase() {
        return showcase(false);
    }

    private Showcase showcase(boolean lock) {
        ObjectNode data = read(Showcase.KEY, ObjectNode.class, null, lock);
        if (data == null) return Showcase.defaults();
        boolean legacy = data.remove("resumeCardInitialized") == null;
        Showcase config = json.treeToValue(data, Showcase.class).withBannerIfAbsent(Showcase.LifeBanner.DEFAULT);
        return legacy ? config.withDefaultResume() : config;
    }

    @Transactional
    public Showcase saveShowcase(Showcase input) {
        // 旧管理端未提交横幅时保留已保存的配置，不覆盖其他窗口刚选的图片。
        var previous = showcase(true).lifeBanner();
        var next = input.withBannerIfAbsent(previous);
        String image = next.lifeBanner().image();
        if (!image.isEmpty() && !image.equals(previous.image())) {
            if (!mediaEnabled) throw new IllegalArgumentException("本站尚未启用文件中心");
            // 锁定新选图片直至配置入库，避免删除预检与保存之间产生失效引用。
            var folders = db.queryForList("SELECT folder FROM blog_media WHERE id=? AND local_data IS NOT NULL FOR SHARE",
                    String.class, image.substring(MediaStore.PREFIX.length()));
            if (folders.isEmpty() || !MediaStore.PUBLIC.contains(folders.getFirst())) {
                throw new IllegalArgumentException("图片不存在或不可公开，请从文件中心重新选择");
            }
        }
        save(Showcase.KEY, next);
        return next;
    }

    public Journey journey() {
        return read(Journey.KEY, Journey.class, new Journey(List.of(), ""));
    }

    @Transactional
    public Journey saveJourney(Journey input) {
        Journey next = new Journey(input.entries(), UUID.randomUUID().toString());
        String payload = json.writeValueAsString(next);
        // 首次保存依靠主键唯一性，后续在同一条 UPDATE 中校验版本，避免旧窗口重新公开已撤回的经历。
        if (input.version().isEmpty()) {
            try {
                db.update("INSERT INTO blog_setting(setting_key,payload) VALUES (?,?)", Journey.KEY, payload);
            } catch (DuplicateKeyException ex) {
                throw new Journey.Conflict();
            }
        } else if (db.update("UPDATE blog_setting SET payload=? WHERE setting_key=? AND payload->>'$.version'=?",
                payload, Journey.KEY, input.version()) != 1) {
            throw new Journey.Conflict();
        }
        return next;
    }

    public Site site() {
        return site(false);
    }

    public Site siteForUpdate() {
        return site(true);
    }

    private Site site(boolean lock) {
        Site value = read("site", Site.class, new Site("技术博客", "", "#91efc0", "站长",
                "技术笔记与开源项目", "", "", "", "", "",
                List.of("explore","projects","resume","archive","talks","albums"), false, true, null, Profile.EMPTY), lock);
        return value.profile() == null ? value.withProfile(Profile.EMPTY) : value;
    }

    @Transactional
    public Site saveSite(Site input) {
        Profile previous = siteForUpdate().profile();
        // 老版管理端不提交 profile，保留当前内容，包括邮箱的公开状态。
        Site next = input.withProfile(input.profile() == null ? previous : input.profile().updatedFrom(previous));
        save("site", next);
        return next;
    }

    public <T> T read(String key, Class<T> type, T fallback) {
        return read(key, type, fallback, false);
    }

    private <T> T read(String key, Class<T> type, T fallback, boolean lock) {
        String sql = "SELECT payload FROM blog_setting WHERE setting_key=?" + (lock ? " FOR UPDATE" : "");
        List<String> rows = db.queryForList(sql, String.class, key);
        return rows.isEmpty() ? fallback : json.readValue(rows.getFirst(), type);
    }

    public void save(String key, Object value) {
        // 标记只保存在配置 JSON，避免管理员移除卡片或修改演示地址后又被补回。
        if (value instanceof Showcase showcase) {
            if (showcase.cards().stream().map(Showcase.Card::projectKey).distinct().count() != showcase.cards().size()) {
                throw new IllegalArgumentException("项目链接标识重复，请检查项目卡片");
            }
            ObjectNode data = json.valueToTree(showcase);
            value = data.put("resumeCardInitialized", true);
        }
        String data = json.writeValueAsString(value);
        db.update("INSERT INTO blog_setting(setting_key,payload) VALUES(?,?) ON DUPLICATE KEY UPDATE payload=?",
                key, data, data);
    }
}
