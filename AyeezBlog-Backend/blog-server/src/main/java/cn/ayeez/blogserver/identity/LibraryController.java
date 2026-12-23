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
class LibraryController {
    private final MemberStore m;
    private final JdbcTemplate db;
    LibraryController(MemberStore m) { this.m=m; this.db=m.db; }
    @GetMapping("/library")
    Object library(HttpServletRequest r) {
        long uid=m.uid(r);
        return Map.of("items",db.queryForList("""
            select p.id,p.title,i.folder,i.saved,i.later,i.liked,i.visited,i.progress
            from member_item i join blog_post p on i.post_id=p.id where i.uid=? and p.editing=0
            order by coalesce(i.visited,i.saved,i.later,i.liked) desc
            """,uid),
            "notes",notes(uid),
            "comments",db.queryForList("""
                select c.id,c.post_id as postId,p.title,c.body,c.created from member_comment c join blog_post p on p.id=c.post_id
                where c.uid=? and p.editing=0 order by c.id desc
                """,uid),
            "following",db.queryForList("""
                select u.username,u.nickname from member_follow f join user u on f.target=u.id
                where f.uid=? and u.status=1
                """,uid));
    }

    private List<Map<String,Object>> notes(long uid) {
        return db.queryForList("""
            select n.id,n.post_id as postId,p.title,n.body,n.excerpt,n.updated from member_note n join blog_post p
            on n.post_id=p.id where uid=? and editing=0 order by n.updated desc
            """,uid);
    }
    @GetMapping("/post")
    Object post(@RequestParam String id,HttpServletRequest r) {
        m.post(id);
        var user=m.sessions.current(r);
        long uid=user==null?-1:user.id();
        var items=db.queryForList("select saved,folder,liked,later,visited,progress from member_item where uid=? and post_id=?",uid,id);
        var rows=db.queryForList("select count(*) as likes from member_item where post_id=? and liked is not null",id);
        var features=m.features();
        return Map.of("item",items.isEmpty()?Map.of():items.getFirst(),"features",features,"likes",rows.getFirst().get("likes"),
            "signedIn",user!=null,"history",user!=null && "1".equals(m.preferences(uid).get("history")),
            "notes",db.queryForList("select id,excerpt,body from member_note where uid=? and post_id=? order by updated desc",uid,id),
            "comments","0".equals(features.get("comments"))?List.of():db.queryForList("""
                select c.id,c.body,c.created,c.parent,u.avatar,u.username,coalesce(u.nickname,u.username) as displayName,
                coalesce(v.nickname,v.username) as replyTo, c.uid=? as mine,
                (? and json_unquote(json_extract(p.prefs,'$.public'))='1') as publicPage from member_comment c
                join user u on c.uid=u.id and u.status=1 left join member_comment a on c.parent=a.id
                left join user v on a.uid=v.id left join member_profile p on p.uid=c.uid
                where c.post_id=? order by c.id desc limit 100
                """,uid,!"0".equals(features.get("pages")),id));
    }
    @PostMapping("/item")
    @Transactional
    public Object change(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.uid(r);
        String action=field(b,"action"),id=field(b,"post");
        m.post(id);
        if("progress".equals(action)) {
            if(!"1".equals(m.preferences(uid).get("history"))) return Map.of("stored",false);
            int progress=Integer.parseInt(field(b,"progress"));
            int seconds=Integer.parseInt(field(b,"seconds"));
            require(progress>=0 && progress<=100 && seconds>=0 && seconds<=60,400,"阅读数据无效");
            db.update("""
                insert into member_item(uid,post_id,visited,progress) values(?,?,?,?)
                on duplicate key update visited=?,progress=?
                """,uid,id,now(),progress,now(),progress);
            db.update("insert ignore into member_visit(uid,day,post_id) values(?,date(utc_timestamp()+interval 8 hour),?)",uid,id);
            if(seconds>0) m.activity(uid,"read",seconds);
        } else {
            require(Set.of("liked","later","saved").contains(action),400,"未知操作");
            Long value="1".equals(b.get("on"))?now():null;
            if(value!=null) m.enabled("library");
            db.update("insert into member_item(uid,post_id) values(?,?) on duplicate key update uid=uid",uid,id);
            if("saved".equals(action)) {
                db.update("update member_item set saved=?,folder=? where uid=? and post_id=?",value,
                        value==null?null:text(b,"folder",40),uid,id);
                m.policy.inboxChanged(uid);
            } else {
                int changed=db.update("update member_item set "+action+"=? where uid=? and post_id=? and "+action+
                        (value==null?" is not null":" is null"),value,uid,id);
                if(changed>0 && "liked".equals(action) && value!=null) {
                    m.policy.limit("likes:"+uid,40,600);
                    int recipients=db.update("""
                        insert into member_notice(uid,body,post_id,created)
                        select id,'有人赞了你的文章',?,? from user where role=1 and status=1 and id<>?
                        """,id,now(),uid);
                    if(recipients>0) db.queryForList("select id from user where role=1 and status=1 and id<>?",Long.class,uid)
                            .forEach(m.policy::inboxChanged);
                }
            }
        }
        return Map.of("ok",true);
    }
    @PostMapping("/clear")
    @Transactional
    public Object clear(HttpServletRequest r) {
        long uid=m.uid(r);
        db.update("update member_item set visited=null,progress=0 where uid=?",uid);
        db.update("delete from member_item where uid=? and liked is null and later is null and saved is null",uid);
        db.update("delete from member_visit where uid=?",uid);
        db.update("delete from member_daily where uid=? and kind='read'",uid);
        return Map.of("ok",true);
    }
    @PostMapping("/note")
    @Transactional
    public Object note(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.uid(r);
        if("delete".equals(b.get("action"))) {
            db.update("delete from member_note where uid=? and id=?",uid,Long.parseLong(field(b,"id")));
        } else {
            m.enabled("notes");
            m.policy.limit("note:"+uid,80,600);
            String post=field(b,"post"),body=text(b,"body",4000),excerpt=text(b,"excerpt",1000);
            m.post(post);
            require(!body.isEmpty() || !excerpt.isEmpty(),400,"请填写笔记或选择一段文字");
            if(!text(b,"id",24).isEmpty()) {
                require(db.update("update member_note set body=?,updated=? where uid=? and id=? and post_id=?",
                        body,now(),uid,Long.parseLong(b.get("id")),post)==1,404,"找不到笔记");
            } else {
                db.update("insert into member_note(uid,post_id,excerpt,body,updated) values(?,?,?,?,?)",uid,post,excerpt,body,now());
                m.activity(uid,"note",1);
            }
        }
        return Map.of("ok",true);
    }

    @PostMapping("/comment")
    @Transactional
    public Object comment(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.uid(r);
        if("delete".equals(b.get("action"))) {
            db.update("delete from member_comment where uid=? and id=?",uid,Long.parseLong(field(b,"id")));
        } else {
            m.enabled("comments");
            m.policy.limit("comment:"+uid,20,600);
            String id=field(b,"post"),body=required(b,"body",1000);
            m.post(id);
            Long parent=null;
            if(!text(b,"parent",24).isEmpty()) {
                parent=Long.valueOf(b.get("parent"));
                long target=db.queryForObject("select uid from member_comment where id=? and post_id=?",Long.class,parent,id);
                if(uid!=target) m.notice(target,"你的评论收到了一条回复",id);
            }
            db.update("insert into member_comment(uid,post_id,parent,body,created) values(?,?,?,?,?)",uid,id,parent,body,now());
            m.activity(uid,"comment",1);
        }
        return Map.of("ok",true);
    }
    @GetMapping("/report")
    Object report(@RequestParam int year,HttpServletRequest r) {
        long uid=m.uid(r);
        require(year>=2000 && year<=2100,400,"请选择年份");
        return Map.of("days",db.queryForList("""
            select date_format(day,'%Y-%m-%d') as dateKey,kind,amount from member_daily where uid=? and day>=? and day<? order by day
            """,uid,year+"-01-01",(year+1)+"-01-01"),
            "topics",db.queryForList("""
                select coalesce(c.name,'未分类') as topic,count(distinct i.post_id) as total from member_visit i
                join blog_post p on p.id=i.post_id left join blog_category c on p.category_id=c.id
                where i.uid=? and i.day>=? and i.day<? and p.editing=0
                group by c.name order by total desc limit 10
                """,uid,year+"-01-01",(year+1)+"-01-01"));
    }

}
