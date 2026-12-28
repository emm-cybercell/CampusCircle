package com.campuscircle.v1;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class V1PostController {

    private final V1PostService postService;
    private final V1SocialService socialService;

    // ---------------- posts ----------------
    @GetMapping("/posts")
    public Map<String, Object> listPosts(@RequestParam Map<String, String> query) {
        return V1Resp.ok(postService.listPosts(V1Context.getUserIdOrNull(), new java.util.LinkedHashMap<>(query)));
    }

    @GetMapping("/posts/mine")
    public Map<String, Object> myPosts(@RequestParam Map<String, String> query) {
        return V1Resp.ok(postService.listMine(V1Context.getUserId(), new java.util.LinkedHashMap<>(query)));
    }

    @PostMapping("/posts")
    public Map<String, Object> createPost(@RequestBody Map<String, Object> body) {
        return postService.createPost(V1Context.getUserId(), body);
    }

    @GetMapping("/posts/{id}")
    public Map<String, Object> detail(@PathVariable String id) {
        return V1Resp.ok(postService.getDetail(V1Context.getUserIdOrNull(), parseId(id)));
    }

    @PutMapping("/posts/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return postService.updatePost(V1Context.getUserId(), parseId(id), body);
    }

    @DeleteMapping("/posts/{id}")
    public Map<String, Object> delete(@PathVariable String id) {
        return postService.deletePost(V1Context.getUserId(), parseId(id));
    }

    @PutMapping("/posts/{id}/like")
    public Map<String, Object> like(@PathVariable String id) {
        return postService.like(V1Context.getUserId(), parseId(id), true);
    }

    @DeleteMapping("/posts/{id}/like")
    public Map<String, Object> unlike(@PathVariable String id) {
        return postService.like(V1Context.getUserId(), parseId(id), false);
    }

    @PutMapping("/posts/{id}/favorite")
    public Map<String, Object> favorite(@PathVariable String id) {
        return postService.favorite(V1Context.getUserId(), parseId(id), true);
    }

    @DeleteMapping("/posts/{id}/favorite")
    public Map<String, Object> unfavorite(@PathVariable String id) {
        return postService.favorite(V1Context.getUserId(), parseId(id), false);
    }

    @PutMapping("/posts/{id}/rating")
    public Map<String, Object> rate(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return postService.rate(V1Context.getUserId(), parseId(id), body);
    }

    @PostMapping("/posts/{id}/comments")
    public Map<String, Object> comment(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return postService.addComment(V1Context.getUserId(), parseId(id), body);
    }

    @DeleteMapping("/comments/{id}")
    public Map<String, Object> deleteComment(@PathVariable String id) {
        return postService.deleteComment(V1Context.getUserId(), parseId(id));
    }

    @PostMapping("/posts/{id}/appeal")
    public Map<String, Object> appeal(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return postService.appeal(V1Context.getUserId(), parseId(id), body);
    }

    @PostMapping("/posts/{id}/restore")
    public Map<String, Object> restore(@PathVariable String id) {
        return postService.restorePost(V1Context.getUserId(), parseId(id));
    }

    @PutMapping("/posts/{id}/visibility")
    public Map<String, Object> visibility(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return postService.setVisibility(V1Context.getUserId(), parseId(id), body);
    }

    // ---------------- drafts ----------------
    @GetMapping("/drafts")
    public Map<String, Object> drafts() {
        return socialService.listDrafts(V1Context.getUserId());
    }

    @PostMapping("/drafts")
    public Map<String, Object> saveDraft(@RequestBody Map<String, Object> body) {
        return socialService.saveDraft(V1Context.getUserId(), body);
    }

    @PutMapping("/drafts/{id}")
    public Map<String, Object> updateDraft(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return socialService.updateDraft(V1Context.getUserId(), parseId(id), body);
    }

    @DeleteMapping("/drafts/{id}")
    public Map<String, Object> deleteDraft(@PathVariable String id) {
        return socialService.deleteDraft(V1Context.getUserId(), parseId(id));
    }

    // ---------------- interactions, follows ----------------
    @GetMapping("/users/me/interactions")
    public Map<String, Object> interactions(@RequestParam(value = "type", required = false, defaultValue = "liked") String type) {
        return socialService.myInteractions(V1Context.getUserId(), type);
    }

    @PutMapping("/users/{id}/follow")
    public Map<String, Object> follow(@PathVariable String id) {
        return socialService.follow(V1Context.getUserId(), id, true);
    }

    @DeleteMapping("/users/{id}/follow")
    public Map<String, Object> unfollow(@PathVariable String id) {
        return socialService.follow(V1Context.getUserId(), id, false);
    }

    @GetMapping("/users/{id}/follows")
    public Map<String, Object> follows(@PathVariable String id,
                                       @RequestParam(value = "type", required = false, defaultValue = "followers") String type) {
        return socialService.followList(V1Context.getUserId(), id, type);
    }

    // ---------------- messages ----------------
    @GetMapping("/messages/unread")
    public Map<String, Object> unread() {
        return socialService.unread(V1Context.getUserId());
    }

    @GetMapping("/messages/notifications")
    public Map<String, Object> notifications(@RequestParam(value = "type", required = false, defaultValue = "ALL") String type) {
        return socialService.notifications(V1Context.getUserId(), type);
    }

    @PutMapping("/messages/notifications/read")
    public Map<String, Object> readNotifications(@RequestBody(required = false) Map<String, Object> body) {
        return socialService.markNotificationsRead(V1Context.getUserId(), body);
    }

    @GetMapping("/messages/conversations")
    public Map<String, Object> conversations() {
        return socialService.conversations(V1Context.getUserId());
    }

    @GetMapping("/messages/conversations/{peerId}")
    public Map<String, Object> conversation(@PathVariable String peerId) {
        return socialService.conversation(V1Context.getUserId(), parseId(peerId));
    }

    @PostMapping("/messages/conversations/{peerId}")
    public Map<String, Object> sendMessage(@PathVariable String peerId, @RequestBody Map<String, Object> body) {
        return socialService.sendMessage(V1Context.getUserId(), parseId(peerId), body);
    }

    private long parseId(String raw) {
        long id = V1Common.lng(raw);
        if (id <= 0) throw new V1Exception(404, "资源不存在");
        return id;
    }
}
