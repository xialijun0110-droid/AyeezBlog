package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class AuthPolicyTest {
    @Test
    void publicNicknameHidesLegacyLoginNames() {
        assertEquals("用户", AuthPolicy.publicNickname(null, "reader"));
        assertEquals("用户", AuthPolicy.publicNickname(" Reader ", "reader"));
        assertEquals("用户", AuthPolicy.publicNickname("@READER", "reader"));
        assertEquals("读者", AuthPolicy.publicNickname(" 读者 ", "reader"));
    }

    @Test
    void activityRequiresExplicitAgeEvenWhenZeroIsValid() {
        var json = JsonMapper.builder().build();
        // 缺失的 age 不应被反序列化为零，避免将无效请求当成刚发生的用户操作。
        assertThrows(MismatchedInputException.class, () -> json.readValue(
                """
                {"session":"current"}
                """, SessionTiming.Activity.class));
        json.readValue("""
                {"session":"current","age":0}
                """, SessionTiming.Activity.class).validate("current");
    }

    @Test
    void activityRejectsStaleOrFutureEvents() {
        new SessionTiming.Activity("current", SessionTiming.MAX_AGE).validate("current");
        for (int age : new int[]{-1, SessionTiming.MAX_AGE + 1}) {
            var error = assertThrows(ResponseStatusException.class,
                    () -> new SessionTiming.Activity("current", age).validate("current"));
            assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        }
    }

    @Test
    void anotherTabsActivityCannotExtendANewSession() {
        var error = assertThrows(ResponseStatusException.class,
                () -> new SessionTiming.Activity("previous", 0).validate("current"));
        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }
}
