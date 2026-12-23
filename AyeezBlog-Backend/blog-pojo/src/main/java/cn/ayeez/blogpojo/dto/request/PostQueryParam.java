package cn.ayeez.blogpojo.dto.request;

import lombok.Data;
import java.time.LocalDateTime;

/**
 * 文章分页查询参数
 */
@Data
public class PostQueryParam {
    /**
     * 页码，默认第1页
     */
    private Integer page = 1;
    
    /**
     * 每页大小，默认10条
     */
    private Integer pageSize = 10;
    
    /**
     * 文章标题搜索关键词
     */
    private String title;

    /**
     * 兼容字段：部分前端使用 keyword 传搜索词
     */
    private String keyword;

    /** 按分类、上级分类或标签的完整名称筛选。 */
    private String topic;

    /** 为 null 时不限定推荐状态。 */
    private Boolean featured;

    /** 归档、文章合集按需查询分类和标签，普通分页不增加关联开销。 */
    private boolean includeTopics;
    
    /**
     * 开始时间
     */
    private LocalDateTime begin;
    
    /**
     * 结束时间
     */
    private LocalDateTime end;
    
    /**
     * 排序字段
     */
    private String orderBy = "create_time";
    
    /**
     * 排序方式：asc/desc
     */
    private String orderType = "desc";
}
