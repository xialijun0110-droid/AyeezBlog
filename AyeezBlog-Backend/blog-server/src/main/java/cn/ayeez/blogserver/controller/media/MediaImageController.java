package cn.ayeez.blogserver.controller.media;

import cn.ayeez.blogserver.service.MediaStore;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@ConditionalOnProperty(name="blog.media.enabled", havingValue="true")
public class MediaImageController {
    private final MediaStore store;

    @GetMapping("/media/images/{id}")
    public ResponseEntity<byte[]> image(@PathVariable UUID id, @RequestParam(defaultValue="") String size) {
        try {
            var picture = store.image(id.toString(), "card".equals(size));
            return ResponseEntity.ok().cacheControl(CacheControl.noCache())
                    .header("X-Content-Type-Options","nosniff")
                    .contentType(MediaType.parseMediaType(picture.mime())).body(picture.data());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalStateException e) {
            return ResponseEntity.status(502).build();
        }
    }
}
