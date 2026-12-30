package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import static cn.ayeez.blogserver.identity.ImageCaptcha.Purpose.*;
import static cn.ayeez.blogserver.identity.Sessions.Account;
import jakarta.servlet.http.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.*;
import java.nio.charset.StandardCharsets;

@RestController
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class LoginController {
    private final AuthPolicy p;
    private final JdbcTemplate db;
    private final Sessions sessions;
    private final MailCodes mail;
    private final Factors factors;
    private final PasswordEncoder encoder;
    private final Providers providers;
    private final Registration registration;
    private final ImageCaptcha images;
    private final PasswordTransport transport;
    LoginController(AuthPolicy p,Sessions s,MailCodes mail,Factors factors,PasswordEncoder encoder,Providers providers,
                    Registration registration, ImageCaptcha images, PasswordTransport transport) {
        this.transport = transport;
        this.images = images;
        this.registration = registration;
        this.p=p; this.db=p.db; sessions=s; this.mail=mail; this.factors=factors; this.encoder=encoder; this.providers=providers;
    }

    @GetMapping("/auth/options")
    Map<String,Object> options() {
        return Map.of("email",mail.ready(),"registration",registration.open(),"registrationAllowed",p.registration,"issuer",p.issuer,"providers",providers.names());
    }
    @GetMapping("/auth/captcha")
    Object captcha(HttpServletRequest request) throws java.io.IOException {
        return images.issue(REGISTER, request.getRemoteAddr());
    }

    @GetMapping("/auth/login/captcha")
    Object loginCaptcha(HttpServletRequest request) throws java.io.IOException {
        return images.issue(LOGIN, request.getRemoteAddr());
    }

    @PostMapping("/auth/manage/registration")
    Object signupPolicy(@RequestBody Map<String,String> body, HttpServletRequest request) {
        var admin = sessions.admin(request);
        sessions.recent(request);
        String value = field(body, "open");
        require(Set.of("true","false").contains(value), 400, "注册设置无效");
        registration.setOpen(Boolean.parseBoolean(value));
        p.audit(admin.id(), "registration:" + value, request);
        return options();
    }

    @PostMapping("/auth/email/send")
    Map<String,String> send(@RequestBody Map<String,String> b,HttpServletRequest r) {
        String purpose=field(b,"purpose");
        if("bind".equals(purpose)) sessions.user(r);
        if("register".equals(purpose)) AuthConnections.begin(() -> images.verify(REGISTER, b, r.getRemoteAddr()));
        // 邮箱登录在发送时验证图片，之后凭一次性邮件凭证完成登录。
        if ("login".equals(purpose)) AuthConnections.begin(() -> images.verify(LOGIN, b, r.getRemoteAddr()));
        return Map.of("ticket",mail.send(MailCodes.email(b),purpose,r.getRemoteAddr()));
    }
    String hashPassword(String password) {
        require(password.length()>=12 && password.getBytes(StandardCharsets.UTF_8).length<=72,400,"密码至少 12 位，最多 72 字节");
        return encoder.encode(password);
    }
    @PostMapping("/auth/register")
    Object register(@RequestBody Map<String,String> b,HttpServletRequest r,HttpServletResponse response) {
        require(registration.open(),403,"暂未开放注册");
        String name=field(b,"username").strip();
        require(name.matches("[a-zA-Z0-9_-]{3,40}"),400,"用户名应为 3 至 40 位字母、数字、横线或下划线");
        String password=transport.decrypt(r.getServletPath(),b.get("password"));
        // 开启邮件时，图形验证在发放注册专用邮件凭证前完成。
        if (mail.ready()) {
            String email=mail.verify(b,"register");
            db.update("insert into user(username,email,verified_at,password,role) values(?,?,now(),?,0)",name,email,hashPassword(password));
        } else {
            AuthConnections.begin(() -> images.verify(REGISTER, b, r.getRemoteAddr()));
            db.update("insert into user(username,password,role) values(?,?,0)",name,hashPassword(password));
        }
        return sessions.start(sessions.find("username",name),"register",r,response);
    }
    @PostMapping("/auth/login/email")
    Object email(@RequestBody Map<String,String> b,HttpServletRequest r,HttpServletResponse response) {
        String email=mail.verify(b,"login");
        return sessions.start(sessions.find("email",email),"email",r,response);
    }
    @PostMapping({"/auth/login/password","/auth/login/admin","/admin/login"})
    Object login(@RequestBody Map<String,String> b,HttpServletRequest r,HttpServletResponse response) {
        String name=field(b,"username").strip();
        // 前台与管理端共用计数。先校验一次性图片，再进入密码和动态码校验。
        AuthConnections.begin(() -> images.verify(LOGIN, b, r.getRemoteAddr()));
        boolean legacy=r.getServletPath().equals("/admin/login");
        boolean adminOnly=legacy || r.getServletPath().equals("/auth/login/admin");
        p.limit("login:"+r.getRemoteAddr(),12,900);
        p.limit("login-global",60,600);
        String normalized=java.text.Normalizer.normalize(name,java.text.Normalizer.Form.NFKD)
                .toLowerCase(Locale.ROOT).replaceAll("\\p{M}+","");
        p.limit("name:"+normalized,10,900);
        String pass=transport.decrypt(r.getServletPath(),b.get("password"));
        var a=sessions.find("username",name);
        if(a==null || !a.active() || a.password()==null || "admin".equals(pass) ||
                pass.getBytes(StandardCharsets.UTF_8).length>72 || !encoder.matches(pass,a.password()) ||
                (adminOnly && !a.admin()) || (legacy && !factors.verify(a.id(),b.get("code")))) {
            p.audit(a==null?null:a.id(),"login:failed",r);
            require(false,403, legacy ? "账号、密码或动态码错误" : "账号或密码错误，或无登录权限");
        }
        if(legacy) return ok(sessions.issue(a,"password+totp",r,response));
        return sessions.start(a,"password",r,response);
    }
    @PostMapping("/auth/mfa/enroll")
    Object enroll(@RequestBody Map<String,String> body, HttpServletRequest request) {
        p.limit("verify:"+request.getRemoteAddr(), 30, 900);
        var codes = factors.enroll(field(body,"ticket"), field(body,"code"));
        return Map.of("codes", codes);
    }

    @PostMapping({"/auth/mfa/verify","/auth/mfa/recovery"})
    Object second(@RequestBody Map<String,String> b,HttpServletRequest r,HttpServletResponse response) {
        p.limit("verify:"+r.getRemoteAddr(),30,900);
        String raw=sessions.cookie("xia-step",r);
        var t=p.challenge(raw,"mfa");
        long uid=Long.parseLong(t.get("subject").toString());
        String code=field(b,"code");
        boolean recovery=r.getServletPath().endsWith("/recovery");
        if(!(recovery?factors.recover(uid,code):factors.verify(uid,code))) {
            p.audit(uid,"mfa:failed",r);
            p.failed(raw);
        }
        p.consume(raw);
        if(recovery) sessions.revoke(uid);
        return sessions.issue(sessions.find("id",uid),t.get("proof")+(recovery?"+recovery":"+totp"),r,response);
    }
    @PostMapping("/auth/password/reset")
    Object reset(@RequestBody Map<String,String> b,HttpServletRequest r) {
        String password=transport.decrypt(r.getServletPath(),b.get("password"));
        String email=mail.verify(b,"reset");
        var a=sessions.find("email",email);
        require(a!=null && a.active(),400,"无法重置此账号");
        if(a.admin() || factors.enabled(a.id()))
            require(factors.verify(a.id(),b.get("totp")),403,"需要有效的验证器动态码");
        change(a.id(),password);
        p.audit(a.id(),"password:reset",r);
        return ok(true);
    }
    private void change(long id,String password) {
        db.update("update user set password=?,password_changed_at=now() where id=?",hashPassword(password),id);
        sessions.revoke(id);
    }
    @GetMapping("/auth/me")
    Object me(HttpServletRequest r) {
        var a=sessions.user(r);
        Map<String,Object> result=new HashMap<>(db.queryForMap("select id,username,nickname,email,avatar,role from user where id=?",a.id()));
        result.put("mfa",factors.enabled(a.id()));
        result.put("identities",db.queryForList("select provider from auth_identity where uid=?",String.class,a.id()));
        result.put("codes",db.queryForObject("select count(*) from auth_recovery where uid=?",Integer.class,a.id()));
        long at=now();
        result.put("sessions",db.queryForList("select left(digest,20) as device,agent,method,seen,digest=? as here from auth_session where uid=? and expires>? and seen>? order by seen desc limit 30",sessions.hash(r),a.id(),at,at-SessionTiming.idle(a.admin())));
        result.put("grants",db.queryForList("select c.id,c.client_name,g.authorities from oauth2_authorization_consent g join oauth2_registered_client c on g.registered_client_id=c.id where g.principal_name=?",""+a.id()));
        result.put("events",db.queryForList("select action,source,created from auth_event where uid=? order by id desc limit 12",a.id()));
        return result;
    }
    @PostMapping("/auth/security/{action}")
    Object security(@PathVariable String action,@RequestBody Map<String,String> b,HttpServletRequest r) throws Exception {
        var a=sessions.user(r);
        long id=a.id();
        p.limit("security:"+id,25,300);
        sessions.recent(r);
        p.audit(id,"attempt:"+action.substring(0,Math.min(26,action.length())),r);
        switch(action) {
            case "setup": return factors.begin(id);
            case "enable": {
                var codes=factors.enable(id,field(b,"ticket"),field(b,"code"));
                sessions.revoke(id);
                p.audit(id,"security:enable",r);
                return Map.of("codes",codes);
            }
            case "regenerate": {
                var codes=factors.regenerate(id);
                p.audit(id,"security:regenerate",r);
                return Map.of("codes",codes);
            }
            case "disable":
                require(!a.admin() && factors.verify(id,b.get("code")),403,"无法关闭验证器");
                db.update("delete from auth_factor where uid=?",id);
                db.update("delete from auth_recovery where uid=?",id);
                sessions.revoke(id); break;
            case "password": change(id,transport.decrypt(r.getServletPath(),b.get("password"))); break;
            case "bind":
                String email=mail.verify(b,"bind");
                if(a.email()!=null) db.update("delete from auth_challenge where subject=? and purpose like 'mail:%'",a.email());
                db.update("update user set email=?,verified_at=now() where id=?",email,id);
                sessions.revoke(id); break;
            case "unbind":
                require(a.password()!=null || a.email()!=null,400,"请先设置密码或绑定邮箱");
                db.update("delete from auth_identity where uid=? and provider=?",id,field(b,"provider"));
                sessions.revoke(id); break;
            case "device":
                db.update("delete from auth_session where uid=? and left(digest,20)=?",id,field(b,"device")); break;
            case "grant":
                db.update("delete from oauth2_authorization_consent where principal_name=? and registered_client_id=?",""+id,field(b,"client"));
                db.update("delete from oauth2_authorization where principal_name=? and registered_client_id=?",""+id,field(b,"client")); break;
            default: require(false,404,"未知操作");
        }
        p.audit(id,"security:"+action,r);
        return ok(true);
    }
    static Object ok(Object value) {return Map.of("code",200,"data",value);}
    @GetMapping("/admin/session")
    Object admin(HttpServletRequest r) {sessions.admin(r);return ok(true);}
    @GetMapping({"/auth/session/activity","/admin/session/activity"})
    SessionTiming timing(HttpServletRequest r) {
        return sessions.timing(r);
    }
    @PostMapping({"/auth/session/activity","/admin/session/activity"})
    SessionTiming activity(HttpServletRequest r,@RequestBody SessionTiming.Activity activity) {
        return sessions.timing(r,activity);
    }
    @PostMapping({"/auth/logout","/auth/logout-all","/admin/logout"})
    Object logout(HttpServletRequest r,HttpServletResponse response) {
        if(r.getServletPath().endsWith("-all")) sessions.revoke(sessions.user(r).id());
        sessions.logout(r,response);
        return ok(true);
    }
}
