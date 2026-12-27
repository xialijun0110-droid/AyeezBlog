package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ToolStateStoreTest {
    private final JsonMapper json = JsonMapper.builder().build();
    private int dbCalls;
    // 在保存入口验证真实校验顺序，使用无数据源的替身记录账号查询和保存。
    private final ToolStateStore store = new ToolStateStore(new JdbcTemplate() {
        @Override
        public <T> List<T> queryForList(String sql, Class<T> type, Object... args) {
            dbCalls++;
            return List.of(type.cast(args[0]));
        }

        @Override
        public int update(String sql, Object... args) {
            dbCalls++;
            return 1;
        }
    }, json);

    @ParameterizedTest
    @CsvSource({"vue,300,360", "vue,1000,1060", "java,300,1720", "java,900,2320",
            "redis,600,300", "redis,1000,300", "redis,1200,400", "redis,1800,500"})
    void respectsScenarioDurationAtTheEndOfPlayback(String id, int value, int duration) {
        var run = run(value, duration);
        assertEquals(1, store.save(7, "fault-lab", 0, state(id, run)));
        assertEquals(2, dbCalls);
        reject(state(id, run.put("playing", true)), "回放位置或倍速无效");
        reject(state(id, run.put("playing", false).put("time", duration + 1)), "回放位置或倍速无效");
    }

    @ParameterizedTest
    @CsvSource({"vue,280", "vue,310", "vue,1020", "java,250", "java,320", "java,950",
            "redis,400", "redis,700", "redis,2000"})
    void checksBoundsAndStepBeforePlaybackTime(String id, int value) {
        reject(state(id, run(value, -1)), "实验参数超出范围");
    }

    @ParameterizedTest
    @CsvSource({"vue,1", "java,2", "redis,0"})
    void rejectedAnswerMustBeWrongForTheCurrentStage(String id, int culprit) {
        var run = run(600, 0).put("phase", "fault").put("watched", true).put("rejected", true);
        for (int stage = 1; stage <= 2; stage++) {
            run.put("diagnosed", stage == 2);
            for (int pick = 0; pick <= 2; pick++) {
                run.put("pick", pick).put("attempt", stage + "-" + pick);
                if (pick == (stage == 1 ? culprit : 0)) reject(state(id, run), "实验反馈无效");
                else assertEquals(2, store.save(7, "fault-lab", 1, state(id, run)));
            }
        }
    }

    @Test
    void checksBookmarksAndAllScenarioIdsBeforeIndividualRuns() {
        var state = json.createObjectNode();
        var records = state.putObject("records");
        records.putObject("vue");
        records.putObject("unknown");
        var bookmarks = state.putArray("bookmarks").add("unknown");
        reject(state, "收藏记录重复或不存在");
        bookmarks.removeAll();
        reject(state, "实验场景无效");
    }

    private ObjectNode run(int value, int time) {
        return ((ObjectNode) json.readTree("""
                {"phase":"base","playing":false,"speed":1,"diagnosed":false,"hint":false,"hintOpen":false,
                 "pick":null,"rejected":false,"misses":0,"attempt":null,"watched":false,"completed":false}
                """)).put("value", value).put("time", time);
    }

    private ObjectNode state(String id, ObjectNode run) {
        var state = json.createObjectNode();
        state.putObject("records").set(id, run);
        state.putArray("bookmarks").add(id);
        return state;
    }

    private void reject(ObjectNode state, String reason) {
        int before = dbCalls;
        var error = assertThrows(ResponseStatusException.class, () -> store.save(7, "fault-lab", 0, state));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        assertEquals(reason, error.getReason());
        assertEquals(before, dbCalls);
    }
}
