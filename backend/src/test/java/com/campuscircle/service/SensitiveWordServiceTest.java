package com.campuscircle.service;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SensitiveWordServiceTest {

    private final SensitiveWordService service = new SensitiveWordService("classpath:sensitive-words.txt");

    @Test
    void detectsBlockLevel() {
        SensitiveWordService.Scan scan = service.scan("找人代考高数，包过");
        assertEquals(SensitiveWordService.Level.BLOCK, scan.worst());
        assertTrue(scan.hits().stream().anyMatch(h -> h.word().equals("代考")));
    }

    @Test
    void detectsReviewLevel() {
        SensitiveWordService.Scan scan = service.scan("周末兼职信息，详情加微信了解");
        assertEquals(SensitiveWordService.Level.REVIEW, scan.worst());
    }

    @Test
    void detectsTipLevel() {
        SensitiveWordService.Scan scan = service.scan("拼单买点水果，有人一起吗");
        assertEquals(SensitiveWordService.Level.TIP, scan.worst());
    }

    @Test
    void picksWorstLevelWhenMultipleHit() {
        SensitiveWordService.Scan scan = service.scan("加微信聊聊，另外有博彩渠道");
        assertEquals(SensitiveWordService.Level.BLOCK, scan.worst());
        assertEquals(2, scan.hits().size());
    }

    @Test
    void cleanContentPasses() {
        SensitiveWordService.Scan scan = service.scan("今天操场晚风很舒服，和室友打了三局球。");
        assertTrue(scan.isEmpty());
        assertNull(scan.worst());
    }

    @Test
    void tagCleaningDeduplicatesAndTrims() {
        TagService tagService = new TagService(null, null);
        List<String> cleaned = tagService.clean(List.of(" #篮球 ", "篮球", "", "###期末复习超长标签超过十二个字", "美食"));
        assertEquals(List.of("篮球", "期末复习超长标签超过十二", "美食"), cleaned);
    }
}
