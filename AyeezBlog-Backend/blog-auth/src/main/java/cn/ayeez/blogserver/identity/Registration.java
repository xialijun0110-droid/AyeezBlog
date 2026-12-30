package cn.ayeez.blogserver.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import static cn.ayeez.blogserver.identity.AuthPolicy.require;

@Service
@ConditionalOnProperty(name="xia.auth.enabled", havingValue="true")
class Registration {
    private final AuthPolicy policy;

    Registration(AuthPolicy policy) { this.policy = policy; }

    boolean open() {
        // 环境开关是上限，后台可暂停注册，不影响已绑定账号。
        return policy.registration && AuthConnections.read(() -> policy.db.queryForList(
                "select payload->>'$.open' from blog_setting where setting_key='registration'", String.class))
                .stream().allMatch("true"::equals);
    }

    void setOpen(boolean value) {
        require(policy.registration, 403, "当前环境未开放注册");
        policy.db.update("""
            insert into blog_setting(setting_key,payload) values('registration',?)
            on duplicate key update payload=?
            """, json(value), json(value));
    }

    private String json(boolean value) { return value ? "{\"open\":true}" : "{\"open\":false}"; }
}
