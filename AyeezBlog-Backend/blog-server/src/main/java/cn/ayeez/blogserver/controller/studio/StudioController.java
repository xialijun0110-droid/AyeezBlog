package cn.ayeez.blogserver.controller.studio;

import cn.ayeez.blogcommon.util.Result;
import cn.ayeez.blogserver.service.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/studio")
@RequiredArgsConstructor
public class StudioController {
    public record Question(String query, String mode) {}
    private final StudioSettings settings;
    private final SupportCodes codes;
    private final KnowledgeService knowledge;
    private final ProjectCatalog projects;
    private final ReaderService readers;

    public record PublicSite(@com.fasterxml.jackson.annotation.JsonUnwrapped StudioSettings.Site site,
                             Showcase showcase) {}

    @GetMapping("/support-codes")
    public Result<?> supportCodes(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return Result.success(codes.read().published());
    }

    @GetMapping("/site")
    public Result<?> site() { return Result.success(new PublicSite(settings.site(), settings.showcase().published())); }

    @GetMapping("/projects")
    public Result<?> projects() { return Result.success(projects.get(settings.site().github(), false)); }

    @PostMapping("/search")
    public Result<?> search(@RequestBody Question input) {
        return Result.success(knowledge.search(input.query(), input.mode()));
    }

    @PostMapping("/read")
    public Result<?> read(@RequestBody ReaderService.Reading reading) {
        readers.track(reading);
        return Result.success();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public Result<?> invalid(IllegalArgumentException ex) { return Result.error(400, ex.getMessage()); }
}
