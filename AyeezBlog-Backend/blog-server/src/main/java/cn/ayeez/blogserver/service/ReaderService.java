package cn.ayeez.blogserver.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ReaderService {
    public record Reading(UUID visit, String postId, String source, int seconds) {}
    private final StudioSettings settings;
    private final JdbcTemplate db;
    private final ObjectMapper json;

    public void track(Reading reading) {
        if (!settings.site().analytics()) return;
        if (reading.visit() == null || reading.postId() == null || reading.postId().length() > 64
                || reading.source() == null || !reading.source().matches("[a-zA-Z0-9.-]{1,190}")
                || reading.seconds() < 0 || reading.seconds() > 14400) {
            throw new IllegalArgumentException("阅读记录格式错误");
        }
        db.update("""
                INSERT INTO blog_reading(visit_id,post_id,source_host,seconds)
                SELECT ?,id,?,? FROM blog_post WHERE id=? AND editing=0
                ON DUPLICATE KEY UPDATE seconds=GREATEST(seconds,?)
                """, reading.visit().toString(), reading.source(), reading.seconds(), reading.postId(), reading.seconds());
    }

    public Map<String,?> dashboard() {
        var posts = db.queryForList("""
                SELECT r.post_id AS postId,p.title,COUNT(*) AS views,ROUND(AVG(r.seconds)) AS avgSeconds
                FROM blog_reading r JOIN blog_post p ON r.post_id=p.id
                WHERE visited_at >= NOW() - INTERVAL 30 DAY
                GROUP BY r.post_id,p.title ORDER BY views DESC,avgSeconds DESC LIMIT 20
                """);
        var sources = db.queryForList("""
                SELECT source_host AS source,COUNT(*) AS views FROM blog_reading
                WHERE visited_at >= NOW() - INTERVAL 30 DAY
                GROUP BY source_host ORDER BY views DESC LIMIT 20
                """);
        return Map.of("posts", posts, "sources", sources);
    }

    public List<Map<String,Object>> revisions(String id) {
        return db.queryForList("""
                SELECT revision_id AS id,saved_at AS savedAt,snapshot->>'$.title' AS title
                FROM blog_revision WHERE post_id=? ORDER BY revision_id DESC LIMIT 100
                """, id);
    }

    public Object revision(String id, long revision) {
        var snapshots = db.queryForList("SELECT snapshot FROM blog_revision WHERE post_id=? AND revision_id=?",
                String.class, id, revision);
        if (snapshots.isEmpty()) throw new IllegalArgumentException("版本不存在");
        return json.readTree(snapshots.getFirst());
    }
}
