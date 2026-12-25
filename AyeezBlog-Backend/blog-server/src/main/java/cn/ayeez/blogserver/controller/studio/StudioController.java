package cn.ayeez.blogserver.controller.studio;

import cn.ayeez.blogcommon.util.Result;
import cn.ayeez.blogserver.identity.ResumeTemplates;
import cn.ayeez.blogserver.service.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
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
    private final TechnicalColumns columns;

    private final ResumeTemplates resumes;

    @GetMapping("/resume-templates")
    public Result<?> resumeTemplates(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return Result.success(resumes.published());
    }

    @GetMapping("/project")
    public Result<?> project(@RequestParam String key) {
        var card = settings.showcase().visibleCards().stream()
                .filter(item -> item.matchesKey(key)).findFirst();
        return card.isEmpty() ? Result.error(404, "项目不存在或已下线") : Result.success(card.get());
    }

    @GetMapping("/columns")
    public Result<?> columns() { return Result.success(columns.published()); }

    @PostMapping("/reading-assistant")
    public Result<?> assist(@RequestBody KnowledgeService.ReadingQuestion input) {
        return Result.success(knowledge.assist(input));
    }

    public record PublicSite(@com.fasterxml.jackson.annotation.JsonUnwrapped StudioSettings.Site site,
                             Showcase showcase) {
        public PublicSite {
            site = site.published();
        }
    }

    @GetMapping("/support-codes")
    public Result<?> supportCodes(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return Result.success(codes.read().published());
    }

    @GetMapping("/site")
    public ResponseEntity<Result<PublicSite>> site() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Result.success(new PublicSite(settings.site(), settings.showcase().published())));
    }

    @GetMapping("/journey")
    public ResponseEntity<Result<Journey.Published>> journey() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Result.success(settings.journey().published()));
    }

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
