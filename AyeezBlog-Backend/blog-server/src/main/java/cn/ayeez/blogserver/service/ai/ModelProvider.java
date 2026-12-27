package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.service.ai.StudioModels.Model;

import java.net.URI;
import java.util.function.Function;

// 枚举顺序也是管理端的展示顺序，服务商名称沿用已保存的配置和密钥文件名。
enum ModelProvider {
    OPEN_AI("OpenAI", "gpt-4.1-mini", "max_completion_tokens",
            workspace -> URI.create("https://api.openai.com/v1/chat/completions")),
    DEEP_SEEK("DeepSeek", "deepseek-flash", "max_tokens",
            workspace -> URI.create("https://api.deepseek.com/chat/completions")),
    QWEN("Qwen", "qwen-plus", "max_tokens", ModelProvider::qwenEndpoint);

    private final Model defaultModel;
    private final String tokenField;
    private final Function<String, URI> endpoint;

    ModelProvider(String name, String model, String tokenField, Function<String, URI> endpoint) {
        this.defaultModel = new Model(name, model, "");
        this.tokenField = tokenField;
        this.endpoint = endpoint;
    }

    Model defaultModel() {
        return defaultModel;
    }

    static ChatCompletionsAdapter resolve(Model model) {
        if (model == null || model.provider() == null || model.model() == null
                || !model.model().matches("[a-zA-Z0-9._:/-]{1,100}")) {
            throw new IllegalArgumentException("请指定有效的模型名称");
        }
        for (var provider : values()) {
            if (provider.defaultModel.provider().equals(model.provider())) {
                URI uri = provider.endpoint.apply(model.workspace());
                return new ChatCompletionsAdapter(uri, model.model(), provider.tokenField);
            }
        }
        throw new IllegalArgumentException("不支持的服务商");
    }

    private static URI qwenEndpoint(String workspace) {
        String ws = workspace == null ? "" : workspace;
        if (!ws.matches("[a-zA-Z0-9-]{0,63}")) throw new IllegalArgumentException("百炼工作空间 ID 无效");
        String host = ws.isEmpty() ? "dashscope.aliyuncs.com" : ws + ".cn-beijing.maas.aliyuncs.com";
        return URI.create("https://" + host + "/compatible-mode/v1/chat/completions");
    }
}
