package com.campuscircle.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiRewriteRequest {

    @NotBlank(message = "请先写点内容")
    @Size(max = 1000, message = "原文不超过 1000 字")
    private String text;

    /** 语气：活泼 / 简约 / 默认（不改语气，只做通顺与纠错）。 */
    @Pattern(regexp = "活泼|简约|默认", message = "语气只能是 活泼、简约 或 默认")
    private String tone = "活泼";
}
