package cn.ayeez.blogserver.service;

import cn.ayeez.blogserver.identity.SessionTiming;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

@Component
public final class AdminSessionStore {
    private final Path directory;
    private final AtomicLong cleanupAt = new AtomicLong();

    public AdminSessionStore(@Value("${hm.admin.session-directory:./admin-sessions}") Path directory) throws IOException {
        this.directory = Files.createDirectories(directory);
    }

    public void create(UUID id, String credentials) {
        try {
            cleanup();
            Files.writeString(file(id), fingerprint(credentials), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot persist administrator session", e);
        }
    }

    public synchronized boolean matches(UUID id, String credentials) {
        try {
            Path session = file(id);
            // 文件修改时间只记录用户操作，定时查询和普通鉴权不续期。
            return activeSince(session, Instant.now().getEpochSecond()) >= 0
                    && Files.readString(session).equals(fingerprint(credentials));
        } catch (NoSuchFileException e) {
            return false;
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read administrator session", e);
        }
    }

    private long activeSince(Path session, long now) throws IOException {
        long seen = Files.getLastModifiedTime(session).toInstant().getEpochSecond();
        if (seen + SessionTiming.ADMIN_IDLE > now) return seen;
        Files.deleteIfExists(session);
        return -1;
    }

    public synchronized SessionTiming activity(UUID id, long expires, SessionTiming.Activity activity) {
        try {
            Path session = file(id);
            long now = Instant.now().getEpochSecond();
            if (now >= expires) return null;
            // 和吊销串行，写入前重新检查，防止延迟的上报恢复过期会话。
            long seen = activeSince(session, now);
            if (seen < 0) return null;
            String key = fingerprint(id.toString()).substring(0, 20);
            if (activity != null) {
                activity.validate(key);
                long reported = now - activity.age();
                if (reported > seen) {
                    seen = reported;
                    Files.setLastModifiedTime(session, FileTime.from(Instant.ofEpochSecond(seen)));
                }
            }
            return new SessionTiming(key, now, seen + SessionTiming.ADMIN_IDLE, expires);
        } catch (NoSuchFileException e) {
            return null;
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot update administrator activity", e);
        }
    }

    public synchronized void revoke(UUID id) {
        try {
            Files.deleteIfExists(file(id));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot revoke administrator session", e);
        }
    }

    private Path file(UUID id) {
        return directory.resolve(id + ".session");
    }

    private void cleanup() throws IOException {
        long now = System.currentTimeMillis();
        long previous = cleanupAt.get();
        if (now < previous || !cleanupAt.compareAndSet(previous, now + Duration.ofMinutes(10).toMillis())) {
            return;
        }
        Instant cutoff = Instant.ofEpochMilli(now).minus(Duration.ofHours(2));
        try (var files = Files.newDirectoryStream(directory, "*.session")) {
            for (Path file : files) {
                try {
                    if (Files.getLastModifiedTime(file).toInstant().isBefore(cutoff)) {
                        Files.deleteIfExists(file);
                    }
                } catch (NoSuchFileException ignored) {
                    // A concurrent logout already removed the session.
                }
            }
        }
    }

    private static String fingerprint(String credentials) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(credentials.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
