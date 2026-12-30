package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;

import java.net.SocketTimeoutException;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ProvidersTest {
    @Test
    void consentDeniedIsNotAnUnlinkedAccount() {
        var error = new OAuth2AuthenticationException(new OAuth2Error("access_denied"));
        assertEquals("cancelled", Providers.failureReason(error));
    }

    @Test
    void tokenExchangeTimeoutSurvivesWrapping() {
        var error = new OAuth2AuthenticationException(new OAuth2Error("invalid_token_response"),
                new SocketTimeoutException());
        assertEquals("network", Providers.failureReason(error));
    }

    @Test
    void invalidOrExpiredStateUsesGenericMessage() {
        var error = new OAuth2AuthenticationException(new OAuth2Error("invalid_state_parameter"));
        assertEquals("authorization", Providers.failureReason(error));
        assertEquals("authorization", Providers.failureReason(new IllegalStateException("github-unlinked")));
    }
}
