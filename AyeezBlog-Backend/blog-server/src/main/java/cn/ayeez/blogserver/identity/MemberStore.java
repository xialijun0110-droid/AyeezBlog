package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;
import cn.ayeez.blogserver.service.StudioSettings;
import cn.ayeez.blogserver.service.MediaStore;

@Service
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class MemberStore {
    // 私有收藏元数据不进入偏好编辑表单，防止批量保存偏好时覆盖书架状态。
    static final String SAVED_COLUMNS = "savedColumns";
    final Sessions sessions;
    final AuthPolicy policy;
    final JdbcTemplate db;
    final ObjectMapper json;
    final StudioSettings settings;
    final MediaStore media;
    MemberStore(Sessions sessions, AuthPolicy policy, ObjectMapper json, StudioSettings settings, MediaStore media) {
        this.media=media;
        this.sessions=sessions; this.policy=policy; this.db=policy.db; this.json=json; this.settings=settings;
    }

    long uid(HttpServletRequest r) { return sessions.user(r).id(); }
    long recent(HttpServletRequest r) {
        long id=uid(r);
        sessions.recent(r);
        return id;
    }
    static String text(Map<String,String> input,String k,int max) {
        String value=Objects.toString(input.get(k),"").strip();
        require(value.length()<=max && !value.contains("\0"),400,"内容过长或格式不正确");
        return value;
    }
    static String required(Map<String,String> input,String k,int max) {
        String value=text(input,k,max);
        require(!value.isBlank(),400,"请填写完整的信息");
        return value;
    }
    @SuppressWarnings("unchecked")
    Map<String,String> decode(Object value) {
        return value==null ? new HashMap<>() : json.readValue(value.toString(),HashMap.class);
    }
    Map<String,String> config() {
        var rows=db.queryForList("select payload from blog_setting where setting_key='members'",String.class);
        return decode(rows.isEmpty()?null:rows.getFirst());
    }
    void enabled(String feature) {
        require(!"0".equals(config().get(feature)),403,"站长暂未开放该功能");
    }
    Map<String,String> preferences(long uid) {
        var rows=db.queryForList("select prefs from member_profile where uid=?",String.class,uid);
        return decode(rows.isEmpty()?null:rows.getFirst());
    }
    void notice(long uid,String body,String post) {
        db.update("insert into member_notice(uid,body,post_id,created) values(?,?,?,?)",uid,body,post,now());
        policy.inboxChanged(uid);
    }
    void activity(long uid,String kind,int amount) {
        db.update("""
            insert into member_daily(uid,day,kind,amount) values(?,date(utc_timestamp()+interval 8 hour),?,?)
            on duplicate key update amount=amount+?
            """,uid,kind,amount,amount);
    }
    void post(String id) {
        require(!db.queryForList("select id from blog_post where id=? and editing=0",String.class,id).isEmpty(),404,"文章不可用");
    }
    // 主页和关注只认公开标识，旧用户名不能用来探测账号或跳转到新地址。
    Long publicUid(String publicId) {
        if(!publicId.matches("[0-9a-f]{32}")) return null;
        var ids=db.queryForList("select id from user where public_id=? and status=1",Long.class,publicId);
        return ids.isEmpty()?null:ids.getFirst();
    }
    static void hideLogin(Map<String,Object> profile) {
        String username=(String)profile.remove("username");
        profile.put("nickname",publicNickname((String)profile.get("nickname"),username));
    }
    Map<String,Object> profile(long uid,boolean self) {
        var row=db.queryForMap("""
            select u.public_id as publicId,u.username,u.nickname,u.avatar,u.created_at as joined,p.details,p.prefs,
            (select version from member_media where uid=u.id and kind='cover') as coverId,
            (select 1 from auth_identity where provider='github' and uid=u.id) as hasGithub,
            exists(select 1 from auth_session where uid=u.id and seen>? and expires>?) as online
            from user u left join member_profile p on p.uid=u.id where u.id=? and u.status=1
            """,now()-300,now(),uid);
        var out=new HashMap<String,Object>(row);
        var prefs=decode(out.remove("prefs"));
        var details=decode(out.remove("details"));
        boolean hasGithub=out.remove("hasGithub")!=null;
        var cover=out.remove("coverId");
        if(cover!=null) out.put("cover","/api/auth/center/image/"+cover);
        if(self) {
            prefs.remove(SAVED_COLUMNS);
            out.put("prefs",prefs);
            out.put("hasGithub",hasGithub);
            out.put("features",features());
            out.put("id",uid);
        } else {
            require("1".equals(prefs.get("public")),404,"主页未公开");
            hideLogin(out);
            if(!"1".equals(prefs.get("online"))) out.remove("online");
            if(!"1".equals(prefs.get("social"))) details.keySet().removeAll(LINKS);
            if("1".equals(prefs.get("favorites")) && !"0".equals(config().get("library"))) {
                out.put("favorites",db.queryForList("""
                    select p.id,p.title from member_item i join blog_post p on p.id=i.post_id
                    where i.uid=? and i.saved is not null and p.editing=0 order by i.saved desc limit 100
                    """,uid));
            }
            out.put("followable","1".equals(prefs.get("follow")));
        }
        out.put("details",details);
        return out;
    }
    static final List<String> LINKS=List.of("website","github","gitee","juejin","bilibili");
    static final List<String> FEATURES=List.of("library","notes","comments","pages","tokens","assistant");
    Map<String,String> features() {
        var settings=config();
        settings.keySet().retainAll(FEATURES);
        return settings;
    }
}

@RestControllerAdvice(assignableTypes={MemberController.class,LibraryController.class,MemberAdmin.class,
        MemberAccess.class,Passkeys.class,ResumeController.class,ToolStateController.class})
class MemberErrors extends IdentityErrors {
    @ExceptionHandler(org.springframework.dao.EmptyResultDataAccessException.class)
    org.springframework.http.ResponseEntity<?> missing() {
        return org.springframework.http.ResponseEntity.status(404).body(Map.of("message","找不到记录或暂无访问权限"));
    }
}
