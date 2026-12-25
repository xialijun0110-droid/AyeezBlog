package cn.ayeez.blogserver.controller.media;

import cn.ayeez.blogserver.service.MediaStore;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@ConditionalOnProperty(name="blog.media.enabled", havingValue="true")
public class MediaImageController {
    private final MediaStore store;

    @GetMapping("/media/images/{id}")
    public ResponseEntity<byte[]> image(@PathVariable UUID id, @RequestParam(defaultValue="") String size,
                                        @RequestParam(defaultValue="") String v) {
        try {
            var picture = store.image(id.toString(), "card".equals(size));
            // 旧地址允许原位替换，须重新验证；只有版本与当前原图一致的地址才长期缓存。
            boolean versioned = (v.length() == 10 || v.length() == 64) && picture.sha().startsWith(v);
            var cache = versioned ? CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable()
                    : CacheControl.noCache();
            return ResponseEntity.ok().cacheControl(cache)
                    .eTag(picture.etag())
                    .header("X-Content-Type-Options","nosniff")
                    .contentType(MediaType.parseMediaType(picture.mime())).body(picture.data());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalStateException e) {
            return ResponseEntity.status(502).build();
        }
    }
}
