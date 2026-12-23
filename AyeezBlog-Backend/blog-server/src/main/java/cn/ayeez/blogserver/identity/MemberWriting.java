package cn.ayeez.blogserver.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
@ConditionalOnProperty(name="xia.auth.enabled", havingValue="true")
public class MemberWriting {
    private final MemberStore members;

    MemberWriting(MemberStore members) {
        this.members = members;
    }

    // 仅记录本人在后台保存文章的行为，后台任务不归到站长名下。
    public void postsChanged() {
        members.policy.inboxChanged(0);
    }

    public void record() {
        postsChanged();
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes request
                && request.getRequest().getServletPath().startsWith("/admin/post/")) {
            var author = members.sessions.admin(request.getRequest());
            members.activity(author.id(), "write", 1);
        }
    }
}
