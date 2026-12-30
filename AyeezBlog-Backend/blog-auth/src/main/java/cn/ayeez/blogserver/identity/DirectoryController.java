package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.time.Duration;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.transaction.TransactionException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.server.authorization.client.*;
import org.springframework.security.oauth2.server.authorization.settings.*;

@RestController
@RequestMapping("/auth/manage")
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class DirectoryController {
    private final Sessions sessions;
    private final AuthPolicy p;
    private final RegisteredClientRepository clients;
    private final PasswordEncoder encoder;

    DirectoryController(Sessions sessions,AuthPolicy policy,RegisteredClientRepository clients,PasswordEncoder encoder) {
        this.sessions=sessions; this.p=policy; this.clients=clients; this.encoder=encoder;
    }
    @GetMapping
    Object view(HttpServletRequest req,@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int page) {
        sessions.admin(req);
        String query="%"+q+"%";
        long at=now();
        return Map.of(
            "users",p.db.queryForList("""
                select u.id,u.username,u.nickname,u.avatar,u.created_at,u.email,u.role,u.status,u.last_login_at,f.uid is not null as mfa,
                (select count(*) from auth_session s where s.uid=u.id and %s) as sessions
                from user u left join auth_factor f on u.id=f.uid
                where u.username like ? or u.email like ? or u.nickname like ? order by u.id limit 30 offset ?
                """.formatted(Sessions.ACTIVE_RULE),at,at-SessionTiming.ADMIN_IDLE,at-SessionTiming.MEMBER_IDLE,
                    query,query,query,Math.max(0,page)*30L),
            "roles",p.db.queryForList("select r.role_id,r.title,group_concat(permission order by permission) as scopes from auth_role r join auth_permission using(role_id) group by r.role_id,r.title"),
            "clients",p.db.queryForList("select id,client_id,client_name,redirect_uris,scopes from oauth2_registered_client order by client_id_issued_at desc"),
            "events",p.db.queryForList("select uid,action,source,device,created from auth_event order by id desc limit 60"));
    }
    @PostMapping("/user")
    @Transactional
    public Object change(@RequestBody Map<String,String> b,HttpServletRequest req) {
        var a=sessions.admin(req);
        sessions.recent(req);
        long uid=Long.parseLong(field(b,"id"));
        require(a.id()!=uid,403,"不能修改自己的角色或状态");
        var target=sessions.find("id",uid);
        require(target!=null,404,"找不到用户");
        String action=field(b,"action");
        // 变更权限前锁定操作者和目标，防止并发互相降权而丢失最后一位管理员。
        var active=p.db.queryForList("select id from user where role=1 and status=1 order by id for update",Long.class);
        require(active.contains(a.id()),403,"当前管理权限已变更");
        if("role".equals(action)){
            int role=Integer.parseInt(field(b,"role"));
            require(role>=0 && role<=2,400,"角色不存在");
            if(role==1) require(p.db.queryForObject("select count(*) from auth_factor where uid=?",Integer.class,uid)==1,
                    400,"用户必须先绑定验证器才能成为管理员");
            p.db.update("update user set role=? where id=?",role,uid);
        } else if("status".equals(action)){
            p.db.update("update user set status=? where id=?","1".equals(b.get("status"))?1:0,uid);
        } else require("revoke".equals(action),400,"未知操作");
        sessions.revoke(uid);
        p.audit(a.id(),action+":"+uid,req);
        return Map.of("ok",true);
    }
    @PostMapping("/permission")
    @Transactional
    public Object permission(@RequestBody Map<String,String> b,HttpServletRequest req) {
        var actor=sessions.admin(req);
        sessions.recent(req);
        int role=Integer.parseInt(field(b,"role"));
        // 站点管理和 MCP 审批权始终仅限管理员。
        require(role==0 || role==2,400,"此角色的权限受保护");
        boolean allow="1".equals(field(b,"draft"));
        if(allow) {
            p.db.update("insert ignore into auth_permission values(?,'blog:draft')",role);
        } else {
            p.db.update("delete from auth_permission where role_id=? and permission='blog:draft'",role);
            p.db.update("delete g from oauth2_authorization g join user u on g.principal_name=cast(u.id as binary) where u.role=?",role);
            p.db.update("delete g from oauth2_authorization_consent g join user u on g.principal_name=cast(u.id as binary) where u.role=?",role);
        }
        p.audit(actor.id(),"permission:"+role+":"+allow,req);
        return Map.of("ok",true);
    }
    @PostMapping("/clients")
    Object register(@RequestBody Map<String,String> b,HttpServletRequest r) {
        var a=sessions.admin(r);
        sessions.recent(r);
        String name=field(b,"name").strip(),redirect=field(b,"redirect");
        require(name.matches("[\\p{L}0-9_ .-]{1,80}"),400,"应用名称无效");
        URI uri=URI.create(redirect);
        require(uri.getHost()!=null && uri.getFragment()==null && uri.getUserInfo()==null && uri.getQuery()==null
                && !redirect.contains("*") && !redirect.contains(",") && ("https".equals(uri.getScheme()) ||
                ("http".equals(uri.getScheme()) && Set.of("localhost","127.0.0.1").contains(uri.getHost()))),400,"需要精确的 HTTPS 或本地回调地址");
        var scopes=new HashSet<>(Arrays.asList(field(b,"scopes").split(" +")));
        require(Set.of("openid","profile","email","blog:read","blog:draft","mcp:access").containsAll(scopes)
                && scopes.contains("openid"),400,"权限范围无效");
        String id=UUID.randomUUID().toString(), clientId="xia-"+random().substring(0,16);
        boolean confidential="server".equals(b.get("type"));
        String secret=confidential?random():"";
        var builder=RegisteredClient.withId(id).clientName(name).clientId(clientId)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri(redirect).scopes(values->values.addAll(scopes))
                .clientSettings(ClientSettings.builder().requireProofKey(true).requireAuthorizationConsent(true).build())
                .tokenSettings(TokenSettings.builder().authorizationCodeTimeToLive(Duration.ofMinutes(1))
                    .accessTokenTimeToLive(Duration.ofMinutes(15)).refreshTokenTimeToLive(Duration.ofDays(7))
                    .reuseRefreshTokens(false).build());
        if(confidential) builder.clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
                .clientSecret(encoder.encode(secret)).authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN);
        else builder.clientAuthenticationMethod(ClientAuthenticationMethod.NONE);
        clients.save(builder.build());
        p.audit(a.id(),"client:add:"+clientId,r);
        return Map.of("clientId",clientId,"secret",secret);
    }
    @PostMapping("/revoke")
    @Transactional
    public Object remove(@RequestBody Map<String,String> b,HttpServletRequest r){
        var a=sessions.admin(r);
        sessions.recent(r);
        String id=field(b,"id");
        p.db.update("delete from oauth2_authorization_consent where registered_client_id=?",id);
        p.db.update("delete from oauth2_authorization where registered_client_id=?",id);
        p.db.update("delete from oauth2_registered_client where id=?",id);
        p.audit(a.id(),"client:remove:"+id.substring(0,Math.min(id.length(),36)),r);
        return Map.of("ok",true);
    }
}

@RestControllerAdvice(assignableTypes={LoginController.class,DirectoryController.class,Providers.class})
class IdentityErrors {
    @ExceptionHandler({DataAccessException.class, TransactionException.class})
    ResponseEntity<?> unavailable(RuntimeException error) {
        if (!AuthConnections.disconnected(error)) throw error;
        return ResponseEntity.status(503).body(Map.of("message","账号服务连接中断，请稍后重试。"));
    }
    @ExceptionHandler(ImageCaptcha.CaptchaLocked.class)
    ResponseEntity<?> captchaLocked(ImageCaptcha.CaptchaLocked e) {
        return ResponseEntity.status(e.getStatusCode()).header("Retry-After", Long.toString(e.seconds))
                .body(Map.of("message",e.getReason(),"retryAfter",e.seconds));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> failure(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message",Objects.toString(e.getReason(),"请求失败")));
    }
    @ExceptionHandler({IllegalArgumentException.class,DuplicateKeyException.class})
    ResponseEntity<?> invalid() {
        return ResponseEntity.badRequest().body(Map.of("message","信息无效或已经绑定其他账号"));
    }
}
