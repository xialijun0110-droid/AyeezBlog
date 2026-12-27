package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.config.ArticleCoverImageProperties;
import cn.ayeez.blogserver.config.HttpClientConfig;
import cn.ayeez.blogserver.controller.ai.AdminAiController;
import cn.ayeez.blogserver.service.QiniuImagePublisher;
import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.junit.jupiter.api.Test;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.AbstractBufferingClientHttpRequest;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class ArticleCoverImageServiceTest {
    private final ArticleCoverImageProperties properties = new ArticleCoverImageProperties();
    private HttpHeaders sentHeaders;
    private byte[] sentBody;
    private byte[] published;

    @Test
    void checksEnabledThenCredentialsBeforeStorageAndHttp() {
        var service = new ArticleCoverImageService(properties, null, null);
        assertEquals("未开启封面 AI（blog.ai.cover.enabled）", assertThrows(IllegalStateException.class,
                () -> service.generateAndUploadCover(null, null, null)).getMessage());
        properties.setEnabled(true);
        properties.setAccessKey("test");
        properties.setSecretKey("  ");
        assertEquals("未配置火山引擎密钥：请在 hm.volcengine.access-key / hm.volcengine.secret-key 填入控制台 API 访问密钥",
                assertThrows(IllegalStateException.class,
                        () -> service.generateAndUploadCover(null, null, null)).getMessage());
    }

    @Test
    void keepsStyleAndAuthorInstructionsAndCleansMarkdown() {
        var prompt = capturePrompt("  Java 并发  ", "# 线程池\n`code` [链接](url) 原理", "  简洁  ");
        assertTrue(prompt.startsWith("【博客文章封面】根据下列技术文章主题生成一张封面图。"));
        assertTrue(prompt.endsWith("\n\n【作者补充要求】简洁\n\n文章标题：Java 并发"
                + "\n简介要点（仅供理解题材，勿在图中还原文字）：线程池 原理"
                + "\n\n（请严格遵守首段「博客文章封面」：扁平/矢量主图标、非写实、无真人脸与密集文字。）"));
    }

    @Test
    void keepsExcerptFloorAndTruncatesOptionalPartsBeforeStyle() {
        properties.setMaxUserPromptChars(2);
        properties.setMaxContentExcerptChars(10);
        var prompt = capturePrompt(null, "文".repeat(201), "简洁风");
        assertTrue(prompt.contains("【作者补充要求】简洁\n\n文章标题：\n"));
        assertTrue(prompt.contains("：" + "文".repeat(200) + "\n\n"));
        String style = prompt.substring(0, prompt.indexOf("\n\n【作者补充要求】"));
        properties.setMaxTotalPromptChars(1);
        String truncated = capturePrompt("题".repeat(100), null, "简洁风");
        assertEquals(style.length() + 64, truncated.length());
        assertTrue(truncated.startsWith(style + "\n\n文章标题：题"));
        assertTrue(truncated.endsWith("\n简介要点（仅供理解题材，勿在图中还原文字）："));
    }

    private String capturePrompt(String title, String description, String extra) {
        var service = coverService("https://untrusted.example/test", null);
        var error = assertThrows(IllegalStateException.class,
                () -> service.generateAndUploadCover(title, description, extra));
        assertEquals("生成图下载地址不受信任", error.getMessage());
        assertNull(published);
        return JsonMapper.builder().build().readTree(sentBody).path("prompt").stringValue();
    }

    @Test
    void downloadsGeneratedImageAndReturnsThePublishedCoverUrl() throws Exception {
        var bytes = new byte[]{4, 5, 6};
        for (var domain : new String[]{"img.volces.com", "img.byteimg.com", "img.volccdn.com"}) {
            published = null;
            var service = coverService("https://" + domain + "/image?signature=test", ResponseBody.create(bytes, null));
            assertEquals("/api/media/images/key", service.generateAndUploadCover("标题", "摘要", null));
            assertArrayEquals(bytes, published);
        }
    }

    @Test
    void rejectsUnsafeAddressesAndEmptyOrOversizedBodiesBeforePublication() {
        for (String url : new String[]{"http://img.byteimg.com/test", "https://img.byteimg.com:8443/test",
                "https://user:pass@img.byteimg.com/test", "https://img.byteimg.com.example/test"}) {
            var service = coverService(url, null);
            assertEquals("生成图下载地址不受信任", assertThrows(IllegalStateException.class,
                    () -> service.generateAndUploadCover("标题", "摘要", null)).getMessage());
        }
        var empty = coverService("https://img.byteimg.com/test", ResponseBody.create(new byte[0], null));
        assertEquals("生成图为空或超过大小上限", assertThrows(IllegalStateException.class,
                () -> empty.generateAndUploadCover("标题", "摘要", null)).getMessage());
        var large = coverService("https://img.byteimg.com/test",
                ResponseBody.create(new okio.Buffer(), null, QiniuImagePublisher.MAX_BYTES + 1L));
        assertEquals("下载生成图失败或超过大小上限", assertThrows(IllegalStateException.class,
                () -> large.generateAndUploadCover("标题", "摘要", null)).getMessage());
        var bytes = new okio.Buffer().write(new byte[QiniuImagePublisher.MAX_BYTES + 1]);
        var unknownLength = coverService("https://img.byteimg.com/test", ResponseBody.create(bytes, null, -1L));
        assertEquals("生成图为空或超过大小上限", assertThrows(IllegalStateException.class,
                () -> unknownLength.generateAndUploadCover("标题", "摘要", null)).getMessage());
        assertNull(published);
    }

    @Test
    void sendsTheSignedUtf8BodyAndReadsTheFirstImageUrl() throws Exception {
        var jimeng = adapter(HttpStatus.OK, """
                {"code":10000,"data":{"image_urls":["","https://images.example/cover"]}}
                """);
        String prompt = "Java 的 \"并发\" 与线程池";
        assertEquals("https://images.example/cover", jimeng.generate(prompt));
        assertEquals("text/plain, application/json, application/cbor, application/*+json, */*",
                sentHeaders.getFirst(HttpHeaders.ACCEPT));
        assertEquals(MediaType.APPLICATION_JSON, sentHeaders.getContentType());
        assertTrue(sentHeaders.getFirst("Authorization").startsWith("HMAC-SHA256 Credential=test/"));
        assertTrue(sentHeaders.getFirst("X-Date").matches("[0-9]{8}T[0-9]{6}Z"));
        var digest = MessageDigest.getInstance("SHA-256").digest(sentBody);
        assertEquals(HexFormat.of().formatHex(digest), sentHeaders.getFirst("X-Content-Sha256"));
        var body = JsonMapper.builder().build().readTree(sentBody);
        assertEquals(prompt, body.path("prompt").stringValue());
        assertEquals("jimeng_high_aes_general_v21_L", body.path("req_key").stringValue());
        assertTrue(body.path("return_url").booleanValue());
        assertFalse(body.path("use_pre_llm").booleanValue());
        assertEquals(1664, body.path("width").intValue());
        assertEquals(928, body.path("height").intValue());
        assertEquals(-1, body.path("seed").intValue());
        assertTrue(body.path("negative_prompt").stringValue().startsWith("低分辨率，模糊"));
        assertEquals(8, body.size());
    }

    @Test
    void keepsProviderErrorPriorityAndSingleUrlFallback() throws Exception {
        var jimeng = adapter(HttpStatus.OK, """
                {"ResponseMetadata":{"Error":{"Code":"Invalid","Message":"参数无效"}},"code":40001}
                """);
        var error = assertThrows(IllegalStateException.class, () -> jimeng.generate("封面"));
        assertEquals("火山 API 错误 Invalid: 参数无效", error.getMessage());
        var single = adapter(HttpStatus.OK, """
                {"code":" 0 ","data":{"image_urls":[null,"   ",1],"image_url":"https://images.example/single"}}
                """);
        assertEquals("https://images.example/single", single.generate("封面"));
    }

    @Test
    void distinguishesEmptyBodyAndMissingImageUrlAndBoundsErrorLength() {
        var empty = adapter(HttpStatus.OK, "");
        assertEquals("火山即梦返回空响应", assertThrows(IllegalStateException.class,
                () -> empty.generate("封面")).getMessage());
        var payload = "{\"code\":10000,\"message\":\"" + "文".repeat(550) + "\"}";
        var missing = adapter(HttpStatus.OK, payload);
        assertEquals("火山即梦响应中未找到图片 URL: " + payload.substring(0, 500),
                assertThrows(IllegalStateException.class, () -> missing.generate("封面")).getMessage());
    }

    @Test
    void preservesProviderErrorsOnSuccessfulHttpResponses() {
        var jimeng = adapter(HttpStatus.OK, """
                {"code":40001,"message":"参数无效"}
                """);
        var error = assertThrows(IllegalStateException.class, () -> jimeng.generate("封面"));
        assertEquals("火山即梦业务错误 code=40001: 参数无效", error.getMessage());
    }

    @Test
    void propagatesNonSuccessfulHttpStatus() {
        var jimeng = adapter(HttpStatus.SERVICE_UNAVAILABLE, "{}");
        var error = assertThrows(HttpServerErrorException.class, () -> jimeng.generate("封面"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        assertEquals("{}", error.getResponseBodyAs(String.class));
        assertEquals("503 Service Unavailable on POST request for \"https://visual.example/\": \"{}\"",
                error.getMessage());
        var empty = adapter(HttpStatus.SERVICE_UNAVAILABLE, "");
        assertEquals("503 Service Unavailable on POST request for \"https://visual.example/\": [no body]",
                assertThrows(HttpServerErrorException.ServiceUnavailable.class, () -> empty.generate("封面")).getMessage());
    }

    @Test
    void keepsRequestContextAndChineseBodyInAdminErrorsWithoutQueryOrCredentials() {
        String message = "400 Bad Request on POST request for \"https://visual.example/\": \"参数无效\"";
        var jimeng = adapter(HttpStatus.BAD_REQUEST, "参数无效");
        var error = assertThrows(HttpClientErrorException.BadRequest.class, () -> jimeng.generate("封面"));
        assertEquals(message, error.getMessage());
        assertEquals("参数无效", error.getResponseBodyAsString());

        var service = coverService(client(HttpStatus.BAD_REQUEST, "参数无效"), null, null);
        var controller = new AdminAiController(null, null, service, properties);
        var request = new AdminAiController.ArticleCoverRequest();
        request.setDescription("简介");
        var result = controller.generateArticleCover(request);
        assertEquals(500, result.getCode());
        assertEquals("生成封面失败：" + message, result.getMessage());
        assertNull(published);
    }

    @Test
    void omitsUserInfoAndMasksReflectedKeysInHttpErrors() {
        var client = client(HttpStatus.FORBIDDEN, "密钥错误 mock-access / mock-secret",
                "user:password@visual.example:8443");
        properties.setAccessKey("mock-access");
        properties.setSecretKey("mock-secret");
        var jimeng = new JimengImageAdapter(properties, client);
        var error = assertThrows(HttpClientErrorException.Forbidden.class, () -> jimeng.generate("封面"));
        assertEquals("403 Forbidden on POST request for \"https://visual.example:8443/\": "
                + "\"密钥错误 [已隐藏] / [已隐藏]\"", error.getMessage());
    }

    private ArticleCoverImageService coverService(String url, ResponseBody body) {
        var client = client(HttpStatus.OK, "{\"data\":{\"image_url\":\"" + url + "\"}}");
        return coverService(client, url, body);
    }

    private ArticleCoverImageService coverService(RestClient client, String url, ResponseBody body) {
        var publisher = new QiniuImagePublisher(null, null) {
            @Override
            public boolean configured() { return true; }

            @Override
            public PublishedImage publish(String directory, InputStream input) throws IOException {
                assertEquals("covers", directory);
                published = input.readAllBytes();
                return new PublishedImage("key", "/api/media/images/key");
            }
        };
        return new ArticleCoverImageService(properties, publisher, client) {
            @Override
            Call newDownloadCall(Request request) {
                assertNotNull(body, "不可信地址应在发起下载前被拒绝");
                assertEquals(url, request.url().toString());
                // 应用拦截器直接返回模拟响应，不做域名解析或网络连接。
                return new OkHttpClient.Builder().addInterceptor(chain -> new Response.Builder()
                        .request(chain.request()).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                        .body(body).build()).build().newCall(request);
            }
        };
    }

    private JimengImageAdapter adapter(HttpStatus status, String payload) {
        return new JimengImageAdapter(properties, client(status, payload));
    }

    private RestClient client(HttpStatus status, String payload) {
        return client(status, payload, "visual.example");
    }

    private RestClient client(HttpStatus status, String payload, String host) {
        properties.setEnabled(true);
        properties.setHost(host);
        properties.setAccessKey("test");
        properties.setSecretKey("test");
        // 在请求工厂边界截取真正写出的字节，完全不连接外部服务。
        ClientHttpRequestFactoryBuilder<ClientHttpRequestFactory> factories = settings -> {
            assertEquals(Duration.ofSeconds(15), settings.connectTimeout());
            assertEquals(Duration.ofSeconds(180), settings.readTimeout());
            return (uri, method) -> new AbstractBufferingClientHttpRequest() {
                public URI getURI() { return uri; }
                public HttpMethod getMethod() { return method; }

                protected ClientHttpResponse executeInternal(HttpHeaders headers, byte[] body) {
                    assertEquals(HttpMethod.POST, method);
                    assertEquals("https://" + host + "/?Action=CVProcess&Version=2022-08-31", uri.toString());
                    sentHeaders = headers;
                    sentBody = body;
                    return response(status, payload);
                }
            };
        };
        return new HttpClientConfig().coverRestClient(RestClient.builder(), factories, HttpClientSettings.defaults());
    }

    private static ClientHttpResponse response(HttpStatus status, String payload) {
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        var body = new ByteArrayInputStream(payload.getBytes(UTF_8));
        return new ClientHttpResponse() {
            public HttpStatus getStatusCode() { return status; }
            public String getStatusText() { return status.getReasonPhrase(); }
            public HttpHeaders getHeaders() { return headers; }
            public InputStream getBody() { return body; }
            public void close() {}
        };
    }
}
