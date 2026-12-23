package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.require;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.HtmlUtils;
import org.springframework.security.oauth2.server.authorization.*;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

@RestController
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class ConsentController {
    private static final Map<String,String> LABELS=Map.of(
        "profile","查看用户名","email","查看已验证邮箱","blog:read","读取博客文章",
        "blog:draft","创建及管理待审草稿","mcp:access","进入 XIA-MCP 工作台");
    private final Sessions sessions;
    private final RegisteredClientRepository apps;
    private final OAuth2AuthorizationService grants;
    ConsentController(Sessions s,RegisteredClientRepository apps,OAuth2AuthorizationService grants){
        this.sessions=s; this.apps=apps; this.grants=grants;
    }
    @GetMapping(value="/auth/consent",produces=MediaType.TEXT_HTML_VALUE)
    String consent(@RequestParam("client_id") String clientId,@RequestParam String state,HttpServletRequest req){
        var account=sessions.user(req);
        var app=apps.findByClientId(clientId);
        var grant=grants.findByToken(state,new OAuth2TokenType("state"));
        require(app!=null && grant!=null && app.getId().equals(grant.getRegisteredClientId())
                && Long.toString(account.id()).equals(grant.getPrincipalName()),403,"本次授权已失效");
        OAuth2AuthorizationRequest request=grant.getAttribute(OAuth2AuthorizationRequest.class.getName());
        StringBuilder choices=new StringBuilder();
        for(String scope:request.getScopes()){
            if(!LABELS.containsKey(scope)) continue;
            choices.append("<label><input type=checkbox name=\"scope\" value=\"").append(scope)
                    .append("\" checked> ").append(LABELS.get(scope)).append("</label>");
        }
        return """
            <!doctype html><html lang="zh-CN"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <meta name="referrer" content="no-referrer"><title>应用授权 · XIA</title>
            <style>
            :root{color-scheme:light dark}body{margin:0;padding:24px;font:16px/1.7 system-ui}
            main{margin:8vh auto;max-width:430px;padding:24px;border:1px solid #8886;border-radius:20px;overflow-wrap:anywhere}
            small{background:#ffda51;color:#171717;font:600 12px monospace;padding:6px 10px;border-radius:16px}
            label,button{display:block;padding:12px 0}button{width:100%%;font:inherit;border:1px solid #8886;border-radius:12px;
            cursor:pointer;margin:12px 0;background:transparent}button:first-of-type{background:#ffda51;color:#171717}
            </style><main><small>XIA / CONNECT</small><h2>允许 %s 使用你的账号？</h2>
            <p>当前用户 · %s</p><p>同意后，应用将获得你的用户编号，以及下方勾选的权限。</p>
            <form method="post" action="/oauth2/authorize">
            <input type="hidden" name="client_id" value="%s"><input type="hidden" name="state" value="%s">
            %s<button type="submit">同意授权</button></form>
            <form method="post" action="/oauth2/authorize">
            <input type="hidden" name="client_id" value="%s"><input type="hidden" name="state" value="%s">
            <button type="submit" style="background:transparent;color:inherit">拒绝</button></form></main></html>
            """.formatted(HtmlUtils.htmlEscape(app.getClientName()),HtmlUtils.htmlEscape(account.username()),
                HtmlUtils.htmlEscape(clientId),HtmlUtils.htmlEscape(state),choices,
                HtmlUtils.htmlEscape(clientId),HtmlUtils.htmlEscape(state));
    }
}
