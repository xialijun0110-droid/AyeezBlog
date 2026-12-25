package cn.ayeez.blogserver.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SkillSearchService {
    public record Searches(Set<String> terms, List<String> popular) {}

    // 仅用于限定可上传的公开技能词。热度完全来自实际搜索，不预置排名或次数。
    private static final Set<String> TERMS = Set.of(
            "开发编程", "办公效率", "内容创作", "数据分析", "设计创意",
            "Java 代码审查", "Java", "Spring Boot", "代码", "代码审查", "审查代码", "检查Java代码", "代码检查", "找bug", "review",
            "智能周报生成", "周报", "写周报", "工作总结", "总结工作", "工作汇报",
            "Excel 数据分析", "Excel", "表格", "表格分析", "数据清洗", "数据汇总", "分析表格",
            "技术文章写作", "技术博客", "写博客", "写文章", "Markdown", "写作",
            "界面设计走查", "界面设计", "UI", "UI 走查", "视觉规范", "检查页面", "UI设计", "设计验收",
            "SQL 性能诊断", "SQL", "MySQL", "慢SQL", "优化SQL", "查询优化", "数据库", "索引优化",
            "简历项目优化", "简历", "求职", "简历优化", "优化简历", "写简历",
            "会议纪要整理", "会议纪要", "整理会议", "写纪要", "任务跟进",
            "图表选型助手", "图表", "可视化", "更新日志撰写", "更新日志", "产品文案", "Git",
            "照片配色提取", "配色", "色板", "视觉设计", "接口用例设计", "接口", "API", "测试用例",
            "转化漏斗分析", "漏斗分析", "转化率", "用户行为", "界面文案打磨", "文案", "交互文案", "用户体验",
            "短视频分镜", "短视频", "分镜", "脚本");

    private final StudioSettings settings;
    private final JdbcTemplate db;

    public Searches read() {
        if (!settings.site().analytics()) return new Searches(Set.of(), List.of());
        return new Searches(TERMS, popular());
    }

    public List<String> record(String term) {
        if (term == null || !TERMS.contains(term)) throw new IllegalArgumentException("仅支持公开技能搜索词");
        if (!settings.site().analytics()) return List.of();
        db.update("""
                INSERT INTO skill_search_daily (stat_date, term, search_count) VALUES (CURRENT_DATE, ?, 1)
                ON DUPLICATE KEY UPDATE search_count = search_count + 1
                """, term);
        return popular();
    }

    private List<String> popular() {
        // 当天和前六个自然日按数据库日期计算，和写入使用同一时区。
        return db.queryForList("""
                SELECT term FROM skill_search_daily
                WHERE stat_date BETWEEN CURRENT_DATE - INTERVAL 6 DAY AND CURRENT_DATE
                GROUP BY term
                ORDER BY SUM(search_count) DESC, MAX(stat_date) DESC, term
                LIMIT 4
                """, String.class).stream().filter(TERMS::contains).toList();
    }
}
