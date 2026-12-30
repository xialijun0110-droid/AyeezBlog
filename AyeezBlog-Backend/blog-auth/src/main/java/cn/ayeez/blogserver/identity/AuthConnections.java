package cn.ayeez.blogserver.identity;

import org.springframework.dao.DataAccessException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.util.function.Supplier;

final class AuthConnections {
    private AuthConnections() {}

    static boolean disconnected(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLTransientConnectionException) return true;
            if (cause instanceof SQLException sql && sql.getSQLState() != null
                    && sql.getSQLState().startsWith("08")) return true;
        }
        return false;
    }

    // 仅包住最外层事务入口。连接池丢弃失效连接后，允许再开启一次事务。
    // 事务内的 SQL、提交失败、验证码错误均不能重放。
    static void begin(Runnable transaction) {
        try {
            transaction.run();
        } catch (CannotCreateTransactionException failure) {
            if (!canReconnect(failure)) throw failure;
            transaction.run();
        }
    }

    static <T> T read(Supplier<T> query) {
        try {
            return query.get();
        } catch (DataAccessException failure) {
            if (!canReconnect(failure)) throw failure;
            return query.get();
        }
    }

    private static boolean canReconnect(Throwable failure) {
        return !TransactionSynchronizationManager.isActualTransactionActive() && disconnected(failure);
    }
}
