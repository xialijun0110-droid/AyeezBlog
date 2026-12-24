package cn.ayeez.blogserver.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class ProjectCatalog {
    public record Project(String name, String description, String url, int stars, String language, List<String> topics, String updatedAt) {}
    public record Catalog(String owner, List<Project> projects, Instant syncedAt, boolean stale) {}
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper json;
    private final String token;
    private Catalog cached;
    private Instant retryAt = Instant.EPOCH;
    private String retryOwner = "";
    private String failure = "";
    private static final String UNAVAILABLE = "GitHub 暂时无法访问，请稍后重试";

    public ProjectCatalog(ObjectMapper json, @Value("${BLOG_GITHUB_TOKEN:}") String token) {
        this.json = json;
        this.token = token.strip();
    }

    public boolean tokenConfigured() {
        return !token.isEmpty();
    }

    HttpRequest request(String owner) {
        var uri = URI.create("https://api.github.com/users/" + owner + "/repos?type=owner&sort=updated&per_page=100");
        var builder = HttpRequest.newBuilder(uri).header("User-Agent", "AyeezBlog")
                .timeout(Duration.ofSeconds(9)).GET();
        if (tokenConfigured()) {
            if (!token.matches("[a-zA-Z0-9_]+")) throw new IllegalArgumentException("GitHub 访问凭据格式无效");
            builder.header("Authorization", "Bearer " + token);
        }
        return builder.build();
    }

    // 即使误配了可读私有仓库的凭据，也只放行明确标记为公开的原创仓库。
    static boolean publishable(JsonNode repo, String owner) {
        return repo.path("private").isBoolean() && !repo.path("private").asBoolean()
                && "public".equals(repo.path("visibility").asText(""))
                && !repo.path("fork").asBoolean(true)
                && owner.equalsIgnoreCase(repo.path("owner").path("login").asText(""));
    }

    // 按需刷新公开项目。外部服务失败时只允许回退到同一用户的缓存。
    public synchronized Catalog get(String owner, boolean refresh) {
        if (owner.isEmpty()) return new Catalog(owner, List.of(), null, false);
        boolean same = cached != null && cached.owner().equals(owner);
        if (!refresh && same && cached.syncedAt().plusSeconds(1800).isAfter(Instant.now())) return cached;
        if (!refresh && owner.equals(retryOwner) && retryAt.isAfter(Instant.now())) return fallback(same);
        try {
            var response = client.send(request(owner), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                retryOwner = owner;
                retryAt = Instant.now().plusSeconds(60);
                if (response.statusCode() == 429 || (response.statusCode() == 403
                        && response.headers().firstValue("x-ratelimit-remaining").orElse("").equals("0"))) {
                    failure = "GitHub 公开接口暂时限流，请稍后重试或直接访问 GitHub";
                    response.headers().firstValue("x-ratelimit-reset").ifPresent(value -> {
                        try {
                            var reset = Instant.ofEpochSecond(Long.parseLong(value));
                            if (reset.isAfter(Instant.now()) && reset.isBefore(Instant.now().plusSeconds(3601))) {
                                retryAt = reset;
                            }
                        } catch (NumberFormatException | java.time.DateTimeException ignored) {
                            // 非标准响应头保留一分钟退避。
                        }
                    });
                } else if (response.statusCode() == 401) {
                    failure = "GitHub 同步认证失败，请联系站长检查访问凭据";
                } else {
                    failure = response.statusCode() == 404 ? "未找到配置的 GitHub 用户" : UNAVAILABLE;
                }
                return fallback(same);
            }
            var projects = new ArrayList<Project>();
            for (JsonNode repo : json.readTree(response.body())) {
                if (!publishable(repo, owner)) continue;
                var topics = new ArrayList<String>();
                for (JsonNode t : repo.path("topics")) topics.add(t.asText());
                projects.add(new Project(repo.path("name").asText(), repo.path("description").asText(""),
                        repo.path("html_url").asText(), repo.path("stargazers_count").asInt(),
                        repo.path("language").asText(""), topics, repo.path("updated_at").asText("")));
            }
            cached = new Catalog(owner, projects, Instant.now(), false);
            retryAt = Instant.EPOCH;
            return cached;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | tools.jackson.core.JacksonException e) {
            failure = UNAVAILABLE;
            retryOwner = owner;
            retryAt = Instant.now().plusSeconds(60);
        }
        return fallback(same);
    }

    private Catalog fallback(boolean same) {
        if (!same) throw new IllegalArgumentException(failure.isBlank() ? UNAVAILABLE : failure);
        return new Catalog(cached.owner(), cached.projects(), cached.syncedAt(), true);
    }
}
