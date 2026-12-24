package cn.ayeez.blogserver.service;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** 独立于模型、账号和个人资料的展示设置。顺序即展示顺序。 */
public record Showcase(List<String> sections, String writingTopic, String journalTopic, String projectTopic,
                       List<Filter> filters, String projectHeading, List<Card> cards, List<Library> libraries,
                       String supportText, String supportLabel, String supportUrl, String supportImage) {
    public static final String KEY = "showcase";
    private static final List<String> SECTIONS = List.of("wall", "trail", "github", "gallery", "adjacent",
            "sharing", "print", "authorWork", "guestPreview");
    private static final Set<String> ICONS = Set.of("compass", "bezier", "image", "coffee-cup", "rocket",
            "lamp", "hourglass", "battery", "game", "weather");

    public static final class Invalid extends IllegalArgumentException {
        private Invalid(String reason) { super(reason); }
    }

    public record Filter(String label, String topic) {
        public Filter {
            label = required(label, 24, "筛选名称");
            topic = required(topic, 80, "筛选主题");
            if (List.of("全部", "🔥 推荐", "推荐").contains(label)) throw new Invalid("全部和推荐是固定筛选项");
        }
    }

    public record Card(String name, String description, String path, String icon, boolean visible,
                       String cover, List<String> techStack, Boolean onOpenSource) {
        public Card(String name, String description, String path, String icon, boolean visible) {
            this(name, description, path, icon, visible, "", List.of(), false);
        }

        public Card {
            name = required(name, 60, "卡片名称");
            description = text(description, 240);
            path = required(path, 500, "项目地址");
            if (!path.matches("/[A-Za-z0-9_/-]*") || path.startsWith("//")) {
                https(path);
            }
            cover = text(cover, 500);
            if (!cover.isEmpty() && !MediaStore.managed(cover)) https(cover);
            techStack = techStack == null ? List.of() : checked(techStack, 8).stream()
                    .map(tag -> required(tag, 24, "技术标签")).distinct().toList();
            onOpenSource = Boolean.TRUE.equals(onOpenSource);
            if (icon == null || !ICONS.contains(icon)) throw new Invalid("请选择有效的卡片图标");
        }
    }

    public record Library(String name, String repo, String description, boolean visible) {
        public Library {
            name = required(name, 60, "开源项目名");
            repo = required(repo, 150, "仓库路径");
            if (!repo.matches("[a-zA-Z0-9-]{1,39}/[a-zA-Z0-9_.-]{1,100}") || repo.endsWith("/.") || repo.endsWith("/..")) {
                throw new Invalid("请使用 GitHub 用户名/仓库名");
            }
            description = text(description, 240);
        }
    }

    public Showcase {
        sections = checked(sections, SECTIONS.size());
        if (!SECTIONS.containsAll(sections)) throw new Invalid("不支持的展示项");
        writingTopic = required(writingTopic, 80, "技术笔记主题");
        journalTopic = required(journalTopic, 80, "随笔主题");
        projectTopic = required(projectTopic, 80, "项目主题");
        filters = checked(filters, 12);
        cards = checked(cards, 24);
        libraries = checked(libraries, 36);
        projectHeading = required(projectHeading, 40, "项目分组标题");
        if (filters.stream().map(Filter::label).distinct().count() != filters.size()
                || libraries.stream().map(t -> t.repo().toLowerCase(Locale.ROOT)).distinct().count() != libraries.size()) {
            throw new Invalid("筛选名称或开源仓库重复");
        }
        supportText = required(supportText, 500, "支持页介绍");
        supportLabel = text(supportLabel, 40);
        supportUrl = text(supportUrl, 500);
        supportImage = text(supportImage, 500);
        if (supportLabel.isEmpty() != supportUrl.isEmpty()) throw new Invalid("支持链接的名称和地址需同时填写");
        if (!supportUrl.isEmpty()) https(supportUrl);
        if (!supportImage.isEmpty() && !MediaStore.managed(supportImage)) https(supportImage);
    }

    private static String text(String input, int length) {
        String value = input == null ? "" : input.strip();
        if (value.length() > length) throw new Invalid("内容超出长度限制");
        return value;
    }

    private static String required(String input, int length, String label) {
        String value = text(input, length);
        if (value.isBlank()) throw new Invalid("请填写" + label);
        return value;
    }

    private static <T> List<T> checked(List<T> items, int max) {
        if (items == null || items.size() > max || items.stream().anyMatch(java.util.Objects::isNull)) {
            throw new Invalid("列表不完整或超过条数限制");
        }
        return List.copyOf(items);
    }

    private static void https(String url) {
        try {
            URI uri = URI.create(url);
            if ("https".equals(uri.getScheme()) && uri.getHost() != null && uri.getRawUserInfo() == null
                    && uri.getPort() <= 65535) return;
        } catch (IllegalArgumentException ignored) {
            // 统一返回字段要求，不回显输入的链接。
        }
        throw new Invalid("站外地址必须使用不含账号密码的 HTTPS 公开链接");
    }

    public Showcase published() {
        return new Showcase(sections, writingTopic, journalTopic, projectTopic, filters, projectHeading,
                cards.stream().filter(Card::visible)
                        .filter(c -> sections.contains("gallery") || !c.path().equals("/albums/covers")).toList(),
                libraries.stream().filter(Library::visible).toList(), supportText, supportLabel, supportUrl, supportImage);
    }

    public static Showcase defaults() {
        return new Showcase(SECTIONS, "技术笔记", "生活随笔", "开源项目", List.of(
                new Filter("技术文章", "技术笔记"), new Filter("开源项目", "开源项目"),
                new Filter("AI", "AI"), new Filter("生活随笔", "生活随笔")), "站内工具", List.of(
                new Card("文章检索", "搜索标题、正文和代码片段，跳到原文继续阅读。", "/explore", "compass", true),
                new Card("主题合集", "按技术、标签和时间浏览写作记录。", "/archive", "bezier", true),
                new Card("封面画廊", "从一张插画开始，找到它背后的文章。", "/albums/covers", "image", true)), List.of(
                new Library("AyeezBlog", "Ayeez757/AyeezBlog", "本站使用的前后端分离博客系统", true),
                new Library("Vue", "vuejs/core", "博客前台与管理后台的界面框架", true),
                new Library("Vite", "vitejs/vite", "本地开发与前端构建", true),
                new Library("Spring Boot", "spring-projects/spring-boot", "文章、检索和站点管理接口", true),
                new Library("markdown-it", "markdown-it/markdown-it", "文章排版和代码块渲染", true),
                new Library("Lenis", "darkroomengineering/lenis", "页面平滑滚动", true)),
                "如果这里的文章帮到了你，欢迎把它分享给有同样问题的朋友。", "", "", "");
    }
}
