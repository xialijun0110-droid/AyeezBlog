package cn.ayeez.blogserver.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TechnicalColumns {
    public record Chapter(String id, String title, int minutes) {}
    public record Volume(String slug, String name, String description, List<Chapter> chapters) {}

    private final JdbcTemplate db;
    private final StudioSettings settings;
    public List<Volume> published() {
        return select(true);
    }

    // 书架、收藏和进度只需要已发布的章节索引，避免再次读取文章正文计算时长。
    public List<Volume> index() {
        return select(false);
    }

    private List<Volume> select(boolean withMinutes) {
        Showcase config = settings.showcase();
        var template = new NamedParameterJdbcTemplate(db);
        String query = "SELECT p.id,p.title,"
                + (withMinutes ? "GREATEST(1,CEIL(COALESCE(CHAR_LENGTH(p.content),0)/400))" : "0")
                + " AS minutes FROM blog_post p WHERE p.editing=0 AND ";
        org.springframework.jdbc.core.RowMapper<Chapter> mapper = (rs,n) ->
                new Chapter(rs.getString("id"), rs.getString("title"), rs.getInt("minutes"));
        // 未编排专栏时沿用站点的技术文章主题，手动隐藏全部专栏时不再回退。
        if (config.columns().isEmpty()) {
            var chapters = template.query(query + """
                    (EXISTS (SELECT 1 FROM blog_category c LEFT JOIN blog_category parent ON parent.id=c.parent_id
                             WHERE p.category_id=c.id AND (c.name=:topic OR parent.name=:topic))
                     OR EXISTS (SELECT 1 FROM blog_post_tag pt JOIN blog_tag t ON t.id=pt.tag_id
                                WHERE pt.post_id=p.id AND t.name=:topic))
                    ORDER BY p.create_time,p.id
                    """, Map.of("topic", config.writingTopic()), mapper);
            return chapters.isEmpty() ? List.of() : List.of(new Volume("auto", config.writingTopic(), "", chapters));
        }
        var visible = config.columns().stream().filter(Showcase.Column::visible).toList();
        var ids = visible.stream().flatMap(c -> c.posts().stream()).distinct().toList();
        if (ids.isEmpty()) return List.of();
        var available = template.query(query + "p.id IN (:ids)", Map.of("ids", ids), mapper);
        return assemble(visible, available);
    }

    static List<Volume> assemble(List<Showcase.Column> columns, List<Chapter> available) {
        var byId = available.stream().collect(Collectors.toMap(Chapter::id, Function.identity()));
        return columns.stream().filter(Showcase.Column::visible)
                .map(c -> new Volume(c.slug(), c.name(), c.description(),
                        c.posts().stream().map(byId::get).filter(Objects::nonNull).toList()))
                .filter(v -> !v.chapters().isEmpty()).toList();
    }
}
