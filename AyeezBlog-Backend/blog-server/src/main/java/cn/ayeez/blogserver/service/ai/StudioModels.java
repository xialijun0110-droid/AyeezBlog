package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.service.StudioSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;

@Service
public class StudioModels {
    public record Model(String provider, String model, String workspace) {}
    public record Selection(String provider) {}
    public record Input(Model model, String key, boolean remove) {}
    public record State(Model model, boolean ready) {}
    public record Status(String active, List<State> options) {}

    private static final List<Model> DEFAULTS = List.of(new Model("OpenAI", "gpt-4.1-mini", ""),
            new Model("DeepSeek", "deepseek-flash", ""), new Model("Qwen", "qwen-plus", ""));
    private static final Map<String, String> WRITING = Map.of(
            "title", "返回一个简明中文标题，只输出标题",
            "summary", "写一段不超过180字的中文摘要，只输出摘要",
            "tags", "生成3至5个相关标签，用英文逗号分隔",
            "polish", "润色这篇文章的正文，保留原意、代码、链接和 Markdown 结构，返回完整正文",
            "continue", "根据原文续写一节，避免重复，只返回新增的 Markdown 正文",
            "cover", "写一段描述横版技术博客封面的中文绘图提示词，只输出提示词");
    private final StudioSettings settings;
    private final ObjectMapper json;
    private final Path directory;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private final Semaphore permits = new Semaphore(3);

    public StudioModels(StudioSettings settings, ObjectMapper json,
            @Value("${blog.studio.key-dir:${user.home}/.ayeezblog/keys}") Path directory) {
        this.settings = settings;
        this.json = json;
        this.directory = directory;
    }

    static URI endpoint(Model m) {
        if (m == null || m.provider() == null || m.model() == null || !m.model().matches("[a-zA-Z0-9._:/-]{1,100}")) {
            throw new IllegalArgumentException("请指定有效的模型名称");
        }
        return switch (m.provider()) {
            case "OpenAI" -> URI.create("https://api.openai.com/v1/chat/completions");
            case "DeepSeek" -> URI.create("https://api.deepseek.com/chat/completions");
            case "Qwen" -> {
                String ws = m.workspace() == null ? "" : m.workspace();
                if (!ws.matches("[a-zA-Z0-9-]{0,63}")) throw new IllegalArgumentException("百炼工作空间 ID 无效");
                String host = ws.isEmpty() ? "dashscope.aliyuncs.com" : ws + ".cn-beijing.maas.aliyuncs.com";
                yield URI.create("https://" + host + "/compatible-mode/v1/chat/completions");
            }
            default -> throw new IllegalArgumentException("不支持的服务商");
        };
    }

    private State state(Model fallback) {
        Model m = settings.read("model-" + fallback.provider(), Model.class, fallback);
        return new State(m, Files.isRegularFile(directory.resolve(fallback.provider())));
    }

    public Status status() {
        return new Status(settings.read("active", Selection.class, new Selection("OpenAI")).provider(),
                DEFAULTS.stream().map(this::state).toList());
    }

    // 凭据单独写入用户私有目录，接口只返回是否存在，不进入数据库、浏览器存储或版本历史。
    public synchronized Status configure(Input input) throws IOException {
        Model m = input.model();
        endpoint(m);
        Path file = directory.resolve(m.provider());
        if (input.remove()) {
            Files.deleteIfExists(file);
            return status();
        }
        if (input.key() != null && !input.key().isBlank()) {
            String key = input.key().strip();
            if (!key.matches("[!-~]{6,1024}")) throw new IllegalArgumentException("请检查 Key 的格式");
            Files.createDirectories(directory, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
            Path temp = Files.createTempFile(directory, ".new", null,
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            try {
                Files.writeString(temp, key);
                Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temp);
            }
        }
        settings.save("model-" + m.provider(), m);
        settings.save("active", new Selection(m.provider()));
        return status();
    }

    public String write(String action, String title, String text) {
        if (action == null || !WRITING.containsKey(action)) throw new IllegalArgumentException("写作操作无效");
        if (text == null || text.isBlank() || text.length() > 24000) throw new IllegalArgumentException("请提供 1–24000 字的正文");
        return chat(WRITING.get(action), "标题：" + title + "\n正文：\n" + text, 6000);
    }

    public String chat(String instruction, String content, int maxTokens) {
        Status s = status();
        Model m = s.options().stream().filter(o -> o.ready() && o.model().provider().equals(s.active()))
                .findFirst().orElseThrow(() -> new IllegalArgumentException("当前模型未配置，请在管理端设置 API Key")).model();
        URI uri = endpoint(m);
        if (!permits.tryAcquire()) throw new IllegalArgumentException("模型忙，请稍后重试");
        try {
            return complete(uri, m.model(), Files.readString(directory.resolve(m.provider())), instruction, content, maxTokens);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalArgumentException("模型请求已中止");
        } catch (IOException | tools.jackson.core.JacksonException e) {
            throw new IllegalArgumentException("无法读取模型响应，请检查网络和模型配置");
        } finally {
            permits.release();
        }
    }

    String complete(URI uri, String model, String key, String instruction, String content, int maxTokens)
            throws IOException, InterruptedException {
        var body = Map.of("model", model, "messages", List.of(
                Map.of("role", "system", "content", instruction),
                Map.of("role", "user", "content", content)), "max_completion_tokens", maxTokens);
        var values = new java.util.HashMap<String,Object>(body);
        if (!"api.openai.com".equals(uri.getHost())) {
            values.remove("max_completion_tokens");
            values.put("max_tokens", maxTokens);
        }
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(85))
                .header("Content-Type", "application/json").header("Authorization", "Bearer " + key)
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(values))).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) throw new IllegalArgumentException("模型服务返回 HTTP " + response.statusCode());
        String answer = json.readTree(response.body()).path("choices").path(0).path("message").path("content").asText("");
        if (answer.isBlank()) throw new IllegalArgumentException("模型没有返回正文，请检查模型或重试");
        return answer.strip();
    }
}
