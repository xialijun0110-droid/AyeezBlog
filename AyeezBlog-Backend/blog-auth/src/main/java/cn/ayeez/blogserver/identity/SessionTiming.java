package cn.ayeez.blogserver.identity;

import com.fasterxml.jackson.annotation.JsonProperty;
import static cn.ayeez.blogserver.identity.AuthPolicy.require;

// 所有时间均以秒计。session 仅用于区分登录会话，不作为认证凭证。
public record SessionTiming(String session, long now, long idleAt, long expires) {
    public static final long ADMIN_IDLE = 15 * 60;
    public static final long ADMIN_LIFETIME = 12 * 60 * 60;
    public static final long MEMBER_IDLE = 60 * 60;
    public static final long MEMBER_LIFETIME = 7 * 24 * 60 * 60;
    public static final int MAX_AGE = 30;

    static long idle(boolean admin) {
        return admin ? ADMIN_IDLE : MEMBER_IDLE;
    }

    public record Activity(String session, @JsonProperty(required=true) int age) {
        public void validate(String expected) {
            require(age >= 0 && age <= MAX_AGE, 400, "操作时间无效");
            require(expected.equals(session), 409, "登录会话已切换，请刷新页面");
        }
    }
}
