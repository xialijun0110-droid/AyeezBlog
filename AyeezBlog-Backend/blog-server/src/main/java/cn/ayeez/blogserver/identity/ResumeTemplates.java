package cn.ayeez.blogserver.identity;

import cn.ayeez.blogserver.service.StudioSettings;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

@Service
public class ResumeTemplates {
    static final String KEY = "resume-templates";
    private static final String CONFLICT = "模板已在其他页面更新，请刷新后再编辑";
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final StudioSettings settings;
    private final Catalog defaults;

    // id 是收藏所用的稳定标识。layout.template 只指定纸张版式，允许多份模板使用同一种版式。
    public record Item(String id, String name, String title, String roles, String styles,
                       boolean enabled, String portrait, ResumeStore.Layout layout, String body) {
        Item checked(String key) {
            if (name == null || name.isBlank() || name.length() > 40)
                throw new IllegalArgumentException("请填写 1–40 字的模板名称");
            if (portrait == null || !List.of("none", "female", "male").contains(portrait)
                    || layout == null || (layout.photo() != null && !layout.photo().isEmpty()))
                throw new IllegalArgumentException("模板仅可使用内置示例头像");
            if (body == null || body.isBlank()) throw new IllegalArgumentException("请填写简历示例正文");
            try {
                new ResumeStore.Document(title, body, layout, 1).check();
            } catch (ResponseStatusException ex) {
                throw new IllegalArgumentException(ex.getReason());
            }
            return new Item(key, name.strip(), title.strip(), tags(roles), tags(styles), enabled, portrait, layout, body);
        }

        private static String tags(String value) {
            if (value == null || value.isBlank() || value.length() > 120)
                throw new IllegalArgumentException("请填写岗位和风格标签，每组最多 120 字");
            String result = value.replaceAll("[,，\\s]+", " ").strip();
            if (result.isEmpty()) throw new IllegalArgumentException("标签不能为空");
            return result;
        }
    }

    public record Catalog(long version, List<Item> items) {}

    public ResumeTemplates(JdbcTemplate db, ObjectMapper json, StudioSettings settings) throws IOException {
        this.db = db;
        this.json = json;
        this.settings = settings;
        defaults = json.readValue(new ClassPathResource("resume-templates.json").getContentAsByteArray(), Catalog.class);
    }

    public Catalog read() {
        return settings.read(KEY, Catalog.class, defaults);
    }

    public List<Item> published() {
        return read().items().stream().filter(Item::enabled).toList();
    }

    public Catalog save(Catalog input) {
        if (input == null || input.items() == null) throw new IllegalArgumentException("缺少模板列表");
        var before = read();
        if (before.version() != input.version()) throw new IllegalArgumentException(CONFLICT);
        var existing = new HashSet<String>();
        before.items().forEach(item -> existing.add(item.id()));
        var items = new ArrayList<Item>();
        for (Item item : input.items()) {
            if (item == null) throw new IllegalArgumentException("模板数据不完整");
            String id = item.id();
            if (id == null || id.isBlank()) {
                id = UUID.randomUUID().toString().replace("-", "");
            } else if (!existing.remove(id)) {
                throw new IllegalArgumentException("存在未知或重复的模板编号");
            }
            items.add(item.checked(id));
        }
        if (!existing.isEmpty()) throw new IllegalArgumentException("不能移除已有模板，请使用下架功能");
        var result = new Catalog(before.version() + 1, List.copyOf(items));
        String payload = json.writeValueAsString(result);
        // 首次保存前内置模板可直接使用。后续保存通过版本条件防止并发覆盖整份目录。
        if (before.version() == 0) {
            try {
                db.update("insert into blog_setting(setting_key,payload) values(?,?)", KEY, payload);
            } catch (DuplicateKeyException ex) {
                throw new IllegalArgumentException(CONFLICT);
            }
        } else if (db.update("""
                update blog_setting set payload=?
                where setting_key=? and json_extract(payload,'$.version')=?
                """, payload, KEY, before.version()) != 1) {
            throw new IllegalArgumentException(CONFLICT);
        }
        return result;
    }
}
