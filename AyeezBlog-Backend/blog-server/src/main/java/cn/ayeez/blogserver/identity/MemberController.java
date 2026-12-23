package cn.ayeez.blogserver.identity;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static cn.ayeez.blogserver.identity.MemberStore.*;
import java.io.*;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.http.*;
import org.springframework.web.multipart.MultipartFile;
import cn.ayeez.blogserver.service.StudioSettings;

@RestController
@RequestMapping("/auth/center")
@ConditionalOnProperty(name="xia.auth.enabled",havingValue="true")
class MemberController {
    private final MemberStore m;
    private final JdbcTemplate db;
    MemberController(MemberStore m) { this.m=m; this.db=m.db; }
    @GetMapping("/self")
    Object self(HttpServletRequest r) {return m.profile(m.uid(r),true);}

    @PostMapping("/profile")
    @Transactional
    public Object profile(@RequestBody Map<String,String> b,HttpServletRequest r) {
        var account=m.sessions.user(r);
        long uid=account.id();
        String nickname=text(b,"nickname",40);
        for(String word:m.config().getOrDefault("blocked","").split("[,，\\s]+"))
            require(word.isBlank() || !nickname.toLowerCase(Locale.ROOT).contains(word.toLowerCase(Locale.ROOT)),400,"昵称含有限制用词");
        var data=new HashMap<String,String>();
        for(String key:List.of("bio","job","location","skills"))
            data.put(key,text(b,key,key.equals("bio")?300:key.equals("skills")?180:40));
        for(String key:LINKS) {
            String value=text(b,key,240);
            if(!value.isEmpty()) {
                var url=java.net.URI.create(value);
                require("https".equalsIgnoreCase(url.getScheme()) && url.getHost()!=null && url.getUserInfo()==null,400,"请使用完整的 HTTPS 主页链接");
            }
            data.put(key,value);
        }
        db.update("update user set nickname=nullif(?,'') where id=?",nickname,uid);
        var json=m.json.writeValueAsString(data);
        db.update("insert into member_profile(uid,details) values(?,?) on duplicate key update details=?",uid,json,json);
        var profile=m.profile(uid,true);
        if(account.admin()) syncSite(account,profile,r);
        return profile;
    }

    @PostMapping("/prefs")
    @Transactional
    public Object prefs(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.uid(r);
        db.update("insert into member_profile(uid) values(?) on duplicate key update uid=uid",uid);
        var prefs=m.decode(db.queryForObject("select prefs from member_profile where uid=? for update",String.class,uid));
        for(String key:b.keySet()) {
            String v=required(b,key,16);
            boolean valid=switch(key) {
                case "public","social","favorites","online","follow","history","news","updates","interactions" -> Set.of("1","0").contains(v);
                case "theme" -> Set.of("system","light","dark").contains(v);
                case "trail" -> Set.of("DESIGN","SKILL","PRISM","OFF").contains(v);
                case "accent" -> v.matches("#[0-9a-fA-F]{6}") || v.equals("default");
                case "motion" -> Set.of("full","reduced","off").contains(v);
                case "font" -> Set.of("system","serif","mono").contains(v);
                case "size" -> v.matches("1[4-9]|2[0-4]");
                case "width" -> Set.of("640","760","920").contains(v);
                case "code" -> Set.of("github","dracula","onedark").contains(v);
                case "layout" -> Set.of("three","two","list").contains(v);
                default -> false;
            };
            require(valid,400,"偏好设置不正确");
            prefs.put(key,v);
        }
        db.update("update member_profile set prefs=? where uid=?",m.json.writeValueAsString(prefs),uid);
        m.policy.inboxChanged(uid);
        return prefs;
    }

    @PostMapping("/sync")
    @Transactional
    public Object sync(HttpServletRequest r) {
        var admin=m.sessions.admin(r);
        syncSite(admin,m.profile(admin.id(),true),r);
        return Map.of("ok",true);
    }

    private void syncSite(Sessions.Account admin,Map<String,Object> profile,HttpServletRequest r) {
        var details=m.decode(m.json.writeValueAsString(profile.get("details")));
        var old=m.settings.site();
        String owner=Objects.toString(profile.get("nickname"),admin.username());
        // 仅更新公开字段时要求近期登录，其他个人资料仍可正常保存。
        if(old.owner().equals(owner) && old.bio().equals(details.get("bio")) && old.skills().equals(details.get("skills"))) return;
        m.sessions.recent(r);
        m.settings.save("site",new StudioSettings.Site(old.name(),old.logo(),old.accent(),
                owner,details.get("bio"),
                old.github(),old.comments(),details.get("skills"),old.experience(),old.cases(),
                old.menu(),old.publicAi(),old.analytics(),old.independentNav()));
        m.policy.audit(admin.id(),"site:profile",r);
    }

    @GetMapping("/u/{name}")
    Object page(@PathVariable String name,HttpServletRequest r) {
        m.enabled("pages");
        var target=m.sessions.find("username",name);
        require(target!=null && target.active(),404,"主页未公开");
        var me=m.sessions.current(r);
        var data=m.profile(target.id(),false);
        data.put("mine",me!=null && me.id()==target.id());
        data.put("following",me!=null && db.queryForObject(
                "select count(*) from member_follow where uid=? and target=?",Integer.class,me.id(),target.id())>0);
        return data;
    }

    @PostMapping("/follow")
    Object follow(@RequestBody Map<String,String> b,HttpServletRequest r) {
        long uid=m.uid(r);
        var target=m.sessions.find("username",field(b,"name"));
        require(target!=null && target.id()!=uid,400,"无效的关注对象");
        if("1".equals(b.get("on"))) {
            m.enabled("pages");
            require(Boolean.TRUE.equals(m.profile(target.id(),false).get("followable")),403,"对方暂不接受关注");
            db.update("insert ignore into member_follow values(?,?)",uid,target.id());
        } else db.update("delete from member_follow where uid=? and target=?",uid,target.id());
        return Map.of("ok",true);
    }

    @GetMapping("/image/{version}")
    ResponseEntity<byte[]> image(@PathVariable String version,HttpServletRequest r) {
        // 头像会随公开评论展示。封面每次读取都检查公开状态，关闭主页后旧链接同时失效。
        var viewer=m.sessions.current(r);
        byte[] bytes=db.queryForObject("""
            select m.image from member_media m join user u on u.id=m.uid and u.status=1
            left join member_profile p on p.uid=m.uid
            where m.version=? and (m.kind='avatar' or m.uid=? or
                (? and json_unquote(json_extract(p.prefs,'$.public'))='1'))
            """,byte[].class,version,viewer==null?-1:viewer.id(),!"0".equals(m.config().get("pages")));
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).body(bytes);
    }

    @PostMapping("/media/{kind}")
    @Transactional
    public Object upload(@PathVariable String kind,@RequestParam(required=false) MultipartFile file,
                         @RequestParam(defaultValue="upload") String action,HttpServletRequest r) throws IOException {
        long uid=m.uid(r);
        m.policy.limit("photo:"+uid,18,600);
        require(Set.of("avatar","cover").contains(kind),400,"图片类型错误");
        String url=null;
        if("upload".equals(action)) {
            require(file!=null && file.getSize()<=1500000,400,"请上传不超过 1.5 MB 的图片");
            byte[] data=cleanImage(file.getInputStream(),kind.equals("avatar"));
            String version=UUID.randomUUID().toString();
            if (m.media.enabled()) {
                m.media.removeMember(uid,kind);
                m.media.add(version,kind.equals("avatar") ? "avatars" : "backgrounds",
                        kind,"image/jpeg",data,null);
            }
            db.update("replace into member_media(uid,kind,version,image) values(?,?,?,?)",uid,kind,version,data);
            url="/api/auth/center/image/"+version;
        } else {
            if("github".equals(action) && kind.equals("avatar")) {
                String id=db.queryForObject("select subject from auth_identity where provider='github' and uid=?",String.class,uid);
                require(id!=null && id.matches("[0-9]+"),400,"请先绑定 GitHub");
                url="https://avatars.githubusercontent.com/u/"+id+"?s=384";
            } else require("delete".equals(action),400,"未知图片操作");
            m.media.removeMember(uid,kind);
            db.update("delete from member_media where uid=? and kind=?",uid,kind);
        }
        if(kind.equals("avatar")) db.update("update user set avatar=? where id=?",url,uid);
        return m.profile(uid,true);
    }

    // 浏览器负责选区，服务端限像素并重新编码，去掉 EXIF 和原始文件名。
    static byte[] cleanImage(InputStream input,boolean avatar) {
        try(input; var in=new MemoryCacheImageInputStream(input);var out=new ByteArrayOutputStream()){
            var reader=ImageIO.getImageReadersByFormatName("JPEG").next();
            try {
                reader.setInput(in,true,true);
                int w=reader.getWidth(0),h=reader.getHeight(0);
                require(w>=96 && h>=96 && (avatar?w==h && w<=512:w==3*h && w<=1440),400,"请先裁剪图片");
                ImageIO.write(reader.read(0),"jpeg",out);
                return out.toByteArray();
            } finally {reader.dispose();}
        } catch(IOException e) {throw new IllegalArgumentException("图片无效");}
    }

}
