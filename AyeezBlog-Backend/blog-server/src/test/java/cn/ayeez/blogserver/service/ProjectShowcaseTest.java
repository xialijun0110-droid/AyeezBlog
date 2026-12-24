package cn.ayeez.blogserver.service;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ProjectShowcaseTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test
    void credentialsOnlyGoToGithubWhenConfigured() {
        var anonymous = new ProjectCatalog(json, " ");
        assertTrue(anonymous.request("demo").headers().firstValue("Authorization").isEmpty());
        var configured = new ProjectCatalog(json, " example_token ");
        var request = configured.request("demo");
        assertEquals("api.github.com", request.uri().getHost());
        assertEquals("https", request.uri().getScheme());
        assertEquals("Bearer example_token", request.headers().firstValue("Authorization").orElseThrow());
        assertFalse(request.uri().toString().contains("example_token"));
        assertThrows(IllegalArgumentException.class, () -> new ProjectCatalog(json, "a\nb").request("demo"));
    }

    @Test
    void onlyExplicitPublicOriginalsOwnedByConfiguredUserArePublished() {
        String repo = """
                {"owner":{"login":"Demo"},"private":false,"visibility":"public","fork":false}
                """;
        assertTrue(ProjectCatalog.publishable(json.readTree(repo), "demo"));
        for (String hidden : List.of(repo.replace("public", "private"), repo.replace("public", "internal"),
                repo.replace("Demo", "other"), repo.replace("private", "unknown"),
                repo.replace("\"private\":false", "\"private\":true"), repo.replace("\"fork\":false", "\"fork\":true"))) {
            assertFalse(ProjectCatalog.publishable(json.readTree(hidden), "demo"));
        }
    }

    @Test
    void legacyCardsRemainValidAndHiddenCardsStayPrivate() {
        var legacy = json.readValue("""
                {"name":"工具","description":"","path":"/archive","icon":"rocket","visible":true}
                """, Showcase.Card.class);
        assertEquals("", legacy.cover());
        assertTrue(legacy.techStack().isEmpty());
        assertFalse(legacy.onOpenSource());
        var data = json.valueToTree(Showcase.defaults());
        var rows = (tools.jackson.databind.node.ArrayNode) data.get("cards");
        rows.add(json.readTree("""
                {"name":"隐藏","path":"/hidden","icon":"rocket","visible":false,"onOpenSource":true}
                """));
        rows.add(json.readTree("""
                {"name":"演示","path":"https://example.org","icon":"rocket","visible":true,
                 "cover":"https://example.org/demo.png","techStack":[" Vue ","Vue","Java"],"onOpenSource":true}
                """));
        var published = json.treeToValue(data, Showcase.class).published();
        assertEquals(4, published.cards().size());
        assertFalse(json.writeValueAsString(published).contains("/hidden"));
        assertEquals(List.of("Vue", "Java"), published.cards().getLast().techStack());
        assertTrue(published.cards().getLast().onOpenSource());
    }

    @Test
    void invalidCoverOrTagsAreRejected() {
        assertThrows(Showcase.Invalid.class, () -> new Showcase.Card("Test", "", "/", "rocket", true,
                "https://name:pass@example.org", List.of(), false));
        assertThrows(Showcase.Invalid.class, () -> new Showcase.Card("Test", "", "/", "rocket", true,
                "", List.of(" "), true));
    }
}
