package com.campuscircle.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.campuscircle.entity.PostTag;
import com.campuscircle.entity.Tag;
import com.campuscircle.mapper.PostTagMapper;
import com.campuscircle.mapper.TagMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class TagService {

    private final TagMapper tagMapper;
    private final PostTagMapper postTagMapper;

    public List<Tag> hot(int limit) {
        int safe = Math.min(Math.max(limit, 1), 50);
        return tagMapper.selectList(new LambdaQueryWrapper<Tag>()
                .orderByDesc(Tag::getUseCount)
                .orderByAsc(Tag::getId)
                .last("LIMIT " + safe));
    }

    /**
     * 标签统一“先清洗、再查重、后落库”，避免同一标签因空格/井号产生多份。
     */
    public List<Tag> ensure(List<String> names) {
        List<Tag> tags = new ArrayList<>();
        for (String name : clean(names)) {
            Tag tag = tagMapper.selectOne(new LambdaQueryWrapper<Tag>().eq(Tag::getName, name));
            if (tag == null) {
                Tag created = new Tag();
                created.setName(name);
                created.setUseCount(0);
                created.setCreatedAt(LocalDateTime.now());
                try {
                    tagMapper.insert(created);
                    tag = created;
                } catch (DuplicateKeyException e) {
                    tag = tagMapper.selectOne(new LambdaQueryWrapper<Tag>().eq(Tag::getName, name));
                }
            }
            if (tag != null) {
                tags.add(tag);
            }
        }
        return tags;
    }

    @Transactional
    public void attach(Long postId, List<String> names) {
        List<Tag> tags = ensure(names);
        for (Tag tag : tags) {
            PostTag link = new PostTag();
            link.setPostId(postId);
            link.setTagId(tag.getId());
            try {
                postTagMapper.insert(link);
                tagMapper.updateUseCount(tag.getId(), 1);
            } catch (DuplicateKeyException ignored) {
                // 同一帖重复标签，幂等跳过
            }
        }
    }

    @Transactional
    public void clear(Long postId) {
        List<PostTag> links = postTagMapper.selectList(
                new LambdaQueryWrapper<PostTag>().eq(PostTag::getPostId, postId));
        for (PostTag link : links) {
            tagMapper.updateUseCount(link.getTagId(), -1);
        }
        postTagMapper.delete(new LambdaQueryWrapper<PostTag>().eq(PostTag::getPostId, postId));
    }

    public Map<Long, List<String>> namesByPosts(Collection<Long> postIds) {
        Map<Long, List<String>> result = new LinkedHashMap<>();
        if (postIds == null || postIds.isEmpty()) {
            return result;
        }
        List<PostTag> links = postTagMapper.selectList(
                new LambdaQueryWrapper<PostTag>().in(PostTag::getPostId, postIds));
        if (links.isEmpty()) {
            return result;
        }
        Set<Long> tagIds = new LinkedHashSet<>();
        links.forEach(link -> tagIds.add(link.getTagId()));
        Map<Long, String> names = new LinkedHashMap<>();
        tagMapper.selectBatchIds(tagIds).forEach(tag -> names.put(tag.getId(), tag.getName()));
        for (PostTag link : links) {
            String name = names.get(link.getTagId());
            if (name != null) {
                result.computeIfAbsent(link.getPostId(), k -> new ArrayList<>()).add(name);
            }
        }
        return result;
    }

    public List<String> historyTags(Long userId, int limit) {
        return postTagMapper.selectTopTagNamesByUser(userId, Math.min(Math.max(limit, 1), 5));
    }

    /**
     * 清洗规则：去空白、去井号、截断到 12 字、去重、最多 5 个。
     */
    public List<String> clean(List<String> names) {
        if (names == null || names.isEmpty()) {
            return List.of();
        }
        Set<String> unique = new LinkedHashSet<>();
        for (String raw : names) {
            if (!StringUtils.hasText(raw)) {
                continue;
            }
            String name = raw.trim().replaceFirst("^#+", "").trim();
            if (name.isEmpty()) {
                continue;
            }
            if (name.length() > 12) {
                name = name.substring(0, 12);
            }
            unique.add(name);
            if (unique.size() >= 5) {
                break;
            }
        }
        return new ArrayList<>(unique);
    }
}
