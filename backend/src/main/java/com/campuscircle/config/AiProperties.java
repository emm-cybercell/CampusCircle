package com.campuscircle.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.ai")
public record AiProperties(String baseUrl, String apiKey, String model, int timeoutMs, boolean enabled) {

    public boolean configured() {
        return enabled && apiKey != null && !apiKey.isBlank();
    }
}
