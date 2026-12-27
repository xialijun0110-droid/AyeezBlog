package cn.ayeez.blogserver.identity;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.HashSet;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ResumeStoreTest {
    private static final ResumeStore.Layout LAYOUT = new ResumeStore.Layout(
            "minimal", "sans", "#2778cd", 15, 1.7, 12, true, false, null);

    @Test
    void bundledTemplatesPassServerValidationAndKeepUniqueFavoriteIds() throws IOException {
        var json = JsonMapper.builder().build();
        var resource = new ClassPathResource("resume-templates.json");
        var catalog = json.readValue(resource.getContentAsByteArray(), ResumeTemplates.Catalog.class);
        assertFalse(catalog.items().isEmpty());
        var ids = new HashSet<String>();
        for (var item : catalog.items()) {
            assertFalse(item.id().isBlank());
            assertTrue(ids.add(item.id()), "模板编号重复：" + item.id());
            item.checked(item.id());
        }
    }

    @Test
    void versionConflictsRejectOutdatedAndFutureCopies() {
        ResumeStore.sameVersion(2, 2);
        for (long version : new long[]{1, 3}) {
            var error = assertThrows(ResponseStatusException.class, () -> ResumeStore.sameVersion(2, version));
            assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        }
    }

    @Test
    void documentRejectsOversizedAndInvalidContent() {
        String body = "文".repeat(60_000);
        new ResumeStore.Document("简历", body, LAYOUT, 1).check();
        for (String invalid : new String[]{body + "字", "标题\0正文"}) {
            var error = assertThrows(ResponseStatusException.class,
                    () -> new ResumeStore.Document("简历", invalid, LAYOUT, 1).check());
            assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        }
    }
}
