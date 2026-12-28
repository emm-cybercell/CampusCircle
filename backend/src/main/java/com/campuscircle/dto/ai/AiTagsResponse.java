package com.campuscircle.dto.ai;

import java.util.List;

public record AiTagsResponse(List<String> tags, boolean degraded) {
}
