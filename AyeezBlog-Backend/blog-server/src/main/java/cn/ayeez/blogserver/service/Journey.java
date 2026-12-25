package cn.ayeez.blogserver.service;

import tools.jackson.databind.annotation.JsonDeserialize;
import tools.jackson.databind.util.StdConverter;

import java.net.URI;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/** 经历与求职简历分别维护，避免把履历文本自动发布到时间线。 */
public record Journey(List<Entry> entries, String version) {
    public static final String KEY = "journey";
    private static final Set<String> CATEGORIES = Set.of("work", "tech", "project", "life");

    public static final class Invalid extends IllegalArgumentException {
        private Invalid(String message) { super(message); }
    }

    public static final class Conflict extends RuntimeException {
        Conflict() { super("经历已更新，请刷新后重新编辑"); }
    }

    // 仅认可显式布尔值，避免把 "true" 或非零数字自动转换成公开状态。
    public static final class PublicationFlag extends StdConverter<Object, Boolean> {
        @Override public Boolean convert(Object value) {
            if (value != null && !(value instanceof Boolean)) throw new Invalid("公开状态必须是布尔值");
            return Boolean.TRUE.equals(value);
        }
    }

    public record Entry(String date, String category, String title, String description,
                        String image, String link, @JsonDeserialize(converter = PublicationFlag.class) Boolean published) {
        public Entry {
            if (date == null || !date.matches("[0-9]{4}-(0[1-9]|1[0-2])") || date.startsWith("0000")) {
                throw new Invalid("请填写有效的经历年月");
            }
            if (category == null || !CATEGORIES.contains(category)) throw new Invalid("请选择经历类别");
            title = text(title, 80);
            if (title.isBlank()) throw new Invalid("请填写经历标题");
            description = text(description, 2000);
            image = text(image, 500);
            link = text(link, 500);
            if (!image.isEmpty() && !MediaStore.managed(image)) validateUrl(image, false);
            if (!link.isEmpty()) validateUrl(link, true);
            published = Boolean.TRUE.equals(published);
        }
    }

    public Journey {
        if (version == null || version.length() > 36) throw new Invalid("请刷新后重新编辑经历");
        if (entries == null || entries.size() > 100 || entries.stream().anyMatch(Objects::isNull)) {
            throw new Invalid("经历列表不完整或超过 100 条");
        }
        // 按年月稳定排序，同月项目保留管理员安排的先后顺序。
        entries = entries.stream().sorted(Comparator.comparing(Entry::date).reversed()).toList();
    }

    public record Published(List<Entry> entries) {}

    public Published published() {
        return new Published(entries.stream().filter(Entry::published).toList());
    }

    private static String text(String input, int max) {
        String value = input == null ? "" : input.strip();
        if (value.length() > max) throw new Invalid("经历内容超出长度限制");
        return value;
    }

    private static void validateUrl(String value, boolean allowPath) {
        try {
            URI uri = URI.create(value);
            if ("https".equals(uri.getScheme()) && uri.getHost() != null && uri.getRawUserInfo() == null
                    && uri.getPort() <= 65535) return;
            if (allowPath && value.startsWith("/") && !value.startsWith("//")
                    && !uri.getPath().startsWith("//") && !uri.getPath().contains("\\")) return;
        } catch (IllegalArgumentException ignored) {
            // 不回显无效地址中的用户输入。
        }
        throw new Invalid(allowPath ? "经历链接请使用站内路径或 HTTPS 地址" : "经历配图请使用已上传的图片或 HTTPS 地址");
    }
}
