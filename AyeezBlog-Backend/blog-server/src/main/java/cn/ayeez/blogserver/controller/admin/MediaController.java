package cn.ayeez.blogserver.controller.admin;

import cn.ayeez.blogcommon.util.Result;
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

    @GetMapping
    public Result<?> list(@RequestParam(defaultValue="1") int page, @RequestParam(defaultValue="") String folder,
                          @RequestParam(defaultValue="") String q) {
        return Result.success(store.list(page, folder, q));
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
