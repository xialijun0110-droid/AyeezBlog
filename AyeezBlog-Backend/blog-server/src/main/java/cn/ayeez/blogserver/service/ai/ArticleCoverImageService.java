package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.config.ArticleCoverImageProperties;
import cn.ayeez.blogserver.service.QiniuImagePublisher;
import lombok.extern.slf4j.Slf4j;
import okhttp3.Call;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.URI;
import java.net.UnknownHostException;
import java.time.Duration;
import java.util.Arrays;

/** 预检封面配置，生成并下载临时图片，再通过统一的图片发布服务持久化。 */
@Service
@Slf4j
public class ArticleCoverImageService {
    private final ArticleCoverImageProperties coverProperties;
    private final QiniuImagePublisher imagePublisher;
    private final JimengImageAdapter jimeng;

    public ArticleCoverImageService(ArticleCoverImageProperties coverProperties, QiniuImagePublisher imagePublisher,
                                    RestClient coverRestClient) {
        this.coverProperties = coverProperties;
        this.imagePublisher = imagePublisher;
        this.jimeng = new JimengImageAdapter(coverProperties, coverRestClient);
    }

    public String generateAndUploadCover(String title, String description, String coverPrompt) throws Exception {
        log.debug("ArticleCoverImage: 开始生成封面, titleLen={}, descriptionLen={}, coverPromptLen={}",
                title != null ? title.length() : 0,
                description != null ? description.length() : 0,
                coverPrompt != null ? coverPrompt.length() : 0);

        if (!coverProperties.isEnabled()) {
            throw new IllegalStateException("未开启封面 AI（blog.ai.cover.enabled）");
        }
        if (!StringUtils.hasText(coverProperties.getAccessKey())
                || !StringUtils.hasText(coverProperties.getSecretKey())) {
            throw new IllegalStateException(
                    "未配置火山引擎密钥：请在 hm.volcengine.access-key / hm.volcengine.secret-key 填入控制台 API 访问密钥");
        }
        if (!imagePublisher.configured()) {
            throw new IllegalStateException("七牛配置不完整，无法保存封面图");
        }

        String prompt = ArticleCoverPrompt.build(coverProperties, title, description, coverPrompt);
        log.debug("ArticleCoverImage: 提示词就绪, promptLen={}, reqKey={}, size={}×{}, host={}",
                prompt.length(),
                coverProperties.getReqKey(),
                coverProperties.getWidth(),
                coverProperties.getHeight(),
                coverProperties.getHost());

        String tempImageUrl = jimeng.generate(prompt);
        log.debug("ArticleCoverImage: 即梦返回临时图 URL host={}", hostOnly(tempImageUrl));
        byte[] imageBytes = downloadImage(tempImageUrl);
        log.debug("ArticleCoverImage: 已下载图片, bytes={}", imageBytes.length);

        String publicUrl = imagePublisher.publish("covers", new ByteArrayInputStream(imageBytes)).url();
        log.debug("ArticleCoverImage: 封面已保存, publicUrlHost={}", hostOnly(publicUrl));
        return publicUrl;
    }

    private static String hostOnly(String url) {
        if (!StringUtils.hasText(url)) {
            return "";
        }
        try {
            URI u = URI.create(url.startsWith("http") ? url : "https://" + url);
            return u.getHost() != null ? u.getHost() : url.substring(0, Math.min(48, url.length()));
        } catch (Exception e) {
            return "(unparsed)";
        }
    }

    private byte[] downloadImage(String url) throws IOException {
        HttpUrl target = HttpUrl.get(url);
        String host = target.host();
        if (!target.isHttps() || target.port() != 443 || !target.username().isEmpty() || !target.password().isEmpty()
                || !isImageHost(host)) {
            throw new IllegalStateException("生成图下载地址不受信任");
        }
        var request = new Request.Builder().url(target).build();
        try (var response = newDownloadCall(request).execute()) {
            var body = response.body();
            if (!response.isSuccessful() || body == null || body.contentLength() > QiniuImagePublisher.MAX_BYTES) {
                throw new IllegalStateException("下载生成图失败或超过大小上限");
            }
            byte[] data = body.byteStream().readNBytes(QiniuImagePublisher.MAX_BYTES + 1);
            if (data.length == 0 || data.length > QiniuImagePublisher.MAX_BYTES) {
                throw new IllegalStateException("生成图为空或超过大小上限");
            }
            return data;
        }
    }

    Call newDownloadCall(Request request) {
        return imageDownloadClient.newCall(request);
    }

    private static boolean isImageHost(String host) {
        return host.endsWith(".volces.com") || host.endsWith(".byteimg.com") || host.endsWith(".volccdn.com");
    }

    // 校验 OkHttp 实际使用的地址，并禁止跳转及系统代理改变目标。
    private static final OkHttpClient imageDownloadClient = new OkHttpClient.Builder()
            .proxy(Proxy.NO_PROXY).followRedirects(false).followSslRedirects(false)
            .callTimeout(Duration.ofSeconds(25))
            .dns(host -> {
                var addresses = Arrays.stream(InetAddress.getAllByName(host))
                        .filter(ArticleCoverImageService::isPublicAddress).toList();
                if (addresses.isEmpty()) throw new UnknownHostException("Untrusted image address");
                return addresses;
            }).build();

    private static boolean isPublicAddress(InetAddress address) {
        if (!(address instanceof Inet4Address) || address.isAnyLocalAddress() || address.isLoopbackAddress()
                || address.isSiteLocalAddress() || address.isLinkLocalAddress() || address.isMulticastAddress()) return false;
        byte[] bytes = address.getAddress();
        int first = bytes[0] & 255;
        int second = bytes[1] & 255;
        return first > 0 && first < 224 && !(first == 100 && second >= 64 && second <= 127)
                && !(first == 198 && (second == 18 || second == 19));
    }
}
