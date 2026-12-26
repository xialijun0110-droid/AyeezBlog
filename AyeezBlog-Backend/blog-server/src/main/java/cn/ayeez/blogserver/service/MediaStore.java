package cn.ayeez.blogserver.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

@Slf4j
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

    private void backup(String id, String folder, String mime, byte[] data, String sha) {
        var key = "blog/" + folder + "/" + UUID.randomUUID() + "." + mime.substring(6);
        kodo.upload(key, mime, data);
        // 备份完成前可能已有新版本，禁止把旧对象绑定到新图片。
        if (db.update("update blog_media set bucket=?,object_key=? where id=? and sha256=? and object_key is null",
                kodo.bucket,key,id,sha) != 1) throw new IllegalStateException("文件已变更，请刷新");
    }

    private void autoBackup(String id, String folder, String mime, byte[] data, String sha) {
        if (!cloud()) return;
        try {
            backup(id, folder, mime, data, sha);
        } catch (IllegalStateException e) {
            // 本地原图已保存，未关联云端对象的记录可在文件管理中心重试。
            log.warn("图片 {} 已保存在本地，七牛备份未完成：{}", id, e.getMessage());
        }
    }

    public String add(String id, String folder, String label, String mime, byte[] data, byte[] thumbnail) {
        if (!enabled || (!PUBLIC.contains(folder) && !RESTRICTED.contains(folder))
                || !Set.of("image/jpeg","image/png").contains(mime) || data.length == 0
                || data.length > QiniuImagePublisher.MAX_BYTES) throw new IllegalArgumentException("图片参数错误");
        String sha = KodoObjects.hash(data);
        db.update("""
            insert into blog_media(id,folder,label,mime,size_bytes,sha256,local_data,thumbnail)
            values(?,?,?,?,?,?,?,?)
            """, id, folder, label, mime, data.length, sha, data, thumbnail);
        autoBackup(id, folder, mime, data, sha);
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

    public record Picture(String mime, byte[] data, String sha) {
        public String etag() {
            return "image/webp".equals(mime) ? KodoObjects.hash(data) : sha;
        }
    }
    private record Item(String folder, String mime, String sha, byte[] data, String bucket, String key,
                        boolean thumbnail) {}

    private Item item(String id, boolean card) {
        return db.query("""
            select folder, mime, sha256, if(?,coalesce(thumbnail,local_data),local_data),
                   bucket, object_key, (? and thumbnail is not null)
              from blog_media where id=?
            """, (rs,n) -> new Item(rs.getString(1),rs.getString(2),rs.getString(3),
                rs.getBytes(4),rs.getString(5),rs.getString(6),rs.getBoolean(7)),card,card,id)
                .stream().findFirst().orElseThrow(() -> new IllegalArgumentException("未找到图片"));
    }

    private void verifyOrRestore(String id, Item value) {
        if (value.key == null) throw new IllegalStateException("本地原图和七牛备份均不存在");
        if (!kodo.bucket.equals(value.bucket)) throw new IllegalStateException("空间配置不匹配");
        byte[] data = kodo.download(value.key, value.sha);
        if (value.data != null) return;
        byte[] thumbnail = PUBLIC.contains(value.folder) ? MediaThumbnails.fromOriginal(data) : null;
        if (db.update("""
                update blog_media set local_data=?,thumbnail=coalesce(thumbnail,?),updated_at=updated_at
                where id=? and sha256=? and bucket=? and object_key=? and local_data is null
                """,data,thumbnail,id,value.sha,value.bucket,value.key) != 1) {
            var current = item(id, false);
            if (current.data == null) throw new IllegalStateException("原图恢复期间文件已变更，请重新加载");
        }
    }

    private Item publicItem(String id, boolean card) {
        var current = item(id, card);
        if (!PUBLIC.contains(current.folder)) throw new IllegalArgumentException("未找到图片");
        return current;
    }

    // 只在缺少本地数据时串行复查，避免同一实例并发首次访问重复下载大图。
    private synchronized Item restore(String id, boolean card) {
        var current = publicItem(id, false);
        if (current.data == null) verifyOrRestore(id, current);
        // 下载期间若发生替换，返回数据库里的最新版本。
        return publicItem(id, card);
    }

    public Picture image(String id, boolean card) {
        var item = publicItem(id, card);
        if (item.data == null) item = restore(id, card);
        if (item.data == null) throw new IllegalStateException("图片恢复失败");
        return new Picture(item.thumbnail ? "image/webp" : item.mime, item.data, item.sha);
    }

    public synchronized void sync(String id) {
        var item = item(id, false);
        if (item.key != null) {
            verifyOrRestore(id, item);
            return;
        }
        if (item.data == null || !KodoObjects.hash(item.data).equals(item.sha)) {
            throw new IllegalStateException("本地原图校验失败");
        }
        backup(id, item.folder, item.mime, item.data, item.sha);
    }

    public void replace(String id, String expected, QiniuImagePublisher.ImageData image) {
        var item = item(id, false);
        if (!PUBLIC.contains(item.folder) || !item.sha.equals(expected)) {
            throw new IllegalArgumentException("图片受限或已经更新，请刷新");
        }
        byte[] data = image.bytes();
        String mime = "image/" + image.type();
        String sha = KodoObjects.hash(data);
        if (db.update("""
                update blog_media set mime=?,size_bytes=?,sha256=?,local_data=?,thumbnail=?,bucket=null,object_key=null
                where id=? and sha256=? and object_key <=> ?
                """,mime,data.length,sha,data,image.thumbnail(),id,expected,item.key) != 1) {
            throw new IllegalStateException("图片已更新，请刷新");
        }
        autoBackup(id, item.folder, mime, data, sha);
    }

    public record Entry(String id,String folder,String label,String mime,long size,String sha,
                        boolean uploaded,String url,String updated) {}
    public record Page(List<Entry> items,long total,long count,long bytes,long synced,boolean configured,
                       boolean cloud,String bucket) {}

    public Page list(int page, String folder, String text, boolean publicOnly) {
        // 选图器在分页前排除头像、收款码等受限图片，页数与列表使用同一组条件。
        String where = " from blog_media where (?='' or folder=?) and (locate(?,label)>0 or locate(?,id)>0)";
        String q = text.strip();
        List<Object> params = new ArrayList<>(List.of(folder, folder, q, q));
        if (publicOnly) {
            where += " and local_data is not null and folder in (" + String.join(",", Collections.nCopies(PUBLIC.size(), "?")) + ")";
            params.addAll(PUBLIC);
        }
        long total = db.queryForObject("select count(*)" + where, Long.class, params.toArray());
        params.add(12L * Math.max(0, (long) page - 1));
        var rows = db.query("select id,folder,label,mime,size_bytes,sha256,object_key is not null,updated_at"
                        + where + " order by created_at desc,id limit 12 offset ?",
                (rs,n) -> new Entry(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),
                        rs.getLong(5),rs.getString(6),rs.getBoolean(7),
                        PUBLIC.contains(rs.getString(2)) ? PREFIX + rs.getString(1) : null,rs.getString(8)),
                params.toArray());
        var stats = db.queryForObject("select count(*),coalesce(sum(size_bytes),0),count(object_key) from blog_media",
                (rs,n) -> new long[]{rs.getLong(1),rs.getLong(2),rs.getLong(3)});
        return new Page(rows,total,stats[0],stats[1],stats[2],kodo.configured(),cloud(),kodo.bucket);
    }
}
