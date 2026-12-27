package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.service.StudioSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.util.Arrays;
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

    private static final List<Model> DEFAULTS = Arrays.stream(ModelProvider.values())
            .map(ModelProvider::defaultModel).toList();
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

    private State state(Model fallback) {
        Model m = settings.read("model-" + fallback.provider(), Model.class, fallback);
        return new State(m, Files.isRegularFile(directory.resolve(fallback.provider())));
    }

    public Status status() {
        var fallback = new Selection(ModelProvider.OPEN_AI.defaultModel().provider());
        var active = settings.read("active", Selection.class, fallback);
        return new Status(active.provider(), DEFAULTS.stream().map(this::state).toList());
    }

    // 凭据单独写入用户私有目录，接口只返回是否存在，不进入数据库、浏览器存储或版本历史。
    public synchronized Status configure(Input input) throws IOException {
        Model m = input.model();
        ModelProvider.resolve(m);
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
        var adapter = ModelProvider.resolve(m);
        if (!permits.tryAcquire()) throw new IllegalArgumentException("模型忙，请稍后重试");
        try {
            return complete(adapter, Files.readString(directory.resolve(m.provider())), instruction, content, maxTokens);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalArgumentException("模型请求已中止");
        } catch (IOException | tools.jackson.core.JacksonException e) {
            throw new IllegalArgumentException("无法读取模型响应，请检查网络和模型配置");
        } finally {
            permits.release();
        }
    }

    String complete(ChatCompletionsAdapter adapter, String key, String instruction, String content, int maxTokens)
            throws IOException, InterruptedException {
        var body = adapter.body(instruction, content, maxTokens);
        var request = HttpRequest.newBuilder(adapter.endpoint()).timeout(Duration.ofSeconds(85))
                .header("Content-Type", "application/json").header("Authorization", "Bearer " + key)
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        return adapter.answer(json, response.statusCode(), response.body());
    }
}
