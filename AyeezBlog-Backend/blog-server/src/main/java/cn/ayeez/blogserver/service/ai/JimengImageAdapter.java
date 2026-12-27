package cn.ayeez.blogserver.service.ai;

import cn.ayeez.blogserver.config.ArticleCoverImageProperties;
import cn.ayeez.blogserver.util.VolcengineVisualSigner;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.log.LogFormatUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

/** 适配火山引擎即梦 CVProcess 的签名请求和响应格式。 */
@RequiredArgsConstructor
final class JimengImageAdapter {
    private static final Logger log = LoggerFactory.getLogger(ArticleCoverImageService.class);
    // 沿用原先以 String 接收即梦响应时的内容协商顺序。
    private static final String ACCEPT = "text/plain, application/json, application/cbor, application/*+json, */*";
    private final ArticleCoverImageProperties coverProperties;
    private final RestClient coverRestClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    String generate(String prompt) throws Exception {
        var signed = signRequest(prompt);
        String response = post(signed);
        return parseImageUrl(response);
    }

    private VolcengineVisualSigner.SignedRequest signRequest(String prompt) throws Exception {
        Map<String, Object> bodyMap = new LinkedHashMap<>();
        bodyMap.put("req_key", coverProperties.getReqKey());
        bodyMap.put("prompt", prompt);
        bodyMap.put("return_url", coverProperties.isReturnUrl());
        bodyMap.put("use_pre_llm", coverProperties.isUsePreLlm());
        bodyMap.put("width", coverProperties.getWidth());
        bodyMap.put("height", coverProperties.getHeight());
        bodyMap.put("seed", coverProperties.getSeed());
        bodyMap.put("negative_prompt", ArticleCoverPrompt.NEGATIVE_PROMPT);
        String json = objectMapper.writeValueAsString(bodyMap);
        if (coverProperties.isVerboseHttpLog()) {
            log.info(
                    "[AI-COVER] 即梦文生图 请求参数（完整 JSON，已脱敏密钥）\n{}",
                    prettyJsonForLog(json));
        }

        Map<String, String> query = new TreeMap<>();
        query.put("Action", coverProperties.getAction());
        query.put("Version", coverProperties.getVersion());
        return VolcengineVisualSigner.sign(
                "POST",
                coverProperties.getHost().trim(),
                "/",
                query,
                json,
                coverProperties.getAccessKey().trim(),
                coverProperties.getSecretKey().trim(),
                coverProperties.getRegion(),
                coverProperties.getService()
        );
    }

    private String post(VolcengineVisualSigner.SignedRequest signed) {
        if (coverProperties.isVerboseHttpLog()) {
            log.info("[AI-COVER] 即梦 HTTP 请求 URL（含 Query，无密钥）: {}", signed.url());
            log.info(
                    "[AI-COVER] 即梦 HTTP 请求头: Content-Type={}, X-Date={}, X-Content-Sha256={}, Authorization=<HMAC 已省略>",
                    MediaType.APPLICATION_JSON,
                    signed.xDate(),
                    signed.contentSha256());
        } else {
            log.debug("ArticleCoverImage: POST 即梦文生图, urlHost={}, bodyLen={}",
                    coverProperties.getHost(), signed.body().length());
        }

        // 签名基于原始查询串和 UTF-8 字节，避免再次编码 URL 或序列化请求体。
        URI uri = URI.create(signed.url());
        var request = coverRestClient.post()
                .uri(uri)
                .header(HttpHeaders.ACCEPT, ACCEPT)
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Date", signed.xDate())
                .header("Authorization", signed.authorization())
                .header("X-Content-Sha256", signed.contentSha256())
                .body(signed.body().getBytes(StandardCharsets.UTF_8));
        ResponseEntity<String> response;
        try {
            response = request.retrieve().toEntity(String.class);
        } catch (HttpStatusCodeException error) {
            throw withRequestDetails(error, uri, signed.authorization());
        }

        String respBody = response.getBody();
        if (coverProperties.isVerboseHttpLog()) {
            log.info(
                    "[AI-COVER] 即梦 HTTP 响应 status={}, 响应体（完整）:\n{}",
                    response.getStatusCode().value(),
                    respBody != null ? respBody : "(null)");
        } else {
            log.debug("ArticleCoverImage: 火山 HTTP status={}, respBodyLen={}",
                    response.getStatusCode().value(),
                    respBody != null ? respBody.length() : 0);
        }
        return respBody;
    }

    private HttpStatusCodeException withRequestDetails(HttpStatusCodeException error, URI uri, String authorization) {
        // 管理端直接展示异常消息。保留原请求方法和地址，排除用户信息、查询串及服务端回显的凭据。
        String address = UriComponentsBuilder.fromUri(uri).userInfo(null).replaceQuery(null).fragment(null)
                .build(true).toUriString();
        var code = error.getStatusCode();
        String reason = error.getStatusText();
        var headers = error.getResponseHeaders();
        var type = headers == null ? null : headers.getContentType();
        var charset = type == null ? null : type.getCharset();
        byte[] body = error.getResponseBodyAsByteArray();
        String detail = body.length == 0 ? "[no body]"
                : LogFormatUtils.formatValue(error.getResponseBodyAsString(), -1, true);
        String message = "%s %s on POST request for \"%s\": %s".formatted(code.value(), reason, address, detail)
                .replace(authorization, "[已隐藏]")
                .replace(coverProperties.getAccessKey().trim(), "[已隐藏]")
                .replace(coverProperties.getSecretKey().trim(), "[已隐藏]");
        HttpStatusCodeException result = code.is4xxClientError()
                ? HttpClientErrorException.create(message, code, reason, headers, body, charset)
                : HttpServerErrorException.create(message, code, reason, headers, body, charset);
        result.setBodyConvertFunction(target -> error.getResponseBodyAs(ParameterizedTypeReference.forType(target.getType())));
        return result;
    }

    private String parseImageUrl(String respBody) {
        if (!StringUtils.hasText(respBody)) {
            throw new IllegalStateException("火山即梦返回空响应");
        }

        JsonNode root = objectMapper.readTree(respBody);
        assertVolcengineOk(root);
        String url = firstImageUrl(root);
        if (StringUtils.hasText(url)) {
            return url;
        }
        throw new IllegalStateException("火山即梦响应中未找到图片 URL: " + respBody.substring(0, Math.min(500, respBody.length())));
    }

    private static void assertVolcengineOk(JsonNode root) {
        JsonNode apiErr = root.path("ResponseMetadata").path("Error");
        if (!apiErr.isMissingNode() && !apiErr.isNull() && apiErr.has("Code")) {
            String c = apiErr.path("Code").asText("");
            String m = apiErr.path("Message").asText("");
            throw new IllegalStateException("火山 API 错误 " + c + ": " + m);
        }

        JsonNode codeNode = root.get("code");
        if (codeNode == null || codeNode.isNull()) {
            return;
        }
        int code;
        if (codeNode.isIntegralNumber()) {
            code = codeNode.intValue();
        } else {
            try {
                code = Integer.parseInt(codeNode.asText().trim());
            } catch (NumberFormatException e) {
                return;
            }
        }

        if (code != 10000 && code != 0) {
            String msg = root.path("message").asText("");
            throw new IllegalStateException("火山即梦业务错误 code=" + code + ": " + msg);
        }
    }

    private static String firstImageUrl(JsonNode root) {
        JsonNode urls = root.path("data").path("image_urls");
        if (urls.isArray()) {
            for (JsonNode u : urls) {
                if (u != null && u.isTextual()) {
                    String s = u.asText("");
                    if (StringUtils.hasText(s)) {
                        return s;
                    }
                }
            }
        }

        JsonNode single = root.path("data").path("image_url");
        if (single.isTextual()) {
            String s = single.asText("");
            if (StringUtils.hasText(s)) {
                return s;
            }
        }
        return null;
    }

    private String prettyJsonForLog(String json) {
        try {
            return objectMapper.writerWithDefaultPrettyPrinter()
                    .writeValueAsString(objectMapper.readTree(json));
        } catch (Exception e) {
            return json;
        }
    }
}
