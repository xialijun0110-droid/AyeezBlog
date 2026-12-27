package cn.ayeez.blogserver.service;

import cn.ayeez.blogserver.service.KnowledgeService.Answer;
import cn.ayeez.blogserver.service.KnowledgeService.Hit;
import cn.ayeez.blogserver.service.ai.StudioModels;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class KnowledgeServiceTest {
    private static final Hit FIRST = new Hit("1", "标题甲", "片段甲");
    private static final Hit SECOND = new Hit("2", "标题乙", "片段乙");
    private final List<String> events = new ArrayList<>();
    private List<Hit> hits = List.of(FIRST, SECOND);
    private boolean enabled = true;
    private String completion = "答案 [2]";

    // 直接记录额度检查、模型和候选查询的调用顺序，无需密钥或数据库。
    private final StudioSettings settings = new StudioSettings(null, null) {
        @Override public Site site() {
            events.add("check");
            return new Site("博客", "", "#123456", "", "", "", "", "", "", "",
                    List.of(), enabled, false, true);
        }
    };
    private final StudioModels models = new StudioModels(settings, null, null) {
        @Override public String chat(String instruction, String content, int maxTokens) {
            events.add(maxTokens + ":" + content);
            return instruction.startsWith("将检索问题改写") ? "一，二,一、三\n" + "长".repeat(49) + ",四,五,六" : completion;
        }
    };
    private final KnowledgeService service = new KnowledgeService(null, models, settings) {
        @Override List<Hit> find(List<String> terms, int limit) {
            events.add(limit + ":" + String.join(",", terms));
            return hits;
        }
    };

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"text", "", "ASK", "other"})
    void fullTextAndUnknownModesNeverUseAi(String mode) {
        enabled = false;
        assertEquals(new Answer(hits, ""), service.search("  a%_  ", mode));
        assertEquals(List.of("30:a%_"), events);
    }

    @Test
    void validatesBeforeChargingAndAllowsExactlyTwoHundredCharacters() {
        for (String input : new String[]{null, "   ", "字".repeat(201)}) {
            assertEquals("请输入 1–200 字的关键词或问题", assertThrows(IllegalArgumentException.class,
                    () -> service.search(input, "ask")).getMessage());
        }
        assertTrue(events.isEmpty());
        assertEquals(hits, service.search("字".repeat(200), "text").sources());
    }

    @ParameterizedTest
    @ValueSource(strings = {"semantic", "ask"})
    void checksAiAvailabilityBeforeExpandingOrSearching(String mode) {
        enabled = false;
        assertEquals("站长暂未开放 AI，请使用全文搜索", assertThrows(IllegalArgumentException.class,
                () -> service.search("问题", mode)).getMessage());
        assertEquals(List.of("check"), events);
    }

    @Test
    void semanticSearchOnlyReordersExistingHitsAndKeepsUnrankedOnes() {
        completion = "2,2,0,99，错误";
        assertEquals(new Answer(List.of(SECOND, FIRST), ""), service.search(" 问题 ", "semantic"));
        assertEquals(List.of("check", "256:问题", "12:问题,一,二,三,四,五",
                "256:问题：问题\n资料：\n1. 标题甲 — 片段甲\n2. 标题乙 — 片段乙\n"), events);
    }

    @Test
    void singleSemanticResultSkipsRanking() {
        hits = List.of(FIRST);
        assertEquals(new Answer(hits, ""), service.search("问题", "semantic"));
        assertEquals(List.of("check", "256:问题", "12:问题,一,二,三,四,五"), events);
    }

    @Test
    void answerUsesOriginalSourceOrderAndNumbering() {
        assertEquals(new Answer(hits, "答案 [2]"), service.search("问题", "ask"));
        assertEquals(List.of("check", "256:问题", "5:问题,一,二,三,四,五",
                "1200:问题：问题\n文章资料：\n[1] 标题甲\n片段甲\n[2] 标题乙\n片段乙\n"), events);
    }

    @ParameterizedTest
    @ValueSource(strings = {"semantic", "ask"})
    void noHitsSkipTheSecondModelCall(String mode) {
        hits = List.of();
        assertEquals(new Answer(List.of(), ""), service.search("问题", mode));
        assertEquals(3, events.size());
    }
}
