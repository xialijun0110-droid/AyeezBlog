package cn.ayeez.blogserver.controller.studio;

import cn.ayeez.blogcommon.util.Result;
import cn.ayeez.blogserver.service.SkillSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/studio/skill-searches")
@RequiredArgsConstructor
public class SkillSearchController {
    public record Search(String term) {}
    private final SkillSearchService searches;

    @GetMapping
    public ResponseEntity<Result<SkillSearchService.Searches>> read() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(searches.read()));
    }

    @PostMapping
    public Result<List<String>> record(@RequestBody Search input) {
        return Result.success(searches.record(input.term()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public Result<?> invalid(IllegalArgumentException ex) { return Result.error(400, ex.getMessage()); }
}
