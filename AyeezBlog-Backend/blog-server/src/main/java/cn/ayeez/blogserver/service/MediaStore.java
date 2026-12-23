package cn.ayeez.blogserver.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class MediaStore {
    static final String PREFIX = "/api/media/images/";
    static final Set<String> PUBLIC = Set.of("covers", "articles", "albums", "talks", "site", "anime", "links");
    private static final Set<String> RESTRICTED = Set.of("avatars", "backgrounds", "wechat", "alipay");
    private static final String MODE = "media_cloud";
    private final JdbcTemplate db;
    private final StudioSettings settings;
    private final KodoObjects kodo;
    private final boolean enabled;

    public MediaStore(JdbcTemplate db, StudioSettings settings, KodoObjects kodo,
                      @Value("${blog.media.enabled:false}") boolean enabled) {
        this.db = db;
        this.settings = settings;
        this.kodo = kodo;
        this.enabled = enabled;
    }

    public boolean enabled() { return enabled; }
    public boolean cloud() { return enabled && settings.read(MODE, Boolean.class, false); }
    public static boolean managed(String url) {
        return url != null && url.matches(PREFIX + "[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}");
    }

    public void changeMode(boolean cloud) {
        if (cloud && !kodo.configured()) throw new IllegalStateException("请先配置博客专用密钥");
        if (cloud && !Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from blog_media where bucket=? and object_key is not null)",
                Boolean.class, kodo.bucket))) throw new IllegalStateException("请先同步一张图片验证读写权限");
        settings.save(MODE, cloud);
    }

    private String upload(String folder, String mime, byte[] data) {
        var key = "blog/" + folder + "/" + UUID.randomUUID() + "." + mime.substring(6);
        kodo.upload(key, mime, data);
        return key;
    }

    public String add(String id, String folder, String label, String mime, byte[] data, byte[] thumbnail) {
        if (!enabled || (!PUBLIC.contains(folder) && !RESTRICTED.contains(folder))
                || !Set.of("image/jpeg","image/png").contains(mime) || data.length == 0
                || data.length > QiniuImagePublisher.MAX_BYTES) throw new IllegalArgumentException("图片参数错误");
        String key = cloud() ? upload(folder, mime, data) : null;
        // 旧图片和受限资料保留本地副本。新上传的普通云端图片仅存索引。
        byte[] local = key == null || RESTRICTED.contains(folder) ? data : null;
        db.update("""
            insert into blog_media(id,folder,label,mime,size_bytes,sha256,local_data,thumbnail,bucket,object_key)
            values(?,?,?,?,?,?,?,?,?,?)
            """, id, folder, label, mime, data.length, KodoObjects.hash(data), local, thumbnail,
                key == null ? null : kodo.bucket, key);
        return PREFIX + id;
    }

    public void removeMember(long uid, String kind) {
        if (enabled) db.update("""
            delete b from blog_media b join member_media m on cast(b.id as binary)=cast(m.version as binary)
            where m.uid=? and (? is null or m.kind=?) and b.folder in ('avatars','backgrounds')
            """, uid, kind, kind);
    }

    public void payment(String channel, String mime, byte[] bytes) {
        if (!enabled || !Set.of("wechat","alipay").contains(channel)) return;
        db.update("delete from blog_media where folder=?", channel);
        add(UUID.randomUUID().toString(), channel, channel, mime, bytes, null);
    }

    public record Picture(String mime, byte[] data) {}
    private record Item(String folder, String mime, String sha, byte[] data, String bucket, String key) {}

    private Item item(String id, boolean card) {
        return db.query("""
            select folder, if(? and thumbnail is not null,'image/webp',mime),
                   sha256, if(?,coalesce(thumbnail,local_data),local_data), bucket, object_key
              from blog_media where id=?
            """, (rs,n) -> new Item(rs.getString(1),rs.getString(2),rs.getString(3),
                rs.getBytes(4),rs.getString(5),rs.getString(6)),card,card,id)
                .stream().findFirst().orElseThrow(() -> new IllegalArgumentException("未找到图片"));
    }

    private byte[] remote(Item value) {
        if (!kodo.bucket.equals(value.bucket)) throw new IllegalStateException("空间配置不匹配");
        return kodo.download(value.key, value.sha);
    }

    public Picture image(String id, boolean card) {
        var item = item(id, card);
        if (!PUBLIC.contains(item.folder)) throw new IllegalArgumentException("未找到图片");
        // 迁移的原图已完成云端回读校验，优先使用本地镜像，避免反复消耗下载额度。
        return new Picture(item.mime, item.data == null ? remote(item) : item.data);
    }

    public synchronized void sync(String id) {
        var item = item(id, false);
        if (item.key != null) {
            remote(item);
            return;
        }
        if (item.data == null || !KodoObjects.hash(item.data).equals(item.sha)) {
            throw new IllegalStateException("本地原图校验失败");
        }
        String key = upload(item.folder, item.mime, item.data);
        if (db.update("update blog_media set bucket=?,object_key=? where id=? and sha256=? and object_key is null",
                kodo.bucket,key,id,item.sha) != 1) throw new IllegalStateException("文件已变更，请刷新");
    }

    public void replace(String id, String expected, QiniuImagePublisher.ImageData image) {
        var item = item(id, false);
        if (!PUBLIC.contains(item.folder) || !item.sha.equals(expected)) {
            throw new IllegalArgumentException("图片受限或已经更新，请刷新");
        }
        byte[] data = image.bytes();
        String mime = "image/" + image.type();
        String key = cloud() ? upload(item.folder, mime, data) : null;
        if (db.update("""
                update blog_media set mime=?,size_bytes=?,sha256=?,local_data=?,thumbnail=null,bucket=?,object_key=?
                where id=? and sha256=? and object_key <=> ?
                """,mime,data.length,KodoObjects.hash(data),key == null ? data : null,
                key == null ? null : kodo.bucket,key,id,expected,item.key) != 1) {
            throw new IllegalStateException("图片已更新，请刷新");
        }
    }

    public record Entry(String id,String folder,String label,String mime,long size,String sha,
                        boolean uploaded,String url,String updated) {}
    public record Page(List<Entry> items,long total,long count,long bytes,long synced,boolean configured,
                       boolean cloud,String bucket) {}

    public Page list(int page, String folder, String text) {
        String where = " from blog_media where (?='' or folder=?) and (locate(?,label)>0 or locate(?,id)>0)";
        String q = text.strip();
        long total = db.queryForObject("select count(*)" + where, Long.class,folder,folder,q,q);
        var rows = db.query("select id,folder,label,mime,size_bytes,sha256,object_key is not null,updated_at"
                        + where + " order by created_at desc,id limit 12 offset ?",
                (rs,n) -> new Entry(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),
                        rs.getLong(5),rs.getString(6),rs.getBoolean(7),
                        PUBLIC.contains(rs.getString(2)) ? PREFIX + rs.getString(1) : null,rs.getString(8)),
                folder,folder,q,q,12L * Math.max(0, (long) page - 1));
        var stats = db.queryForObject("select count(*),coalesce(sum(size_bytes),0),count(object_key) from blog_media",
                (rs,n) -> new long[]{rs.getLong(1),rs.getLong(2),rs.getLong(3)});
        return new Page(rows,total,stats[0],stats[1],stats[2],kodo.configured(),cloud(),kodo.bucket);
    }
}
