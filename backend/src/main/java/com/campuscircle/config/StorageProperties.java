package com.campuscircle.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(String root, String publicPrefix, long imageMaxBytes, long videoMaxBytes) {
}
