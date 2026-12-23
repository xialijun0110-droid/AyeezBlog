package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import jakarta.servlet.http.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@Service
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class Sessions {
    record Account(long id,String username,String email,int role,boolean active,String password) {
        boolean admin(){return role==1;}
    }
    private final JdbcTemplate db;
    private final AuthPolicy policy;
    private final Factors mfa;
    Sessions(AuthPolicy policy,Factors mfa) {
        db=policy.db;
        this.policy=policy;
        this.mfa=mfa;
    }
    Account find(String key,Object value) {
        if (!Set.of("id","email","username").contains(key)) throw new IllegalArgumentException();
        var list=db.query("select id,username,email,role,status,password from user where "+key+"=?",
                (r,n)->new Account(r.getLong(1),r.getString(2),r.getString(3),r.getInt(4),r.getInt(5)==1,r.getString(6)),value);
        return list.isEmpty()?null:list.getFirst();
    }
    String cookie(String name,HttpServletRequest req) {
        if(req.getCookies()!=null) for(Cookie c:req.getCookies())
            if(c.getName().equals((policy.local?"":"__Host-")+name)) return c.getValue();
        return "";
    }
    void set(HttpServletResponse res,String name,String value,long ttl) {
        res.addHeader("Set-Cookie",ResponseCookie.from((policy.local?"":"__Host-")+name,value)
                .secure(!policy.local).httpOnly(true).sameSite("Lax").path("/").maxAge(ttl).build().toString());
    }
    String hash(HttpServletRequest req) { return policy.digest(cookie("xia",req)); }
    Account current(HttpServletRequest req) {
        String raw=cookie("xia",req);
        if(raw.isEmpty()) return null;
        var hash=policy.digest(raw);
        Long uid=sessionOwner(hash);
        if(uid==null) return null;
        db.update("update auth_session set seen=? where digest=? and seen<?",now(),hash,now()-30);
        var account=find("id",uid);
        return account!=null && account.active?account:null;
    }
    // 长连接校验不能刷新 seen，否则后台标签页会延长管理员的空闲会话。
    private static final String ACTIVE_SESSION = """
            from auth_session s join user u on s.uid=u.id where u.status=1
            and s.expires>? and (u.role<>1 or s.seen>?) and s.digest""";
    Long sessionOwner(String hash) {
        var ids=db.queryForList("select s.uid "+ACTIVE_SESSION+"=?",Long.class,now(),now()-900,hash);
        return ids.isEmpty()?null:ids.getFirst();
    }
    // 多个标签页共享同一个会话，心跳与群发时合并校验。
    Map<String,Long> activeOwners(Set<String> hashes) {
        if(hashes.isEmpty()) return Map.of();
        var params=new ArrayList<Object>();
        params.add(now());
        params.add(now()-900);
        params.addAll(hashes);
        String placeholders=String.join(",",Collections.nCopies(hashes.size(),"?"));
        return db.query("select s.digest,s.uid "+ACTIVE_SESSION+" in ("+placeholders+")",rows -> {
            var owners=new HashMap<String,Long>();
            while(rows.next()) owners.put(rows.getString(1),rows.getLong(2));
            return owners;
        },params.toArray());
    }
    Account user(HttpServletRequest req) {
        Account a=current(req);
        require(a!=null,401,"请先登录");
        return a;
    }
    Account admin(HttpServletRequest req) {
        var a=user(req);
        require(a.admin(),403,"仅管理员可用");
        return a;
    }
    void recent(HttpServletRequest req) {
        require(db.queryForObject("select count(*) from auth_session where digest=? and created>?",Integer.class,
                hash(req),now()-300)==1,403,"请重新登录后在五分钟内完成此操作");
    }
    Map<String,Object> start(Account a,String method,HttpServletRequest req,HttpServletResponse res) {
        require(a!=null && a.active(),403,"账号不可用");
        if(mfa.enabled(a.id)) {
            String t=policy.ticket("mfa",""+a.id,method,300);
            set(res,"xia-step",t,300);
            return Map.of("next","mfa");
        }
        if (a.admin()) {
            require("password".equals(method), 403, "首次绑定请使用账号密码登录");
            // 完成手机验证前仅下发五分钟的绑定票据，不能访问后台或授权应用。
            return Map.of("next", "enroll", "setup", mfa.beginFirst(a.id));
        }
        return issue(a,method,req,res);
    }
    Map<String,Object> issue(Account a,String method,HttpServletRequest req,HttpServletResponse res) {
        require(a!=null && a.active(),403,"账号不可用");
        // 仅比较服务实际看到的来源，不信任客户端自行提供的转发头。
        var history=db.queryForList("""
            select source,device from auth_event where uid=? and action like 'login:%'
            and action<>'login:failed' order by id desc limit 40
            """,a.id());
        if(!history.isEmpty()) {
            if(history.stream().noneMatch(row->policy.agent(req).equals(row.get("device")))) policy.audit(a.id(),"device:new",req);
            if(history.stream().noneMatch(row->req.getRemoteAddr().equals(row.get("source")))) policy.audit(a.id(),"source:new",req);
        }
        String raw=random();
        long ttl=a.admin()?3600:604800;
        logout(req,res);
        db.update("insert into auth_session values(?,?,?,?,?,?,?)",policy.digest(raw),a.id,method,policy.agent(req),now(),now(),now()+ttl);
        db.update("update user set last_login_at=now() where id=?",a.id);
        policy.audit(a.id,"login:"+method,req);
        set(res,"xia",raw,ttl);
        set(res,"xia-step","",0);
        return Map.of("id",a.id,"username",a.username,"admin",a.admin(),"next","ok");
    }
    void logout(HttpServletRequest req,HttpServletResponse res) {
        db.update("delete from auth_session where digest=?",hash(req));
        set(res,"xia","",0);
        set(res,"xia-step","",0);
        if(req.getSession(false)!=null) req.getSession(false).invalidate();
    }
    @Transactional
    public void revoke(long uid) {
        db.update("delete from auth_session where uid=?",uid);
        db.update("delete from member_token where uid=?",uid);
        db.update("delete from member_ceremony where uid=?",uid);
        db.update("delete from auth_challenge where subject=? and purpose in ('mfa','setup','first-setup','oauth')",""+uid);
        db.update("delete from auth_challenge where subject=(select email from user where id=?) and purpose like 'mail:%'",uid);
        db.update("delete from oauth2_authorization where principal_name=?",""+uid);
        db.update("delete from oauth2_authorization_consent where principal_name=?",""+uid);
    }
    Set<String> permissions(Account a) {
        return new HashSet<>(db.queryForList("select permission from auth_permission where role_id=?",String.class,a.role));
    }
}
