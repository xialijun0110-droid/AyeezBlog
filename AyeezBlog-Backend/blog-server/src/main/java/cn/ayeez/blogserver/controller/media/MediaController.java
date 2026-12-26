package cn.ayeez.blogserver.controller.media;

import cn.ayeez.blogcommon.util.Result;
import cn.ayeez.blogserver.service.MediaDeletion;
import cn.ayeez.blogserver.service.MediaStore;
import cn.ayeez.blogserver.service.QiniuImagePublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

@RestController
@RequestMapping("/admin/files")
@ConditionalOnProperty(name="blog.media.enabled", havingValue="true")
@RequiredArgsConstructor
public class MediaController {
    private final MediaStore store;
    private final QiniuImagePublisher images;
    private final MediaDeletion deletion;

    @GetMapping
    public Result<?> list(@RequestParam(defaultValue="1") int page, @RequestParam(defaultValue="") String folder,
                          @RequestParam(defaultValue="") String q, @RequestParam(defaultValue="false") boolean publicOnly) {
        return Result.success(store.list(page, folder, q, publicOnly));
    }

    @GetMapping("/{id}/references")
    public Result<?> references(@PathVariable UUID id, @RequestParam String sha) {
        return Result.success(deletion.preview(id, sha));
    }

    @DeleteMapping("/{id}")
    public Result<?> delete(@PathVariable UUID id, @RequestParam String version) {
        if (!deletion.delete(id, version)) {
            return Result.error(409, "删除期间出现新引用，已保留本地图片。七牛备份已移除，请重新同步");
        }
        return Result.success(true);
    }

    @PostMapping("/{id}/sync")
    public Result<?> sync(@PathVariable UUID id) {
        store.sync(id.toString());
        return Result.success(true);
    }

    @PostMapping("/mode")
    public Result<?> mode(@RequestParam boolean cloud) {
        store.changeMode(cloud);
        return Result.success(true);
    }

    @PostMapping("/{id}/replace")
    public Result<?> replace(@PathVariable UUID id, @RequestParam String sha, @RequestParam MultipartFile file)
            throws IOException {
        if (file.isEmpty() || file.getSize() > QiniuImagePublisher.MAX_BYTES) return Result.error(400,"图片限 8 MB");
        try (var input = file.getInputStream()) {
            images.replace(id.toString(), sha, input);
        }
        return Result.success(true);
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public Result<?> error(RuntimeException e) { return Result.error(400, e.getMessage()); }

    @ExceptionHandler(IOException.class)
    public Result<?> badFile() { return Result.error(400,"图片无法解码"); }
}
