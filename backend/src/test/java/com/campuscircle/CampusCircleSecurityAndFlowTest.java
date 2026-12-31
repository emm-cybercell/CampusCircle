package com.campuscircle;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CampusCircleSecurityAndFlowTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper om;

    private static String adminToken;
    private static String aliceAccess;
    private static String aliceRefresh;
    private static long aliceId;
    private static String bobAccess;
    private static long bobId;
    private static String aliceMediaId;
    private static long privatePostId;
    private static long pendingPostId;

    private byte[] tinyPng() throws Exception {
        BufferedImage img = new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB);
        img.setRGB(0, 0, Color.BLUE.getRGB());
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return baos.toByteArray();
    }

    @Test
    @Order(1)
    void cleanBootstrapHasZeroDemoPostsAndAllowsGuestBrowse() throws Exception {
        // Guest can browse feed & hot tags without login
        MvcResult feedRes = mvc.perform(get("/api/v1/posts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.total").value(0))
                .andReturn();
        assertNotNull(feedRes);

        mvc.perform(get("/api/v1/tags/hot"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));

        // Unauthenticated write is blocked
        mvc.perform(post("/api/v1/posts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"hi\",\"content\":\"test\"}"))
                .andExpect(jsonPath("$.code").value(40101));

        // Health endpoint reports UP
        mvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UP"));
    }

    @Test
    @Order(2)
    void publicRegistrationStrongPasswordAndAdminLogin() throws Exception {
        // Weak password rejected
        mvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "studentNo", "alice2026",
                                "nickname", "林知夏",
                                "password", "123456",
                                "confirmPassword", "123456"))))
                .andExpect(jsonPath("$.code").value(400));

        // Valid registration succeeds
        MvcResult regA = mvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "studentNo", "alice2026",
                                "nickname", "林知夏",
                                "className", "软件工程 1 班",
                                "password", "AlicePass2026",
                                "confirmPassword", "AlicePass2026"))))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        JsonNode aData = om.readTree(regA.getResponse().getContentAsString()).path("data");
        aliceAccess = aData.path("accessToken").asText();
        aliceRefresh = aData.path("refreshToken").asText();
        aliceId = aData.path("user").path("id").asLong();
        assertTrue(aliceId > 0);

        // Register Bob
        MvcResult regB = mvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "studentNo", "bob2026",
                                "nickname", "陈予安",
                                "password", "BobPass2026",
                                "confirmPassword", "BobPass2026"))))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        JsonNode bData = om.readTree(regB.getResponse().getContentAsString()).path("data");
        bobAccess = bData.path("accessToken").asText();
        bobId = bData.path("user").path("id").asLong();

        // Admin login via /api/admin/auth/login
        MvcResult adminRes = mvc.perform(post("/api/admin/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "username", "admin",
                                "password", "AdminTestPassword123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        adminToken = om.readTree(adminRes.getResponse().getContentAsString()).path("data").path("token").asText();
        assertFalse(adminToken.isEmpty());

        // Cross-layer JWT defense: v1 refresh token MUST NOT work on /api/admin/** or /api/posts
        mvc.perform(get("/api/admin/stats/overview")
                        .header("Authorization", "Bearer " + aliceRefresh))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/posts")
                        .header("Authorization", "Bearer " + aliceRefresh))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @Order(3)
    void blocksMaliciousUrlsAndMediaIdor() throws Exception {
        // Reject javascript: / data:image/svg+xml in avatarUrl
        mvc.perform(put("/api/v1/users/me")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "nickname", "林知夏",
                                "avatarUrl", "javascript:alert(1)"))))
                .andExpect(jsonPath("$.code").value(400));

        // Reject fake PNG (invalid magic bytes)
        MockMultipartFile fakePng = new MockMultipartFile("file", "evil.png", "image/png", "not-a-png".getBytes());
        mvc.perform(multipart("/api/v1/media/upload")
                        .file(fakePng)
                        .param("kind", "IMAGE")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(400));

        // Valid PNG upload succeeds
        MockMultipartFile realPng = new MockMultipartFile("file", "photo.png", "image/png", tinyPng());
        MvcResult upRes = mvc.perform(multipart("/api/v1/media/upload")
                        .file(realPng)
                        .param("kind", "IMAGE")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        aliceMediaId = om.readTree(upRes.getResponse().getContentAsString()).path("data").path("mediaId").asText();
        assertTrue(aliceMediaId.startsWith("m"));

        // IDOR check: Bob cannot attach Alice's mediaId
        mvc.perform(post("/api/v1/posts")
                        .header("Authorization", "Bearer " + bobAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "title", "偷用图片",
                                "content", "测试越权",
                                "mediaIds", List.of(aliceMediaId)))))
                .andExpect(jsonPath("$.code").value(40301));
    }

    @Test
    @Order(4)
    void enforcesPrivatePostIsolationAcrossBothApiLayers() throws Exception {
        MvcResult privRes = mvc.perform(post("/api/v1/posts")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "title", "私密日记",
                                "content", "仅自己可见的内容",
                                "visibility", "PRIVATE",
                                "mediaIds", List.of(aliceMediaId)))))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        privatePostId = om.readTree(privRes.getResponse().getContentAsString()).path("data").path("postId").asLong();

        // Guest & Bob cannot see Alice's private post on /api/v1/posts or /api/v1/posts/{id}
        mvc.perform(get("/api/v1/posts"))
                .andExpect(jsonPath("$.data.total").value(0));
        mvc.perform(get("/api/v1/posts/" + privatePostId)
                        .header("Authorization", "Bearer " + bobAccess))
                .andExpect(jsonPath("$.code").value(404));

        // Legacy /api/posts/{id} and /api/posts/{id}/comments also block Bob from seeing Alice's private post
        mvc.perform(get("/api/posts/" + privatePostId)
                        .header("Authorization", "Bearer " + bobAccess))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/" + privatePostId + "/comments")
                        .header("Authorization", "Bearer " + bobAccess))
                .andExpect(status().isNotFound());
    }

    @Test
    @Order(5)
    void dfaModerationAppealClosedLoopAndAdminDeleteProtection() throws Exception {
        // 1. BLOCK word rejected immediately (42201)
        mvc.perform(post("/api/v1/posts")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "title", "违规测试",
                                "content", "提供代考作弊服务"))))
                .andExpect(jsonPath("$.code").value(42201));

        // 2. REVIEW word -> PENDING (hidden from public feed)
        MvcResult pendRes = mvc.perform(post("/api/v1/posts")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "title", "校园勤工俭学",
                                "content", "图书馆勤工助学兼职招募通知",
                                "tags", List.of("#校园生活")))))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.moderationStatus").value("PENDING_REVIEW"))
                .andReturn();
        pendingPostId = om.readTree(pendRes.getResponse().getContentAsString()).path("data").path("postId").asLong();

        mvc.perform(get("/api/v1/posts")).andExpect(jsonPath("$.data.total").value(0));

        // 3. Alice submits appeal -> Admin sees it in /api/admin/appeals -> resolves APPROVE
        mvc.perform(post("/api/v1/posts/" + pendingPostId + "/appeal")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("reason", "这是学校图书馆官方发布的正规勤工助学岗位，并非校外广告。"))))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.appealStatus").value("PENDING"));

        mvc.perform(get("/api/admin/appeals?status=PENDING")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));

        mvc.perform(post("/api/admin/appeals/" + pendingPostId + "/resolve")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("action", "APPROVE", "reason", "核实为校内正规岗位，予以放行"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.appealStatus").value("APPROVED"));

        // Now visible to guests!
        mvc.perform(get("/api/v1/posts"))
                .andExpect(jsonPath("$.data.total").value(1));

        // 4. PII check: Bob's view of Alice's profile must NOT expose studentNo
        MvcResult profRes = mvc.perform(get("/api/v1/users/" + aliceId + "/profile")
                        .header("Authorization", "Bearer " + bobAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.nickname").value("林知夏"))
                .andReturn();
        assertFalse(om.readTree(profRes.getResponse().getContentAsString()).path("data").has("studentNo"));

        // 5. Admin deletes post -> author CANNOT restore admin-deleted post
        mvc.perform(delete("/api/admin/posts/" + pendingPostId)
                        .param("reason", "测试管理员删除")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/posts/" + pendingPostId + "/restore")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(40301));
    }

    @Test
    @Order(6)
    void deleteOwnPostMovesToDraftAndPermanentDeleteWorks() throws Exception {
        // Alice publishes a post with tags
        MvcResult createRes = mvc.perform(post("/api/v1/posts")
                        .header("Authorization", "Bearer " + aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "title", "待删除并转回草稿的校园动态",
                                "content", "测试删除后自动进入草稿箱并且保留正文与标签。",
                                "tags", List.of("#校园生活", "#学习打卡")))))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        long postId = om.readTree(createRes.getResponse().getContentAsString()).path("data").path("postId").asLong();

        // Alice deletes her own post -> moves into Drafts box
        MvcResult delRes = mvc.perform(delete("/api/v1/posts/" + postId)
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.movedToDraft").value(true))
                .andExpect(jsonPath("$.message").value(containsString("草稿箱")))
                .andReturn();
        long draftId = om.readTree(delRes.getResponse().getContentAsString()).path("data").path("draftId").asLong();
        assertTrue(draftId > 0);

        // Deleted post is hidden from My Content ALL tab
        MvcResult mineRes = mvc.perform(get("/api/v1/posts/mine?status=ALL")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        assertFalse(mineRes.getResponse().getContentAsString().contains("待删除并转回草稿的校园动态"));

        // Draft exists in Drafts box with preserved title/content/tags
        mvc.perform(get("/api/v1/drafts")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(content().string(containsString("待删除并转回草稿的校园动态")))
                .andExpect(content().string(containsString("#校园生活")));

        // Permanent delete in Drafts removes it completely
        mvc.perform(delete("/api/v1/drafts/" + draftId)
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0));

        MvcResult draftsAfter = mvc.perform(get("/api/v1/drafts")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        assertFalse(draftsAfter.getResponse().getContentAsString().contains("待删除并转回草稿的校园动态"));
    }

    @Test
    @Order(7)
    void adminBanAndLogoutRevokeTokensImmediately() throws Exception {
        // Security headers present on responses
        mvc.perform(get("/api/health"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "SAMEORIGIN"));

        // Admin bans Bob -> Bob's existing accessToken is immediately rejected
        mvc.perform(put("/api/admin/users/" + bobId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("status", 0))))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + bobAccess))
                .andExpect(jsonPath("$.code").value(40102));

        // Alice logs out -> Alice's accessToken is immediately revoked
        mvc.perform(post("/api/v1/auth/logout")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(0));

        mvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + aliceAccess))
                .andExpect(jsonPath("$.code").value(40102));

        // Audit logs contain admin actions
        mvc.perform(get("/api/admin/audit-logs")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("DISABLE_USER")));
    }
}
