package cn.ayeez.blogserver.identity;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.HashSet;
import java.util.Set;

import static cn.ayeez.blogserver.identity.AuthPolicy.now;
import static cn.ayeez.blogserver.identity.AuthPolicy.require;
import static java.nio.charset.StandardCharsets.UTF_8;

@Service
@ConditionalOnProperty(name = "xia.auth.enabled", havingValue = "true")
@RequiredArgsConstructor
class ToolStateStore {
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final int SKILL_BYTES = 150_000;
    private static final long MAX_SAFE_INTEGER = 9_007_199_254_740_991L;
    private static final String CONFLICT = "其他页面或设备已更新数据，请刷新后再试";
    private static final Set<String> BUILT_INS = Set.of("java-review", "weekly-report", "excel-analysis",
            "tech-writing", "ui-review", "sql-tuning", "resume-polish", "meeting-notes", "chart-choice",
            "release-notes", "color-palette", "api-tests", "funnel-check", "microcopy", "story-outline",
            "github.frontend-design", "github.baseline-ui", "github.fixing-motion-performance",
            "github.create-adaptable-composable", "github.fixing-accessibility", "github.fixing-metadata");
    private static final Set<String> CATEGORIES = Set.of("开发编程", "办公效率", "内容创作", "数据分析", "设计创意");
    private static final Set<String> LABS = Set.of("vue", "java", "redis");
    private final JdbcTemplate db;
    private final ObjectMapper json;

    record Snapshot(long uid, long version, JsonNode state) {}

    static void checkTool(String tool) {
        require("ai-skills".equals(tool) || "fault-lab".equals(tool), 404, "作品工具不存在");
    }

    Snapshot load(long uid, String tool) {
        var rows = db.query("select version,payload from member_tool_state where uid=? and tool=?",
                (rs, n) -> new Snapshot(uid, rs.getLong(1), json.readTree(rs.getString(2))), uid, tool);
        return rows.isEmpty() ? new Snapshot(uid, 0, null) : rows.getFirst();
    }

    @Transactional
    public long save(long uid, String tool, long version, JsonNode state) {
        require(version >= 0 && version < MAX_SAFE_INTEGER, 400, "版本无效");
        String payload = json.writeValueAsString(state);
        require(payload.length() <= MAX_BYTES && payload.getBytes(UTF_8).length <= MAX_BYTES,
                413, "单个工具的保存内容不能超过 4 MiB");
        if ("ai-skills".equals(tool)) checkSkills(state);
        else checkLab(state);

        // 与注销流程按同样顺序锁定账号，避免会话校验后、实际写入前账号已被注销。
        require(!db.queryForList("select id from user where id=? and status=1 for share", Long.class, uid).isEmpty(),
                401, "账号已失效，请重新登录");
        if (version == 0) {
            try {
                db.update("insert into member_tool_state(uid,tool,version,payload,updated) values(?,?,1,?,?)",
                        uid, tool, payload, now());
            } catch (DuplicateKeyException e) {
                // 两台设备首次保存时，以唯一键仲裁，后提交的设备不能覆盖先提交的内容。
                require(false, 409, CONFLICT);
            }
        } else {
            int changed = db.update("""
                    update member_tool_state set payload=?,updated=?,version=version+1
                    where uid=? and tool=? and version=?
                    """, payload, now(), uid, tool, version);
            require(changed == 1, 409, CONFLICT);
        }
        return version + 1;
    }

    private static void fields(JsonNode node, String... names) {
        require(node != null && node.isObject() && node.size() == names.length, 400, "保存内容的字段不正确");
        for (String name : names) require(node.has(name), 400, "保存内容缺少字段");
    }

    private static String text(JsonNode node) {
        require(node.isString() && !node.stringValue().isBlank(), 400, "文本不能为空");
        return node.stringValue();
    }

    private static void checkFavorites(JsonNode list, Set<String> ids) {
        require(list.isArray() && list.size() <= ids.size(), 400, "收藏列表无效");
        var seen = new HashSet<String>();
        for (JsonNode item : list) {
            String id = text(item);
            require(ids.contains(id) && seen.add(id), 400, "收藏记录重复或不存在");
        }
    }

    private void checkSkills(JsonNode state) {
        fields(state, "favorites", "own");
        var ids = new HashSet<>(BUILT_INS);
        require(state.get("own").isArray(), 400, "技能列表无效");
        for (JsonNode item : state.get("own")) {
            fields(item, "id", "name", "cat", "desc", "body", "private", "tags", "history");
            String id = text(item.get("id")), category = text(item.get("cat"));
            require(id.length() <= 64 && id.matches("[a-z0-9]+(?:-[a-z0-9]+)*") && ids.add(id),
                    400, "技能标识无效或已被使用");
            require(item.get("private").isBoolean() && item.get("private").booleanValue()
                    && CATEGORIES.contains(category) && text(item.get("name")).length() <= 64, 400, "技能信息无效");
            String desc = text(item.get("desc")), body = text(item.get("body"));
            require(desc.codePointCount(0, desc.length()) <= 1024, 400, "技能描述不能超过 1024 字");
            // 与前端导入、导出的 SKILL.md 一样，按含文件头的 UTF-8 字节数校验。
            String header = "---\nname: " + json.writeValueAsString(id) + "\ndescription: "
                    + json.writeValueAsString(desc) + "\n---\n\n";
            require(header.getBytes(UTF_8).length + body.getBytes(UTF_8).length <= SKILL_BYTES,
                    400, "单个技能文件不能超过 150 KB");
            JsonNode tags = item.get("tags"), history = item.get("history");
            require(tags.isArray() && tags.size() == 2 && category.equals(text(tags.get(0)))
                    && "私有".equals(text(tags.get(1))), 400, "技能标签无效");
            require(history.isArray() && history.size() > 0, 400, "技能版本记录无效");
            for (JsonNode date : history) require(text(date).length() <= 64, 400, "技能版本时间无效");
        }
        checkFavorites(state.get("favorites"), ids);
    }

    private static void checkLab(JsonNode state) {
        fields(state, "records", "bookmarks");
        checkFavorites(state.get("bookmarks"), LABS);
        JsonNode records = state.get("records");
        require(records.isObject() && LABS.containsAll(records.propertyNames()), 400, "实验场景无效");
        for (var entry : records.properties()) checkRun(entry.getKey(), entry.getValue());
    }

    private static boolean flag(JsonNode run, String name) {
        require(run.get(name).isBoolean(), 400, "实验标记无效");
        return run.get(name).booleanValue();
    }

    private static void checkRun(String id, JsonNode run) {
        fields(run, "value", "phase", "time", "playing", "speed", "diagnosed", "hint", "hintOpen",
                "pick", "rejected", "misses", "attempt", "watched", "completed");
        JsonNode param = run.get("value"), time = run.get("time"), speed = run.get("speed");
        require(param.isIntegralNumber() && param.canConvertToInt() && time.isNumber() && speed.isNumber(),
                400, "回放参数无效");
        int value = param.intValue();
        // 参数范围、步长和总时长与实验引擎一致，不接受伪造的请求明细或日志。
        boolean valid = switch (id) {
            case "vue" -> value >= 300 && value <= 1000 && value % 20 == 0;
            case "java" -> value >= 300 && value <= 900 && value % 50 == 0;
            default -> value >= 600 && value <= 1800 && value % 200 == 0;
        };
        require(valid, 400, "实验参数超出范围");
        int total = switch (id) {
            case "vue" -> value + 60;
            case "java" -> value + 1420;
            default -> Math.ceilDiv(value, 500) * 100 + 100;
        };
        double position = time.doubleValue();
        boolean playing = flag(run, "playing");
        require(position >= 0 && position <= total && !(playing && position == total)
                && Set.of(0.5, 1.0, 2.0).contains(speed.doubleValue()), 400, "回放位置或倍速无效");

        String phase = text(run.get("phase"));
        boolean base = "base".equals(phase), fixed = "fixed".equals(phase), fault = "fault".equals(phase);
        boolean watched = flag(run, "watched"), diagnosed = flag(run, "diagnosed"), completed = flag(run, "completed");
        boolean hint = flag(run, "hint"), hintOpen = flag(run, "hintOpen"), rejected = flag(run, "rejected");
        require((base || fixed || fault) && !(base && watched) && !(!base && position == total && !watched)
                && (!fixed || diagnosed) && completed == (fixed && watched), 400, "实验阶段无效");
        JsonNode misses = run.get("misses"), attempt = run.get("attempt"), pick = run.get("pick");
        require(misses.isIntegralNumber() && misses.canConvertToLong() && misses.longValue() >= 0
                && misses.longValue() <= MAX_SAFE_INTEGER && (attempt.isNull() || text(attempt).matches("[12]-[012]")),
                400, "实验答题记录无效");
        boolean choosing = fault && watched;
        require(fixed || choosing || !(diagnosed || hint || misses.longValue() != 0 || !attempt.isNull()),
                400, "实验尚未进入诊断阶段");
        require(!hintOpen || (choosing && !diagnosed && hint), 400, "提示状态无效");
        require(pick.isNull() || (choosing && pick.isIntegralNumber() && pick.canConvertToInt()
                && pick.intValue() >= 0 && pick.intValue() <= 2), 400, "实验选项无效");
        if (rejected) {
            int answer = diagnosed ? 0 : switch (id) { case "vue" -> 1; case "java" -> 2; default -> 0; };
            require(!pick.isNull() && pick.intValue() != answer
                    && ((diagnosed ? "2-" : "1-") + pick.intValue()).equals(attempt.stringValue(null)),
                    400, "实验反馈无效");
        }
    }
}
