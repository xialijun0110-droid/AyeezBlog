package cn.ayeez.blogserver.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MediaDeletion {
    private final JdbcTemplate db;
    private final KodoObjects kodo;

    public record Preview(String version, boolean backedUp, List<String> references) {}
    private record Target(String folder, String sha, String bucket, String key, boolean local) {
        String version(UUID id) {
            // 同一张图重新同步后，即使内容相同，也不能沿用上一次确认。
            return KodoObjects.hash((id + ":" + sha + ":" + bucket + ":" + key).getBytes(StandardCharsets.UTF_8));
        }
    }

    private Target target(UUID id, boolean lock) {
        var rows = db.query("""
                select folder,sha256,bucket,object_key,local_data is not null
                from blog_media where id=?
                """ + (lock ? " for update" : ""), (rs,n) -> new Target(rs.getString(1), rs.getString(2),
                rs.getString(3), rs.getString(4), rs.getBoolean(5)), id.toString());
        if (rows.isEmpty()) throw new IllegalArgumentException("图片已删除或不存在，请刷新");
        var row = rows.getFirst();
        if (!MediaStore.PUBLIC.contains(row.folder)) throw new IllegalArgumentException("受限图片不能在文件管理中删除");
        if (!row.local) throw new IllegalStateException("本地原图缺失，请先同步恢复再删除");
        if (row.key != null || row.bucket != null) {
            KodoObjects.checkPath(row.key);
            if (!kodo.bucket.equals(row.bucket) || !row.key.startsWith("blog/" + row.folder + "/")) {
                throw new IllegalStateException("七牛空间或目录不匹配，已阻止删除");
            }
        }
        return row;
    }

    // 同时匹配站内图片 ID 和旧链接里的七牛对象 ID，兼容绝对地址、JSON、Markdown 和带参数的地址。
    private List<String> references(UUID id, Target row) {
        String pattern = id.toString();
        if (row.key != null) pattern += "|" + row.key.substring(row.key.lastIndexOf('/') + 1, row.key.lastIndexOf('.'));
        var refs = db.queryForList("""
                with target as (select ? as needle)
                select concat('文章《',left(title,40),'》') collate utf8mb4_unicode_ci as source from blog_post, target
                    where concat_ws(' ',cover,content,description) regexp needle
                union all select distinct concat('文章历史版本《',left(p.title,40),'》')
                    from blog_revision r join blog_post p on r.post_id=p.id cross join target
                    where cast(r.snapshot as char character set utf8mb4) regexp needle
                union all select concat('相册照片 #',id) from blog_album_photo, target where image_url regexp needle
                union all select concat('说说 #',id) from blog_talk, target where concat_ws(' ',images,content) regexp needle
                union all select concat('追番 #',id) from blog_about_anime, target where concat_ws(' ',image_url,link_url) regexp needle
                union all select concat('友链 #',id) from friend_link, target where concat_ws(' ',avatar,link) regexp needle
                union all select case setting_key when 'site' then '站点设置' when 'showcase' then '前台内容与项目'
                    else concat('站点配置 ',setting_key) end from blog_setting, target
                    where cast(payload as char character set utf8mb4) regexp needle
                limit 6
                """, String.class, pattern);
        // 旧站首次保存前，默认雪山图只存在于展示配置的回退值里，无法由 JSON 引用扫描发现。
        if (refs.isEmpty() && Showcase.LifeBanner.DEFAULT.image().equals(MediaStore.PREFIX + id)
                && !Boolean.TRUE.equals(db.queryForObject("""
                    select exists(select 1 from blog_setting where setting_key=?
                        and json_type(payload->'$.lifeBanner')='OBJECT')
                    """, Boolean.class, Showcase.KEY))) {
            return List.of("首页「代码之外」默认图片");
        }
        return refs;
    }

    public Preview preview(UUID id, String sha) {
        var row = target(id, false);
        if (!row.sha.equals(sha)) throw new IllegalStateException("图片已更换，请刷新");
        return new Preview(row.version(id), row.key != null, references(id, row));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean delete(UUID id, String version) {
        var row = target(id, true);
        if (!row.version(id).equals(version)) throw new IllegalStateException("图片或备份已变化，请刷新后重新确认");
        var refs = references(id, row);
        if (!refs.isEmpty()) throw new IllegalStateException("图片仍被引用：" + String.join("、", refs));
        if (row.key != null) {
            // 已有关联备份时，即使自动备份已关闭也要删除。失败时本地原图、缩略图及索引均保留。
            kodo.delete(row.key);
            // 等待七牛期间可能有人发布文章。此时保留本地图片，并准确标为未备份。
            if (!references(id, row).isEmpty()) {
                db.update("update blog_media set bucket=null,object_key=null where id=?", id.toString());
                return false;
            }
        }
        if (db.update("delete from blog_media where id=? and sha256=?", id.toString(), row.sha) != 1) {
            throw new IllegalStateException("本地图片删除未完成，请刷新后重试");
        }
        return true;
    }
}
