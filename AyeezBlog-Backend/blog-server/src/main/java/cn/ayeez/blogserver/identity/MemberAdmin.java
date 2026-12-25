package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static cn.ayeez.blogserver.identity.MemberStore.*;

@RestController
@RequestMapping("/auth/center")
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class MemberAdmin {
    private final MemberStore m;
    private final JdbcTemplate db;
    MemberAdmin(MemberStore m) { this.m=m; this.db=m.db; }
    @GetMapping("/manage")
    Object dashboard(HttpServletRequest r) {
        m.sessions.admin(r);
        return Map.of("config",m.config(),"stats",db.queryForMap("""
            select count(*) as total,coalesce(sum(created_at>=now()-interval 7 day),0) as joined,
            coalesce(sum(last_login_at>=now()-interval 7 day),0) as active,
            coalesce(sum(created_at>=now()-interval 14 day and created_at<now()-interval 7 day),0) as cohort,
            coalesce(sum(created_at>=now()-interval 14 day and created_at<now()-interval 7 day
            and last_login_at>=now()-interval 7 day),0) as retained from user
            """),"closures",db.queryForList("""
            select p.uid,u.username,p.closed_at as requested from member_profile p join user u on p.uid=u.id
            where p.closed_at is not null order by closed_at
            """),"notices",db.queryForList("select id,body,created from member_notice where uid=0 order by id desc limit 30"),
            "comments",db.queryForList("""
            select c.id,c.body,c.created,p.title,u.username from member_comment c join user u on c.uid=u.id
            join blog_post p on c.post_id=p.id order by c.id desc limit 100
            """));
    }

    @PostMapping("/manage")
    @Transactional
    public Object action(@RequestBody Map<String,String> b,HttpServletRequest r) {
        var actor=m.sessions.admin(r);
        m.sessions.recent(r);
        String action=field(b,"action");
        switch(action) {
            case "config" -> {
                var config=m.config();
                for(String feature:FEATURES) if(b.containsKey(feature)) config.put(feature,"0".equals(b.get(feature))?"0":"1");
                config.put("blocked",text(b,"blocked",500));
                m.settings.save("members",config);
            }
            case "notice" -> m.notice(0,required(b,"body",450),null);
            case "withdraw" -> {
                if(db.update("delete from member_notice where uid=0 and id=?",Long.parseLong(field(b,"id")))>0)
                    m.policy.inboxChanged(0);
            }
            case "moderate" -> db.update("delete from member_comment where id=?",Long.parseLong(field(b,"id")));
            default -> {
                long uid=Long.parseLong(field(b,"id"));
                var target=m.sessions.find("id",uid);
                require(target!=null && !target.admin() && uid!=actor.id(),403,"仅可管理其他非管理员账号");
                require(db.queryForList("select id from user where id=? and role<>1 for update",Long.class,uid).size()==1,403,"权限已改变");
                switch(action) {
                    case "avatar","cover" -> {
                        m.media.removeMember(uid,action);
                        db.update("delete from member_media where uid=? and kind=?",uid,action);
                        if(action.equals("avatar")) db.update("update user set avatar=null where id=?",uid);
                    }
                    case "nickname" -> db.update("update user set nickname=null where id=?",uid);
                    case "reject" -> {
                        db.update("update member_profile set closed_at=null where uid=?",uid);
                        m.notice(uid,"注销请求已退回，请联系站长核对身份。",null);
                    }
                    case "reset","close" -> {
                        require(target.username().equals(field(b,"confirm")) && "1".equals(b.get("checked")),400,"请先核实用户身份并输入用户名");
                        boolean close=action.equals("close");
                        if(close) {
                            require(db.update("update member_profile set closed_at=null,details=null,prefs=null where uid=? and closed_at is not null",uid)==1,
                                    409,"该申请已撤回");
                            db.update("update user set status=0,username=?,nickname=null,avatar=null,password=null,email=null,verified_at=null where id=?",
                                    "closed_"+random().substring(0,24),uid);
                            db.update("delete from auth_identity where uid=?",uid);
                            db.update("delete from member_item where uid=?",uid);
                            db.update("delete from member_visit where uid=?",uid);
                            m.media.removeMember(uid,null);
                            db.update("delete from member_media where uid=?",uid);
                            db.update("delete from member_note where uid=?",uid);
                            // 未安装简历或作品工具的旧库仍可注销。版本记录随简历级联删除。
                            for (String table:List.of("member_resume","member_resume_favorite","member_tool_state")) {
                                if (db.queryForObject("select count(*) from information_schema.tables where table_schema=database() and table_name=?",
                                        Integer.class,table)>0) db.update("delete from "+table+" where uid=?",uid);
                            }
                            db.update("delete from member_daily where uid=?",uid);
                            db.update("delete from member_comment where uid=?",uid);
                            db.update("delete from member_follow where uid=? or target=?",uid,uid);
                            db.update("delete from member_notice where uid=?",uid);
                            db.update("delete from member_read where uid=?",uid);
                        }
                        db.update("delete from auth_factor where uid=?",uid);
                        db.update("delete from auth_recovery where uid=?",uid);
                        db.update("delete from member_passkey where uid=?",uid);
                        db.update("delete from member_ceremony where uid=?",uid);
                        m.sessions.revoke(uid);
                        m.policy.audit(uid,"account:"+action,r);
                    }
                    default -> require(false,400,"操作无效");
                }
            }
        }
        m.policy.audit(actor.id(),"members:"+action+":"+text(b,"id",20),r);
        return Map.of("ok",true);
    }
}
