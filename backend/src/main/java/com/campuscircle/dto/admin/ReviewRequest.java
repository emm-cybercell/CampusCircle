package com.campuscircle.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ReviewRequest {

    @NotBlank(message = "请选择审核动作")
    @Pattern(regexp = "APPROVE|REJECT", message = "审核动作只能是 APPROVE 或 REJECT")
    private String action;

    @Size(max = 255, message = "备注不超过 255 字")
    private String reason;
}
