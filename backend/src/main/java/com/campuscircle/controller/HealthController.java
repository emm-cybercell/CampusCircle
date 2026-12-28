package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.service.FileStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Files;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class HealthController {

    private final JdbcTemplate jdbcTemplate;
    private final FileStorageService fileStorageService;

    @GetMapping("/health")
    public ResponseEntity<Result<Map<String, Object>>> health() {
        boolean dbUp = false;
        try {
            Integer one = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            dbUp = Integer.valueOf(1).equals(one);
        } catch (Exception ignored) {
        }
        boolean storageUp = fileStorageService.getRoot() != null && Files.isWritable(fileStorageService.getRoot());
        boolean up = dbUp && storageUp;

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("status", up ? "UP" : "DEGRADED");
        payload.put("service", "campus-circle");
        payload.put("db", dbUp ? "UP" : "DOWN");
        payload.put("storage", storageUp ? "UP" : "DOWN");
        payload.put("time", LocalDateTime.now().toString());
        return ResponseEntity.status(up ? 200 : 503).body(Result.ok(payload));
    }
}
