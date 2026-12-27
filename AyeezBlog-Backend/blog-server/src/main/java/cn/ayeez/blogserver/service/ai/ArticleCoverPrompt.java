package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.config.ArticleCoverImageProperties;
import org.springframework.util.StringUtils;

/** 封面提示词的风格、正文清洗和长度分配规则。 */
final class ArticleCoverPrompt {
    private static final String STYLE = """
            【博客文章封面】根据下列技术文章主题生成一张封面图。
            要求：简洁美观；背景为中等饱和度的纯色或极轻微渐变，无复杂纹理与场景；
            画面主体为一个与主题匹配的主流技术或内容图标（采用该技术常见、可辨识的扁平化/矢量图标风格），
            图标居中、尺度大、边缘清晰、主体突出。整体为图形插画风，非摄影写实。
            不要大段文字、标题字、二维码、真实人脸、杂乱装饰。""";
    private static final String STYLE_TAIL =
            "\n\n（请严格遵守首段「博客文章封面」：扁平/矢量主图标、非写实、无真人脸与密集文字。）";
    static final String NEGATIVE_PROMPT =
            "低分辨率，模糊，畸形，肢体畸形，杂乱背景，过多文字，画面水印，分割条，多个人物，写实照片人脸，过度3D渲染，霓虹杂乱，灰闷无层次，高噪点，蜡像感，AI廉价感";
    private static final String AUTHOR = "\n\n【作者补充要求】";
    private static final String TITLE = "\n\n文章标题：";
    private static final String DESCRIPTION = "\n简介要点（仅供理解题材，勿在图中还原文字）：";

    private ArticleCoverPrompt() {}

    static String build(ArticleCoverImageProperties properties, String title, String description, String coverPrompt) {
        String style = STYLE.strip();
        int maxTotal = Math.max(properties.getMaxTotalPromptChars(), style.length() + 64);
        // 预留完整的风格和标题、简介标签，标题过长时只截断标题自身。
        int titleLimit = maxTotal - style.length() - TITLE.length() - DESCRIPTION.length();
        String safeTitle = limit(title == null ? "" : title.trim(), titleLimit);
        String prefix = TITLE + safeTitle + DESCRIPTION;
        int remaining = maxTotal - style.length() - prefix.length();

        int maxUser = Math.max(0, properties.getMaxUserPromptChars());
        String extra = limit(coverPrompt == null ? "" : coverPrompt.trim(), maxUser);
        String author = authorBlock(extra);
        // 固定段放不下时先去掉末尾的风格提醒，再缩短作者补充，最后才用剩余空间填简介。
        String tail = author.length() + STYLE_TAIL.length() <= remaining ? STYLE_TAIL : "";
        if (author.length() > remaining) {
            author = authorBlock(limit(extra, Math.max(0, remaining - AUTHOR.length())));
        }
        int excerptLimit = Math.min(Math.max(200, properties.getMaxContentExcerptChars()),
                remaining - author.length() - tail.length());
        String excerpt = ArticleSummaryAiService.simplifyMarkdownForPrompt(description);
        return style + author + prefix + limit(excerpt, excerptLimit) + tail;
    }

    private static String authorBlock(String extra) {
        return StringUtils.hasText(extra) ? AUTHOR + extra : "";
    }

    private static String limit(String text, int length) {
        return text.length() > length ? text.substring(0, length) : text;
    }
}
