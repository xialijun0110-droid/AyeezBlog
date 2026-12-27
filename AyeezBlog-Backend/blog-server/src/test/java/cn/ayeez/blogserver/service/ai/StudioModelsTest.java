package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.service.StudioSettings;
import cn.ayeez.blogserver.service.ai.StudioModels.Input;
import cn.ayeez.blogserver.service.ai.StudioModels.Model;
import cn.ayeez.blogserver.service.ai.StudioModels.State;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StudioModelsTest {
    private final JsonMapper json = JsonMapper.builder().build();
    private final Map<String, Object> saved = new HashMap<>();
    private final StudioSettings settings = new StudioSettings(null, json) {
        @Override
        public <T> T read(String key, Class<T> type, T fallback) {
            return type.cast(saved.getOrDefault(key, fallback));
        }

        @Override
        public void save(String key, Object value) {
            saved.put(key, value);
        }
    };

    @TempDir Path directory;

    @Test
    void keepsDefaultsAndRemovesOnlyTheKey() throws IOException {
        var models = new StudioModels(settings, json, directory);
        assertEquals(new StudioModels.Status("OpenAI", List.of(
                new State(new Model("OpenAI", "gpt-4.1-mini", ""), false),
                new State(new Model("DeepSeek", "deepseek-flash", ""), false),
                new State(new Model("Qwen", "qwen-plus", ""), false))), models.status());

        var custom = new Model("Qwen", "custom/model:v1.0_test", "workspace-1");
        var configured = models.configure(new Input(custom, "  test-only  ", false));
        assertEquals("Qwen", configured.active());
        assertEquals(new State(custom, true), configured.options().getLast());
        assertEquals("test-only", Files.readString(directory.resolve("Qwen")));
        assertFalse(json.writeValueAsString(configured).contains("test-only"));
        assertEquals(Map.of("active", new StudioModels.Selection("Qwen"), "model-Qwen", custom), saved);

        var removed = models.configure(new Input(new Model("Qwen", "other", ""), null, true));
        assertEquals("Qwen", removed.active());
        assertEquals(new State(custom, false), removed.options().getLast());
        assertEquals("当前模型未配置，请在管理端设置 API Key",
                assertThrows(IllegalArgumentException.class, () -> models.chat("要求", "正文", 20)).getMessage());
    }

    @ParameterizedTest
    @CsvSource({
            "OpenAI, ignored!, https://api.openai.com/v1/chat/completions",
            "DeepSeek, ignored!, https://api.deepseek.com/chat/completions",
            "Qwen, , https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
            "Qwen, '', https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
            "Qwen, team-1, https://team-1.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions"
    })
    void routesEachProvider(String provider, String workspace, String endpoint) {
        var adapter = ModelProvider.resolve(new Model(provider, "m".repeat(100), workspace));
        assertEquals(endpoint, adapter.endpoint().toString());
    }

    @Test
    void validatesBeforeSavingOrRemovingCredentials() throws IOException {
        var models = new StudioModels(settings, json, directory);
        Files.writeString(directory.resolve("Qwen"), "test-only");
        for (var model : new Model[]{null, new Model(null, "m", ""), new Model("Qwen", null, ""),
                new Model("unknown", "bad name", ""), new Model("OpenAI", "m".repeat(101), "")}) {
            assertEquals("请指定有效的模型名称", assertThrows(IllegalArgumentException.class,
                    () -> models.configure(new Input(model, null, true))).getMessage());
        }
        assertEquals("不支持的服务商", assertThrows(IllegalArgumentException.class,
                () -> models.configure(new Input(new Model("qwen", "m", ""), null, false))).getMessage());
        assertDoesNotThrow(() -> ModelProvider.resolve(new Model("Qwen", "m", "a".repeat(63))));
        for (String workspace : List.of("a".repeat(64), "team.example", "a/b")) {
            var invalid = new Input(new Model("Qwen", "m", workspace), null, true);
            assertEquals("百炼工作空间 ID 无效",
                    assertThrows(IllegalArgumentException.class, () -> models.configure(invalid)).getMessage());
        }
        assertEquals("test-only", Files.readString(directory.resolve("Qwen")));
        assertTrue(saved.isEmpty());
    }

    @ParameterizedTest
    @CsvSource({"OpenAI,max_completion_tokens", "DeepSeek,max_tokens", "Qwen,max_tokens"})
    void sendsWritingPromptToTheSelectedModel(String provider, String tokenField) throws IOException {
        var model = new Model(provider, "custom-model", "");
        var models = new StudioModels(settings, json, directory) {
            @Override
            String complete(ChatCompletionsAdapter adapter, String key, String instruction, String content, int maxTokens) {
                assertEquals("test-only", key);
                assertEquals(Map.of("model", "custom-model", tokenField, 6000, "messages", List.of(
                        Map.of("role", "system", "content", "返回一个简明中文标题，只输出标题"),
                        Map.of("role", "user", "content", "标题：原题\n正文：\n正文"))),
                        adapter.body(instruction, content, maxTokens));
                return adapter.answer(json, 200, """
                        {"choices":[{"message":{"content":"  新标题  "}},{"message":{"content":"其他"}}]}
                        """);
            }
        };
        models.configure(new Input(model, "test-only", false));
        assertEquals("新标题", models.write("title", "原题", "正文"));
    }

    @Test
    void preservesProviderErrorsAndRejectsMissingContent() {
        var adapter = ModelProvider.resolve(new Model("DeepSeek", "m", ""));
        assertEquals("模型服务返回 HTTP 429",
                assertThrows(IllegalArgumentException.class, () -> adapter.answer(json, 429, "error")).getMessage());
        assertEquals("模型没有返回正文，请检查模型或重试",
                assertThrows(IllegalArgumentException.class, () -> adapter.answer(json, 200, "{}")).getMessage());
    }
}
