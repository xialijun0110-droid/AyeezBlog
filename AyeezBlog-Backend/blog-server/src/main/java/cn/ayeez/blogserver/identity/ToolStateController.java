package cn.ayeez.blogserver.identity;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

import java.util.Map;

import static cn.ayeez.blogserver.identity.AuthPolicy.require;

@RestController
@RequestMapping("/auth/center/tools/{tool}")
@ConditionalOnProperty(name = "xia.auth.enabled", havingValue = "true")
@RequiredArgsConstructor
class ToolStateController {
    private final MemberStore members;
    private final ToolStateStore tools;

    @GetMapping
    ToolStateStore.Snapshot load(@PathVariable String tool, HttpServletRequest request) {
        ToolStateStore.checkTool(tool);
        var account = members.sessions.current(request);
        return account == null ? new ToolStateStore.Snapshot(0, 0, null) : tools.load(account.id(), tool);
    }

    @PostMapping
    Map<String, Long> save(@PathVariable String tool, @RequestBody JsonNode body, HttpServletRequest request) {
        long uid = members.uid(request);
        ToolStateStore.checkTool(tool);
        require(body != null && body.isObject() && body.size() == 3 && body.has("state")
                && body.path("uid").isIntegralNumber() && body.get("uid").canConvertToLong()
                && body.path("version").isIntegralNumber() && body.get("version").canConvertToLong(),
                400, "缺少有效的账号或版本信息");
        // 请求中的 uid 只校验打开工具时的身份，数据库读写始终使用实际会话账号。
        require(body.get("uid").longValue() == uid, 409, "登录账号已切换，请重新打开工具");
        long version = tools.save(uid, tool, body.get("version").longValue(), body.get("state"));
        return Map.of("uid", uid, "version", version);
    }
}
