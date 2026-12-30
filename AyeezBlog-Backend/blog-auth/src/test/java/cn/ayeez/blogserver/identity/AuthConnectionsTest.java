package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class AuthConnectionsTest {
    private final SQLException linkLost = new SQLException("link lost", "08S01");

    @Test
    void reconnectsOnlyBeforeCaptchaVerificationStarts() {
        var attempts = new AtomicInteger();
        var consumed = new AtomicInteger();
        AuthConnections.begin(() -> {
            if (attempts.getAndIncrement() == 0) throw new CannotCreateTransactionException("begin", linkLost);
            consumed.incrementAndGet();
        });
        assertEquals(2, attempts.get());
        assertEquals(1, consumed.get());
    }

    @Test
    void failureDuringSqlOrCommitAndInvalidCaptchaAreNeverRetried() {
        assertNotReplayed(new DataAccessResourceFailureException("write", linkLost));
        assertNotReplayed(new TransactionSystemException("commit", linkLost));
        assertNotReplayed(new CannotCreateTransactionException("bad config", new SQLException("denied", "28000")));
        assertNotReplayed(new ResponseStatusException(HttpStatus.BAD_REQUEST));
        assertNotReplayed(new ImageCaptcha.CaptchaLocked(60));
    }

    private void assertNotReplayed(RuntimeException error) {
        var attempts = new AtomicInteger();
        assertSame(error, assertThrows(RuntimeException.class, () -> AuthConnections.begin(() -> {
            attempts.incrementAndGet();
            throw error;
        })));
        assertEquals(1, attempts.get());
    }

    @Test
    void exhaustedReconnectReturns503WithoutLeakingDatabaseDetails() {
        var attempts = new AtomicInteger();
        var error = assertThrows(CannotCreateTransactionException.class, () -> AuthConnections.begin(() -> {
            attempts.incrementAndGet();
            throw new CannotCreateTransactionException("database details", new SQLTransientConnectionException());
        }));
        assertEquals(2, attempts.get());
        var response = new IdentityErrors().unavailable(error);
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertFalse(response.getBody().toString().contains("database details"));
    }

    @Test
    void initialReadCanReconnectButNeverRetriesInsideATransaction() {
        var attempts = new AtomicInteger();
        var error = new DataAccessResourceFailureException("read", linkLost);
        assertEquals("ready", AuthConnections.read(() -> {
            if (attempts.getAndIncrement() == 0) throw error;
            return "ready";
        }));
        assertEquals(2, attempts.get());
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertSame(error, assertThrows(DataAccessResourceFailureException.class, () -> AuthConnections.read(() -> {
                attempts.incrementAndGet();
                throw error;
            })));
            assertEquals(3, attempts.get());
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }
}
