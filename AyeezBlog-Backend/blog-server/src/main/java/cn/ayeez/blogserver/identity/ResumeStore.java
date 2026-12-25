package cn.ayeez.blogserver.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static cn.ayeez.blogserver.identity.AuthPolicy.*;

@Service
@ConditionalOnProperty(name="xia.auth.enabled", havingValue="true")
class ResumeStore {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final ResumeTemplates templates;
    private static final String COLOR_PATTERN = "#[0-9a-fA-F]{6}";
    static final Set<String> TEMPLATES = Set.of("minimal", "blue", "jade", "xia", "mono", "campus",
            "sky", "ocean", "forest", "iris");
    static final String CLEAR_SHARE = "share_digest=null,share_hash=null,share_until=null,share_download=false,snapshot=null";

    ResumeStore(JdbcTemplate db, ObjectMapper json, ResumeTemplates templates) {
        this.db = db;
        this.json = json;
        this.templates = templates;
    }

    record Layout(String template, String font, String color, int size, double spacing, int margin,
                  boolean smart, boolean numbers, String photo) {
        void check() {
            require(template != null && TEMPLATES.contains(template),400,"请选择简历模板");
            require(font != null && Set.of("sans","serif","mono").contains(font)
                    && color != null && color.matches(COLOR_PATTERN),400,"字体或颜色无效");
            require(size>=12 && size<=19 && spacing>=1.3 && spacing<=2.2 && margin>=10 && margin<=25,400,"排版参数超出范围");
            require(photo==null || photo.isEmpty() || (photo.length()<=180000
                    && photo.matches("data:image/jpeg;base64,/9j/[a-zA-Z0-9+/]+=*")),400,"照片格式或大小不符合要求");
        }
    }
    record Document(String title, String body, Layout layout, int pages) {
        void check() {
            require(title!=null && !title.isBlank() && title.length()<=80,400,"请填写 1–80 字的简历名称");
            require(body!=null && body.length()<=60000 && !body.contains("\0"),400,"正文最多 60000 字");
            require(layout!=null && pages>=1 && pages<=300,400,"请检查简历页数和样式");
            layout.check();
        }
    }
    record Entry(String id, long version, long updated, Document document) {}
    record Summary(String id, long version, long updated, String title, String snippet,
                   String template, int pages, boolean trashed, long expires) {}

    Object list(long uid) {
        // 摘要不加载相片、完整正文、分享凭据或历史快照。
        var items = db.query("""
                select id,version,updated,title,left(body,1100),json_unquote(json_extract(layout,'$.template')),
                       page_count,trashed,share_until
                from member_resume where uid=? order by updated desc,id
                """, (rs,n) -> new Summary(rs.getString(1),rs.getLong(2),rs.getLong(3),rs.getString(4),
                rs.getString(5),rs.getString(6),rs.getInt(7),rs.getBoolean(8),rs.getLong(9)), uid);
        // 保留原收藏 ID 列表，旧收藏没有配色时沿用模板原色。
        var favorites = new ArrayList<String>();
        var favoriteColors = new HashMap<String,String>();
        for (var row : db.queryForList("select template,color from member_resume_favorite where uid=?",uid)) {
            String template = (String)row.get("template");
            favorites.add(template);
            if (row.get("color") instanceof String color) favoriteColors.put(template,color);
        }
        return Map.of("items",items,"favorites",favorites,"favoriteColors",favoriteColors);
    }

    Entry get(long uid,String id,boolean lock) {
        var rows = db.query("""
                select id,version,updated,title,body,layout,page_count from member_resume
                where uid=? and id=? and trashed=false
                """ + (lock ? " for update" : ""), (rs,n) -> new Entry(rs.getString(1),rs.getLong(2),rs.getLong(3),
                new Document(rs.getString(4),rs.getString(5),json.readValue(rs.getString(6),Layout.class),rs.getInt(7))),uid,id);
        require(!rows.isEmpty(),404,"简历不存在或已移入回收站");
        return rows.getFirst();
    }

    static void sameVersion(long actual,long expected) {
        require(actual==expected,409,"简历已在别处更新，请另存副本或刷新后再编辑");
    }

    @Transactional
    public Entry save(long uid,String id,long version,Document doc,boolean checkpoint) {
        require(doc!=null,400,"缺少简历内容");
        doc.check();
        long time=now();
        String layout=json.writeValueAsString(doc.layout);
        if(id==null || id.isBlank()) {
            require(version==0,400,"新建简历的版本不正确");
            db.queryForObject("select id from user where id=? and status=1 for update",Long.class,uid);
            require(db.queryForObject("select count(*) from member_resume where uid=?",Integer.class,uid)<50,
                    409,"最多保存 50 份简历，请先清理回收站");
            id=UUID.randomUUID().toString();
            db.update("""
                    insert into member_resume(id,uid,title,body,layout,page_count,version,updated)
                    values(?,?,?,?,?,?,1,?)
                    """,id,uid,doc.title,doc.body,layout,doc.pages,time);
        } else {
            var before=get(uid,id,true);
            sameVersion(before.version,version);
            // 连续输入合并成五分钟一个恢复点，恢复旧版本、采纳 AI 时额外留存一份。
            var versions=db.query("""
                    select version,saved from member_resume_revision where resume_id=? order by version desc limit 10
                    """,(rs,n)->new long[]{rs.getLong(1),rs.getLong(2)},id);
            if(checkpoint || versions.isEmpty() || time-versions.getFirst()[1]>=300) {
                db.update("insert into member_resume_revision(resume_id,version,saved,document) values(?,?,?,?)",
                        id,version,time,json.writeValueAsString(before.document));
                if(versions.size()>=10) db.update("delete from member_resume_revision where resume_id=? and version<=?",
                        id,versions.getLast()[0]);
            }
            db.update("""
                    update member_resume set title=?,body=?,layout=?,page_count=?,updated=?,version=version+1
                    where uid=? and id=?
                    """,doc.title,doc.body,layout,doc.pages,time,uid,id);
        }
        return new Entry(id,version+1,time,doc);
    }

    Object history(long uid,String id,Long version) {
        String query="""
                from member_resume_revision v join member_resume r on r.id=v.resume_id
                where r.uid=? and r.id=? and r.trashed=false
                """;
        if(version==null) return db.queryForList("select v.version,v.saved "+query+" order by v.version desc limit 10",uid,id);
        return json.readValue(db.queryForObject("select v.document "+query+" and v.version=?",String.class,uid,id,version),Document.class);
    }

    void move(long uid,String id,long version,String action) {
        int changed=switch(action) {
            case "trash" -> db.update("update member_resume set trashed=true,version=version+1,"+CLEAR_SHARE+
                    " where uid=? and id=? and version=? and trashed=false",uid,id,version);
            case "restore" -> db.update("update member_resume set trashed=false,version=version+1,updated=? "+
                    "where uid=? and id=? and version=? and trashed=true",now(),uid,id,version);
            case "delete" -> db.update("delete from member_resume where uid=? and id=? and version=? and trashed=true",uid,id,version);
            default -> 0;
        };
        require(changed==1,409,"简历状态已改变，请刷新列表");
    }

    void favorite(long uid,String template,boolean on,String color) {
        require(template!=null && !template.isBlank() && template.length()<=32,400,"模板不存在");
        if(!on) {
            db.update("delete from member_resume_favorite where uid=? and template=?",uid,template);
            return;
        }
        require(color==null || color.matches(COLOR_PATTERN),400,"收藏颜色无效");
        require(templates.published().stream().anyMatch(t -> t.id().equals(template)),400,"模板已下架");
        String selected = color==null ? null : color.toLowerCase(Locale.ROOT);
        // 旧客户端重复收藏时没有传颜色，保留已有选择。
        db.update("""
                insert into member_resume_favorite(uid,template,color) values(?,?,?)
                on duplicate key update color=coalesce(?,color)
                """,uid,template,selected,selected);
    }
}
