package cn.ayeez.blogserver.config;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.model.openai.autoconfigure.OpenAiDecisionAutoConfiguration;
import org.springframework.ai.model.openai.autoconfigure.OpenAiResponsesChatAutoConfiguration;
import org.springframework.ai.model.tool.autoconfigure.ToolCallingAutoConfiguration;
import org.springframework.ai.openai.OpenAiDecisionModel;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ArticleSummaryAiConfigTest {
    @Test
    void disabledSummaryDoesNotRequireCredentials() throws IOException {
        verifyModels(false);
    }

    @Test
    void enabledSummaryCreatesOnlyTheChatModel() throws IOException {
        verifyModels(true);
    }

    private void verifyModels(boolean enabled) throws IOException {
        // 仅装配简介配置及新版自动配置，不扫描业务组件，不调用模型。
        try (var context = new AnnotationConfigApplicationContext()) {
            var sources = context.getEnvironment().getPropertySources();
            sources.addFirst(new MapPropertySource("test", Map.of(
                    "blog.ai.summary.enabled", enabled,
                    "spring.ai.openai.api-key", enabled ? "test-only" : "")));
            new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))
                    .forEach(sources::addLast);
            context.register(ArticleSummaryAiConfig.class, ToolCallingAutoConfiguration.class,
                    OpenAiDecisionAutoConfiguration.class, OpenAiResponsesChatAutoConfiguration.class);
            context.refresh();

            assertTrue(context.getBeansOfType(OpenAiDecisionModel.class).isEmpty());
            assertEquals(enabled ? 1 : 0, context.getBeansOfType(ChatModel.class).size());
            assertEquals(enabled ? 1 : 0, context.getBeansOfType(ChatClient.Builder.class).size());
        }
    }
}
