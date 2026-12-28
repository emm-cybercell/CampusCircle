package com.campuscircle.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 第一道闸门：DFA 前缀树敏感词过滤。
 * 词库格式：级别|词（BLOCK 拦截 / REVIEW 降权 / TIP 提示），毫秒级、零成本、结果确定。
 */
@Slf4j
@Service
public class SensitiveWordService {

    public enum Level { TIP, REVIEW, BLOCK }

    public record Hit(String word, Level level) {
    }

    public record Scan(Level worst, List<Hit> hits) {
        public boolean isEmpty() {
            return hits.isEmpty();
        }
    }

    private static final class Node {
        private final Map<Character, Node> next = new HashMap<>(4);
        private Level level;
        private String word;
    }

    private final Node root = new Node();
    private int maxLen = 0;

    public SensitiveWordService(@Value("${app.sensitive.file:classpath:sensitive-words.txt}") String location) {
        load(location);
        log.info("敏感词库加载完成，最长词 {} 字", maxLen);
    }

    private void load(String location) {
        try (InputStream in = open(location);
             BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                String[] parts = line.split("\\|", 2);
                if (parts.length != 2) {
                    continue;
                }
                Level level;
                try {
                    level = Level.valueOf(parts[0].trim().toUpperCase());
                } catch (IllegalArgumentException e) {
                    continue;
                }
                String word = parts[1].trim();
                if (!word.isEmpty()) {
                    insert(word, level);
                    maxLen = Math.max(maxLen, word.length());
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("敏感词库加载失败：" + location, e);
        }
    }

    private InputStream open(String location) throws IOException {
        if (location.startsWith("classpath:")) {
            return new ClassPathResource(location.substring("classpath:".length())).getInputStream();
        }
        Path path = Paths.get(location);
        return Files.newInputStream(path);
    }

    private void insert(String word, Level level) {
        Node node = root;
        for (char c : word.toCharArray()) {
            node = node.next.computeIfAbsent(c, k -> new Node());
        }
        if (node.level == null || level.ordinal() > node.level.ordinal()) {
            node.level = level;
        }
        node.word = word;
    }

    /**
     * 逐起点在树上滑动，命中即记录（同一句里多个词都会保留，用于审核理由）。
     */
    public Scan scan(String text) {
        if (text == null || text.isEmpty()) {
            return new Scan(null, List.of());
        }
        Map<String, Hit> found = new LinkedHashMap<>();
        int n = text.length();
        for (int i = 0; i < n; i++) {
            Node node = root;
            for (int j = i; j < n && j - i < maxLen; j++) {
                node = node.next.get(text.charAt(j));
                if (node == null) {
                    break;
                }
                if (node.level != null) {
                    found.putIfAbsent(node.word, new Hit(node.word, node.level));
                }
            }
        }
        List<Hit> hits = new ArrayList<>(found.values());
        hits.sort((a, b) -> Integer.compare(b.level().ordinal(), a.level().ordinal()));
        Level worst = hits.isEmpty() ? null : hits.get(0).level();
        return new Scan(worst, hits);
    }
}
