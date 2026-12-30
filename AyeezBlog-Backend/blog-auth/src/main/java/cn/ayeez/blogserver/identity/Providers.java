package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.env.Environment;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.*;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;

@RestController
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class Providers {
    final Map<String,ClientRegistration> registrations=new LinkedHashMap<>();
    private final AuthPolicy p;
    private final Sessions sessions;
    private final TransactionTemplate tx;
    private final Registration registration;
    private final ImageCaptcha images;
    Providers(AuthPolicy p,Environment env,Sessions sessions,TransactionTemplate tx,Registration registration,
              ImageCaptcha images) {
        this.images = images;
        this.registration=registration;
        this.p=p; this.sessions=sessions; this.tx=tx;
        for(String name:List.of("github","google")) {
            String id=env.getProperty("xia.auth."+name+".id","");
            String secret=env.getProperty("xia.auth."+name+".secret","");
            if(id.isBlank() || secret.isBlank()) continue;
            var provider=CommonOAuth2Provider.valueOf(name.toUpperCase(Locale.ROOT));
            registrations.put(name,provider.getBuilder(name).clientId(id).clientSecret(secret)
                    .scope(name.equals("github")?new String[]{"read:user"}:new String[]{"openid","email","profile"})
                    .redirectUri(p.issuer+"/login/oauth2/code/"+name).build());
        }
    }
    Set<String> names() {return registrations.keySet();}

    @PostMapping("/auth/provider/{name}")
    Object prepare(@PathVariable String name,@RequestBody Map<String,String> b,HttpServletRequest r) {
        require(names().contains(name),404,"未配置第三方登录");
        p.limit("social:"+r.getRemoteAddr(),20,300);
        boolean binding="bind".equals(b.get("intent"));
        String target="login";
        if ("register".equals(b.get("intent"))) {
            AuthConnections.begin(() -> images.verify(ImageCaptcha.Purpose.REGISTER, b, r.getRemoteAddr()));
            target = "register";
        } else if(binding) {
            var a=sessions.user(r);
            sessions.recent(r);
            target=""+a.id();
        } else if (!("github".equals(name) && "login".equals(b.get("intent")))) {
            AuthConnections.begin(() -> images.verify(ImageCaptcha.Purpose.LOGIN, b, r.getRemoteAddr()));
        }
        r.getSession().setAttribute("xia-link",p.ticket("oauth",target,name,300));
        return Map.of("url",p.issuer+"/oauth2/authorization/"+name);
    }
    void success(HttpServletRequest r,HttpServletResponse response,Authentication auth)throws IOException {
        try {
            var token=(OAuth2AuthenticationToken)auth;
            String name=token.getAuthorizedClientRegistrationId();
            var principal=token.getPrincipal();
            String subject=principal instanceof OidcUser oidc?oidc.getSubject():Objects.toString(principal.getAttribute("id"),"");
            String raw=(String)r.getSession().getAttribute("xia-link");
            require(raw!=null && !subject.isBlank(),403,"登录状态已失效");
            var challenge=p.challenge(raw,"oauth");
            p.consume(raw);
            require(name.equals(challenge.get("proof")),403,"登录方式不匹配");
            String target=challenge.get("subject").toString();
            r.getSession().removeAttribute("xia-link");
            if(!"login".equals(target) && !"register".equals(target)) {
                var a=sessions.user(r);
                sessions.recent(r);
                require(target.equals(""+a.id()),403,"绑定请求无效");
                p.db.update("insert into auth_identity values(?,?,?)",name,subject,a.id());
                p.audit(a.id(),"bind:"+name,r);
                response.sendRedirect(p.issuer+"/account");
                return;
            }
            Long uid=tx.execute(status->{
                var linked=p.db.queryForList("select uid from auth_identity where provider=? and subject=?",Long.class,name,subject);
                // 注册凭证不得用于登录已绑定的账号。
                if (!linked.isEmpty()) {
                    require("login".equals(target), 403, "该账号已绑定，请使用登录入口");
                    return linked.getFirst();
                }
                // 只有授权完成并按第三方身份查无绑定时，才提示用户绑定已有账号。
                if ("login".equals(target)) return null;
                require("register".equals(target) && registration.open(),403,"请使用原账号登录后绑定");
                String email=principal.getAttribute("email");
                require(email==null || sessions.find("email",email)==null,409,"请使用原账号登录后绑定");
                String username=name+"_"+random().substring(0,12);
                String nick=Objects.toString(principal.getAttribute("name"),username);
                String avatar=principal.getAttribute("github".equals(name)?"avatar_url":"picture");
                p.db.update("insert into user(username,nickname,avatar) values(?,?,?)",username,
                        nick.substring(0,Math.min(48,nick.length())),avatar);
                long id=sessions.find("username",username).id();
                p.db.update("insert into auth_identity values(?,?,?)",name,subject,id);
                return id;
            });
            if (uid==null) {
                reject(r,response,"github".equals(name) ? "github-unlinked" : "unlinked");
                return;
            }
            var step=sessions.start(sessions.find("id",uid),name,r,response);
            response.sendRedirect(p.issuer+"/account?step="+step.get("next"));
        } catch(RuntimeException e) {failure(r,response,e);}
    }
    // 回调地址只返回固定的提示类型，不转发授权码、异常信息或第三方响应。
    static String failureReason(Throwable error) {
        for (Throwable cause=error; cause!=null; cause=cause.getCause()) {
            if (cause instanceof IOException) return "network";
            if (cause instanceof OAuth2AuthenticationException oauth &&
                    "access_denied".equals(oauth.getError().getErrorCode())) return "cancelled";
        }
        return "authorization";
    }
    void failure(HttpServletRequest r,HttpServletResponse response,Exception error)throws IOException {
        reject(r,response,failureReason(error));
    }
    private void reject(HttpServletRequest r,HttpServletResponse response,String reason)throws IOException {
        if(r.getSession(false)!=null) r.getSession(false).invalidate();
        p.audit(null,"social:failed",r);
        response.sendRedirect(p.issuer+"/account?step=failed&reason="+reason);
    }
    // 第三方令牌只用于本次登录，不将其持久化到用户会话。
    static final OAuth2AuthorizedClientRepository TRANSIENT=new OAuth2AuthorizedClientRepository(){
        public <T extends OAuth2AuthorizedClient> T loadAuthorizedClient(String id,Authentication a,HttpServletRequest r){return null;}
        public void saveAuthorizedClient(OAuth2AuthorizedClient c,Authentication a,HttpServletRequest r,HttpServletResponse s){}
        public void removeAuthorizedClient(String id,Authentication a,HttpServletRequest r,HttpServletResponse s){}
    };
}
