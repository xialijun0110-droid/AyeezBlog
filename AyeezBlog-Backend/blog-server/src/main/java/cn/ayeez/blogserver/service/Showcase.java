package cn.ayeez.blogserver.service;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** 独立于模型、账号和个人资料的展示设置。顺序即展示顺序。 */
public record Showcase(List<String> sections, String writingTopic, String journalTopic, String projectTopic,
                       List<Filter> filters, String projectHeading, List<Card> cards, List<Library> libraries,
                       String supportText, String supportLabel, String supportUrl, String supportImage, List<Column> columns,
                       LifeBanner lifeBanner) {
    public static final String KEY = "showcase";
    private static final int MAX_CARDS = 24;
    private static final String RESUME_PATH = "/tools/resume";
    // 沿用简历项目首次发布时的标识，保证 /projects/resume 不随名称或演示地址变化。
    private static final String RESUME_PROJECT_KEY = "363b4fc5-0aa5-3a7f-9126-1dd336b4e3b2";
    private static final List<String> SECTIONS = List.of("wall", "trail", "github", "gallery", "adjacent",
            "sharing", "print", "authorWork", "guestPreview");
    private static final Set<String> ICONS = Set.of("compass", "bezier", "image", "coffee-cup", "rocket",
            "lamp", "hourglass", "battery", "game", "weather", "resume");

    public static final class Invalid extends IllegalArgumentException {
        private Invalid(String reason) { super(reason); }
    }

    public record LifeBanner(String title, String description, String image) {
        static final LifeBanner DEFAULT = new LifeBanner("代码之外", "在代码之外，也在认真生活。",
                MediaStore.PREFIX + "89e6333f-82bf-4cc9-bc75-8b37d3975f53");

        public LifeBanner {
            title = required(title, 24, "首页生活横幅标题");
            description = text(description, 80);
            image = text(image, 500);
            if (!image.isEmpty() && !MediaStore.managed(image)) throw new Invalid("请从文件中心选择首页生活横幅图片");
        }
    }

    // 缺少整组字段表示旧版配置；明确提交空图片时保留纯色背景。
    Showcase withBannerIfAbsent(LifeBanner fallback) {
        if (lifeBanner != null) return this;
        return new Showcase(sections, writingTopic, journalTopic, projectTopic, filters, projectHeading,
                cards, libraries, supportText, supportLabel, supportUrl, supportImage, columns, fallback);
    }

    public record Filter(String label, String topic) {
        public Filter {
            label = required(label, 24, "筛选名称");
            topic = required(topic, 80, "筛选主题");
            if (List.of("全部", "🔥 推荐", "推荐").contains(label)) throw new Invalid("全部和推荐是固定筛选项");
        }
    }

    // 目录只存文章 ID，标题、阅读时长和公开状态始终取自当前文章。
    public record Column(String slug, String name, String description, List<String> posts, boolean visible) {
        public Column {
            slug = required(slug, 48, "专栏标识");
            if (!slug.matches("[a-z0-9][a-z0-9-]*") || "auto".equals(slug)) throw new Invalid("专栏标识无效或已保留");
            name = required(name, 60, "专栏名称");
            description = text(description, 240);
            posts = checked(posts, 100).stream().map(id -> required(id, 64, "文章")).toList();
            if (posts.isEmpty() || posts.stream().distinct().count() != posts.size()) throw new Invalid("请选择不重复的章节");
        }
    }

    public record Detail(String overview, String architecture, String changes, String status, List<String> screenshots,
                         @JsonInclude(JsonInclude.Include.NON_EMPTY) String retrospective) {
        public Detail(String overview, String architecture, String changes, String status, List<String> screenshots) {
            this(overview, architecture, changes, status, screenshots, "");
        }

        public Detail {
            overview = text(overview, 2000);
            architecture = text(architecture, 4000);
            retrospective = text(retrospective, 4000);
            changes = text(changes, 4000);
            status = text(status, 16);
            screenshots = screenshots == null ? List.of() : checked(screenshots, 6).stream().map(src -> {
                String url = required(src, 500, "项目截图");
                if (!MediaStore.managed(url)) https(url);
                return url;
            }).distinct().toList();
        }
    }

    public record Card(String name, String description, String path, String icon, boolean visible,
                       String cover, List<String> techStack, Boolean onOpenSource, Detail detail,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String action,
                       @JsonInclude(JsonInclude.Include.NON_NULL) List<String> tags, String projectKey) {
        public Card(String name, String description, String path, String icon, boolean visible,
                    String cover, List<String> techStack, Boolean onOpenSource, Detail detail,
                    String action, List<String> tags) {
            this(name, description, path, icon, visible, cover, techStack, onOpenSource, detail, action, tags, null);
        }

        public Card(String name, String description, String path, String icon, boolean visible,
                    String cover, List<String> techStack, Boolean onOpenSource) {
            this(name, description, path, icon, visible, cover, techStack, onOpenSource, null, null, null);
        }

        Card preview() {
            // 完整截图和长文仅在详情接口返回，保留已填写详情的入口。
            boolean hasDetail = detail != null && (!detail.overview().isEmpty() || !detail.architecture().isEmpty()
                    || !detail.retrospective().isEmpty() || !detail.changes().isEmpty()
                    || !detail.status().isEmpty() || !detail.screenshots().isEmpty());
            return new Card(name, description, path, icon, visible, cover, techStack, onOpenSource,
                    hasDetail ? new Detail("", "", "", detail.status(), List.of()) : null, action, tags, projectKey);
        }

        public boolean matchesKey(String key) {
            return projectKey.equals(key) || ("resume".equals(key) && RESUME_PROJECT_KEY.equals(projectKey));
        }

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
            // 旧配置缺少标识时沿用原链接算法。标识随卡片保存，后续改名和换地址都不重算。
            if (projectKey == null || projectKey.isBlank()) {
                projectKey = UUID.nameUUIDFromBytes((name + "\n" + path).getBytes(StandardCharsets.UTF_8)).toString();
            } else if (!projectKey.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")) {
                throw new Invalid("项目链接标识无效");
            }
            cover = text(cover, 500);
            if (!cover.isEmpty() && !MediaStore.managed(cover)) https(cover);
            techStack = techStack == null ? List.of() : checked(techStack, 8).stream()
                    .map(tag -> required(tag, 24, "技术标签")).distinct().toList();
            if (action != null) action = text(action, 4);
            if (tags != null) tags = checked(tags, 8).stream()
                    .map(tag -> required(tag, 24, "功能标签")).distinct().toList();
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
        cards = checked(cards, MAX_CARDS);
        columns = columns == null ? List.of() : checked(columns, 24);
        if (columns.stream().map(Column::slug).distinct().count() != columns.size()) throw new Invalid("专栏标识不能重复");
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

    public List<Card> visibleCards() {
        return cards.stream().filter(Card::visible)
                .filter(c -> sections.contains("gallery") || !c.path().equals("/albums/covers")).toList();
    }

    public Showcase published() {
        return new Showcase(sections, writingTopic, journalTopic, projectTopic, filters, projectHeading,
                visibleCards().stream().map(Card::preview).toList(),
                libraries.stream().filter(Library::visible).toList(), supportText, supportLabel, supportUrl, supportImage,
                List.of(), lifeBanner);
    }

    private static Card resumeCard() {
        return new Card("在线简历制作", "用表单或 Markdown 编辑简历，实时预览排版，借助 AI 润色经历并导出 PDF。",
                RESUME_PATH, "resume", true, "", List.of("Vue 3", "Vite", "Java 21", "Spring Boot 4", "MySQL"), false,
                new Detail("""
                        挑一个模板，填入教育背景、实习和项目经历。换模板时，已经写好的内容会保留。你可以对照 A4 预览调整配色和间距，再把简历导出为 PDF。

                        想试试不同的风格？在模板预览页选好主题色，收藏或分享模板，再次打开时就能看到选好的配色。""", """
                        表单与 Markdown 编辑器共用一份简历正文。模板、主题色和间距单独保存，切换样式时无需改写正文。

                        前端用 markdown-it 解析正文，经 DOMPurify 过滤后，按 A4 纸张的可用高度分页。实时预览和打印共用这套排版，导出 PDF 时可直接沿用预览中的分页。

                        后端通过 Spring Boot 提供简历、模板和收藏接口，按登录账号保存简历和收藏配色。""", """
                        模板预览支持自选主题色，使用模板、分享链接和收藏时都会保留配色。
                        简历列表支持在全部简历、已分享和回收站之间切换。""", "本站项目", List.of()),
                "立即制作", List.of("Markdown", "AI 润色", "实时预览", "PDF 导出"), RESUME_PROJECT_KEY);
    }

    Showcase withDefaultResume() {
        // 旧站已有的卡片（含隐藏项）和管理员设置的顺序优先，满额时不挤掉其他项目。
        if (cards.size() >= MAX_CARDS || cards.stream().anyMatch(card ->
                RESUME_PROJECT_KEY.equals(card.projectKey()) || RESUME_PATH.equals(card.path())
                        || "/resume-intro".equals(card.path()))) return this;
        var items = new ArrayList<>(cards);
        items.addFirst(resumeCard());
        return new Showcase(sections, writingTopic, journalTopic, projectTopic, filters, projectHeading,
                items, libraries, supportText, supportLabel, supportUrl, supportImage, columns, lifeBanner);
    }

    public static Showcase defaults() {
        return new Showcase(SECTIONS, "技术笔记", "生活随笔", "开源项目", List.of(
                new Filter("技术文章", "技术笔记"), new Filter("开源项目", "开源项目"),
                new Filter("AI", "AI"), new Filter("生活随笔", "生活随笔")), "站内工具", List.of(
                resumeCard(),
                new Card("文章检索", "搜索标题、正文和代码片段，跳到原文继续阅读。", "/explore", "compass", true),
                new Card("主题合集", "按技术、标签和时间浏览写作记录。", "/archive", "bezier", true),
                new Card("封面画廊", "从一张插画开始，找到它背后的文章。", "/albums/covers", "image", true)), List.of(
                new Library("AyeezBlog", "Ayeez757/AyeezBlog", "本站使用的前后端分离博客系统", true),
                new Library("Vue", "vuejs/core", "博客前台与管理后台的界面框架", true),
                new Library("Vite", "vitejs/vite", "本地开发与前端构建", true),
                new Library("Spring Boot", "spring-projects/spring-boot", "文章、检索和站点管理接口", true),
                new Library("markdown-it", "markdown-it/markdown-it", "文章排版和代码块渲染", true),
                new Library("Lenis", "darkroomengineering/lenis", "页面平滑滚动", true)),
                "如果这里的文章帮到了你，欢迎把它分享给有同样问题的朋友。", "", "", "", List.of(), LifeBanner.DEFAULT);
    }
}
