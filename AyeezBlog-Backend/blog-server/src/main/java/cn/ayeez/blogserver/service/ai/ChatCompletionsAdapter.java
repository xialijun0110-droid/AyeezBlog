package cn.ayeez.blogserver.service.ai;

import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.util.List;
import java.util.Map;

// 三家服务共用 Chat Completions 协议，令牌上限的字段名由服务商指定。
record ChatCompletionsAdapter(URI endpoint, String model, String tokenField) {
    Map<String, Object> body(String instruction, String content, int maxTokens) {
        return Map.of("model", model, "messages", List.of(
                Map.of("role", "system", "content", instruction),
                Map.of("role", "user", "content", content)), tokenField, maxTokens);
    }

    String answer(ObjectMapper json, int statusCode, String body) {
        if (statusCode != 200) throw new IllegalArgumentException("模型服务返回 HTTP " + statusCode);
        String answer = json.readTree(body).path("choices").path(0).path("message").path("content").asText("");
        if (answer.isBlank()) throw new IllegalArgumentException("模型没有返回正文，请检查模型或重试");
        return answer.strip();
    }
}
