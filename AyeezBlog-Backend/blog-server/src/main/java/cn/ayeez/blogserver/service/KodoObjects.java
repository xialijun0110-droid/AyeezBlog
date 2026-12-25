package cn.ayeez.blogserver.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Properties;

@Service
public class KodoObjects {
    private final String keyFile;
    private final String region;
    final String bucket;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
    private static final Duration EXPIRY = Duration.ofMinutes(2);

    public KodoObjects(@Value("${blog.media.key-file:}") String keyFile,
                       @Value("${blog.media.region:cn-south-1}") String region,
                       @Value("${blog.media.bucket:}") String bucket) {
        this.keyFile = keyFile;
        this.region = region;
        this.bucket = bucket;
    }

    private S3Presigner signer() {
        if (!region.matches("[a-z0-9-]{2,32}") || !bucket.matches("[a-z0-9-]{3,63}") || keyFile.isBlank()) {
            throw new IllegalStateException("请检查七牛空间和区域配置");
        }
        var keys = new Properties();
        try (var stream = Files.newInputStream(Path.of(keyFile))) {
            keys.load(stream);
            var credentials = AwsBasicCredentials.create(keys.getProperty("qiniu.access-key").strip(),
                    keys.getProperty("qiniu.secret-key").strip());
            return S3Presigner.builder().credentialsProvider(StaticCredentialsProvider.create(credentials))
                    .region(Region.of(region)).endpointOverride(URI.create("https://s3." + region + ".qiniucs.com"))
                    .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true)
                            .checksumValidationEnabled(false).build()).build();
        } catch (Exception e) {
            throw new IllegalStateException("请检查本机七牛专用密钥配置");
        }
    }

    public boolean configured() {
        try (var ignored = signer()) { return true; }
        catch (IllegalStateException e) { return false; }
    }

    static String hash(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static void checkPath(String key) {
        if (key == null || !key.matches("blog/[a-z]+/[0-9a-f-]{36}\\.(png|jpeg)")) {
            throw new IllegalArgumentException("不支持的对象路径");
        }
    }

    public void upload(String key, String mime, byte[] bytes) {
        checkPath(key);
        try (var signer = signer()) {
            var put = signer.presignPutObject(p -> p.signatureDuration(EXPIRY)
                    .putObjectRequest(r -> r.bucket(bucket).key(key).contentType(mime)));
            var request = HttpRequest.newBuilder(URI.create(put.url().toString())).timeout(Duration.ofSeconds(35))
                    .header("Content-Type", mime).PUT(HttpRequest.BodyPublishers.ofByteArray(bytes)).build();
            int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status != 200) throw new IllegalStateException("七牛上传失败（HTTP " + status + "）");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("上传中断");
        } catch (SdkException e) {
            throw new IllegalStateException("七牛上传签名失败", e);
        } catch (IOException e) {
            throw new IllegalStateException("无法连接七牛上传服务");
        }
        // 读回校验通过后调用方才能更新索引，签名地址始终留在后端。
        download(key, hash(bytes));
    }

    public void delete(String key) {
        checkPath(key);
        try (var signer = signer()) {
            var delete = signer.presignDeleteObject(p -> p.signatureDuration(EXPIRY)
                    .deleteObjectRequest(r -> r.bucket(bucket).key(key)));
            var request = HttpRequest.newBuilder(URI.create(delete.url().toString()))
                    .timeout(Duration.ofSeconds(12)).DELETE().build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            // 云端成功但本地事务未提交时，允许重试。空间不存在或权限错误不能当成成功。
            if (status == 204 || status == 200 ||
                    (status == 404 && response.body().contains("<Code>NoSuchKey</Code>"))) return;
            if (status == 403) throw new IllegalStateException("七牛拒绝删除，请检查博客专用账号的删除权限后重试");
            throw new IllegalStateException("七牛删除失败（HTTP " + status + "），请重试");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("七牛删除中断，请重试");
        } catch (SdkException | IOException e) {
            throw new IllegalStateException("未能确认七牛删除结果，请重试");
        }
    }

    public byte[] download(String key, String sha) {
        checkPath(key);
        try (var signer = signer()) {
            var get = signer.presignGetObject(p -> p.signatureDuration(EXPIRY)
                    .getObjectRequest(r -> r.bucket(bucket).key(key)));
            var request = HttpRequest.newBuilder(URI.create(get.url().toString())).timeout(Duration.ofSeconds(25)).GET().build();
            var result = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (var in = result.body()) {
                if (result.statusCode() != 200) {
                    throw new IllegalStateException("七牛下载失败（HTTP " + result.statusCode() + "）");
                }
                byte[] data = in.readNBytes(QiniuImagePublisher.MAX_BYTES + 1);
                if (data.length > QiniuImagePublisher.MAX_BYTES || !hash(data).equals(sha)) {
                    throw new IllegalStateException("七牛图片校验失败");
                }
                return data;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("下载中断");
        } catch (SdkException e) {
            throw new IllegalStateException("七牛下载签名失败", e);
        } catch (IOException e) {
            throw new IllegalStateException("无法连接七牛下载服务");
        }
    }
}
