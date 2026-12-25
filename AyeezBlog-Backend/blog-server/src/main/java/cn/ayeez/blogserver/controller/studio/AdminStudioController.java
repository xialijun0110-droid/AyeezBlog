package cn.ayeez.blogserver.controller.studio;

import cn.ayeez.blogcommon.util.Result;
import cn.ayeez.blogserver.identity.ResumeTemplates;
import cn.ayeez.blogserver.service.*;
import cn.ayeez.blogserver.service.ai.StudioModels;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/admin/studio")
@RequiredArgsConstructor
public class AdminStudioController {
    private final StudioSettings settings;
    private final SupportCodes codes;
    private final StudioModels models;
    private final ReaderService readers;
    private final ProjectCatalog projects;
    public record Writing(String action, String title, String content) {}

    private final ResumeTemplates resumes;

    @GetMapping("/resume-templates")
    public Result<?> resumeTemplates() { return Result.success(resumes.read()); }

    @PutMapping("/resume-templates")
    public Result<?> saveResumeTemplates(@RequestBody ResumeTemplates.Catalog input) {
        return Result.success(resumes.save(input));
    }

    @GetMapping("/support-codes")
    public Result<?> supportCodes() { return Result.success(codes.read()); }

    @PostMapping(value = "/showcase", consumes = "multipart/form-data")
    public Result<?> saveWithCodes(@RequestPart(required = false) Showcase showcase,
                                   @RequestParam String version,
                                   @RequestParam boolean wechatEnabled, @RequestParam boolean alipayEnabled,
                                   @RequestParam(required = false) MultipartFile wechat,
                                   @RequestParam(required = false) MultipartFile alipay) {
        return Result.success(codes.save(showcase, version, wechatEnabled, wechat, alipayEnabled, alipay));
    }

    @GetMapping("/site")
    public Result<StudioSettings.Site> site() { return Result.success(settings.site()); }

    @GetMapping("/journey")
    public Result<Journey> journey() { return Result.success(settings.journey()); }

    @PutMapping("/journey")
    public Result<Journey> saveJourney(@RequestBody Journey value) {
        return Result.success(settings.saveJourney(value));
    }

    @ExceptionHandler(Journey.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Result<?> journeyConflict(Journey.Conflict ex) { return Result.error(409, ex.getMessage()); }

    @PutMapping("/site")
    public Result<StudioSettings.Site> save(@RequestBody StudioSettings.Site site) {
        return Result.success(settings.saveSite(site));
    }

    @ExceptionHandler(StudioSettings.Profile.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Result<?> profileConflict(StudioSettings.Profile.Conflict ex) { return Result.error(409, ex.getMessage()); }

    @GetMapping("/showcase")
    public Result<?> showcase() { return Result.success(settings.showcase()); }

    @PutMapping("/showcase")
    public Result<?> saveShowcase(@RequestBody Showcase value) {
        settings.save(Showcase.KEY, value);
        return Result.success(value);
    }

    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public Result<?> malformed(org.springframework.http.converter.HttpMessageNotReadableException ex) {
        Throwable cause = ex.getMostSpecificCause();
        return Result.error(400, cause instanceof Showcase.Invalid || cause instanceof Journey.Invalid
                ? cause.getMessage() : "请检查配置格式、字段长度和链接地址");
    }

    @GetMapping("/github-token-configured")
    public Result<?> githubTokenConfigured() { return Result.success(projects.tokenConfigured()); }

    @PostMapping("/sync")
    public Result<?> sync() { return Result.success(projects.get(settings.site().github(), true)); }

    @GetMapping("/models")
    public Result<?> status() { return Result.success(models.status()); }

    @PutMapping("/models")
    public Result<?> configure(@RequestBody StudioModels.Input input) throws IOException {
        return Result.success(models.configure(input));
    }

    @PostMapping("/test")
    public Result<?> test() { return Result.success(models.chat("只回答 OK", "连接测试", 64)); }

    @PostMapping("/write")
    public Result<?> write(@RequestBody Writing input) {
        return Result.success(models.write(input.action(), input.title(), input.content()));
    }

    @GetMapping("/analytics")
    public Result<?> analytics() { return Result.success(readers.dashboard()); }

    @GetMapping("/versions")
    public Result<?> versions(@RequestParam String id) { return Result.success(readers.revisions(id)); }

    @GetMapping("/version")
    public Result<?> version(@RequestParam String id, @RequestParam long revision) {
        return Result.success(readers.revision(id, revision));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public Result<?> invalid(IllegalArgumentException ex) { return Result.error(400, ex.getMessage()); }

    @ExceptionHandler(IOException.class)
    public Result<?> unavailable() { return Result.error("凭据目录不可用，请检查本机目录权限"); }
}
