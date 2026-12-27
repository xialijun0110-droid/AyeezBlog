package cn.ayeez.blogserver.config;

import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class HttpClientConfig {

    @Bean
    public RestClient coverRestClient(RestClient.Builder builder, ClientHttpRequestFactoryBuilder<?> factories,
                                      HttpClientSettings settings) {
        var coverSettings = settings.withConnectTimeout(Duration.ofSeconds(15))
                .withReadTimeout(Duration.ofSeconds(180));
        return builder.requestFactory(factories.build(coverSettings)).build();
    }
}
