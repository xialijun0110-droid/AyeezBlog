package cn.ayeez.blogserver.service.impl;

import cn.ayeez.blogpojo.dto.request.PostBody;
import cn.ayeez.blogserver.config.ArticleSummaryAiProperties;
import cn.ayeez.blogserver.identity.MemberWriting;
import cn.ayeez.blogserver.mapper.BlogPostTagMapper;
import cn.ayeez.blogserver.mapper.PostMapper;
import cn.ayeez.blogserver.service.TaxonomyService;
import cn.ayeez.blogserver.service.ai.ArticleSummaryAiService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PostServiceImplTest {
    private final List<String> events = new ArrayList<>();
    private int revisions = 1;
    private boolean failTags;

    // 记录真实 TransactionTemplate 的提交与回滚顺序，不连接数据库或调用模型。
    private final TransactionTemplate tx = new TransactionTemplate(new PlatformTransactionManager() {
        public TransactionStatus getTransaction(TransactionDefinition definition) {
            events.add("begin");
            return new SimpleTransactionStatus();
        }

        public void commit(TransactionStatus status) { events.add("commit"); }
        public void rollback(TransactionStatus status) { events.add("rollback"); }
    });

    private <T> T mapper(Class<T> type) {
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (proxy, method, args) -> {
            events.add(method.getName());
            if (method.getName().equals("saveRevision")) return revisions;
            if (failTags && method.getName().equals("deleteByPostId")) throw new IllegalStateException("标签写入失败");
            return null;
        }));
    }

    private PostServiceImpl service() {
        var config = new ArticleSummaryAiProperties();
        config.setEnabled(true);
        var summary = new ArticleSummaryAiService(null, config, null) {
            @Override public String generate(String title, String content) {
                events.add("summary");
                return "自动简介";
            }
        };
        var members = new DefaultListableBeanFactory().getBeanProvider(MemberWriting.class);
        return new PostServiceImpl(mapper(PostMapper.class), members, new TaxonomyService(null, null),
                mapper(BlogPostTagMapper.class), summary, null, tx);
    }

    private PostBody post() {
        var post = new PostBody();
        post.setId("article-1");
        post.setContent("正文");
        return post;
    }

    @Test
    void insertsWithSummaryPreparedBeforeTransaction() {
        var post = post();
        service().add(post);
        assertEquals("自动简介", post.getDescription());
        assertEquals(List.of("summary", "begin", "add", "deleteByPostId", "commit"), events);
    }

    @Test
    void updateKeepsManualSummaryAndSavesRevisionBeforeWriting() {
        var post = post();
        post.setDescription("人工简介");
        service().update(post);
        assertEquals("人工简介", post.getDescription());
        assertEquals(List.of("begin", "saveRevision", "update", "deleteByPostId", "commit"), events);
    }

    @Test
    void missingOriginalAbortsUpdate() {
        revisions = 0;
        assertThrows(IllegalArgumentException.class, () -> service().update(post()));
        assertEquals(List.of("summary", "begin", "saveRevision", "rollback"), events);
    }

    @Test
    void tagFailureRollsBackRevisionAndArticleTogether() {
        failTags = true;
        assertThrows(IllegalStateException.class, () -> service().update(post()));
        assertEquals(List.of("summary", "begin", "saveRevision", "update", "deleteByPostId", "rollback"), events);
    }
}
