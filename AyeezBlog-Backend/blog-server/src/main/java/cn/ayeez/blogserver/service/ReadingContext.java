package cn.ayeez.blogserver.service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** 原文定位由服务端生成，模型只能从已提供的章节里选一节。 */
public record ReadingContext(String prompt, List<String> headings, boolean sampled) {
    private static final int BUDGET = 22000;
    private static final Pattern FRONT = Pattern.compile("\\A---[ \\t]*\\n.*?\\n---[ \\t]*\\n", Pattern.DOTALL);
    private static final Pattern HEADING = Pattern.compile("^ {0,3}#{1,6}\\s+(.+)");
    private static final Pattern SOURCE = Pattern.compile("^\\[S(\\d{1,5})]\\s*");

    static ReadingContext from(String content, String focus) {
        String body = FRONT.matcher(content.replace("\r\n","\n")).replaceFirst("").strip();
        if (body.isBlank()) throw new IllegalArgumentException("文章暂无正文");
        var headings = new ArrayList<String>();
        headings.add("");
        var text = new StringBuilder("[S0]\n");
        String fence = "";
        for (String line : body.split("\n")) {
            String start = line.stripLeading();
            if (fence.isEmpty() && (start.startsWith("```") || start.startsWith("~~~"))) {
                fence = start.substring(0, 3);
            } else if (!fence.isEmpty() && start.startsWith(fence)) {
                fence = "";
            } else if (fence.isEmpty()) {
                var heading = HEADING.matcher(line);
                if (heading.matches()) {
                    text.append("[S").append(headings.size()).append("] ");
                    headings.add(heading.group(1).strip());
                }
            }
            text.append(line).append('\n');
        }
        if (text.length() <= BUDGET) return new ReadingContext(text.toString(), headings, false);
        // 长文保留命中的上下文。没有命中时等距摘取，覆盖文章开头、中间和结尾。
        int at = focus.isBlank() ? -1 : text.indexOf(focus);
        if (at >= 0) {
            int left = Math.clamp(at - BUDGET / 2, 0, text.length() - BUDGET);
            return new ReadingContext(text.substring(left, left + BUDGET), headings, true);
        }
        var excerpt = new StringBuilder();
        int chunk = BUDGET / 10;
        for (int i = 0; i < 10; i++) {
            int left = (int)((long) (text.length() - chunk) * i / 9);
            excerpt.append(text, left, left + chunk).append("\n…\n");
        }
        return new ReadingContext(excerpt.toString(), headings, true);
    }

    public record Reply(String answer, String heading, boolean sampled) {}

    Reply reply(String raw) {
        var marker = SOURCE.matcher(raw);
        int index = marker.find() ? Integer.parseInt(marker.group(1)) : 0;
        String heading = index < headings.size() && prompt.contains("[S" + index + "]") ? headings.get(index) : "";
        String answer = marker.replaceFirst("").strip();
        if (answer.isBlank()) throw new IllegalArgumentException("模型未返回有效回答，请重试");
        return new Reply(answer, heading, sampled);
    }
}
