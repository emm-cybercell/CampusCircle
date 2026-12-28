package com.campuscircle.dto.ai;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiTagsRequest {

    @Size(max = 1000, message = "正文不超过 1000 字")
    private String content;

    /** 图片的文本描述（前端可传“画面描述”，也可为空由模型仅依据正文）。 */
    @Size(max = 500, message = "图片描述不超过 500 字")
    private String imageDesc;
}
