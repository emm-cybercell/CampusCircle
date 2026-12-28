package com.campuscircle.dto.post;

import com.campuscircle.dto.user.UserVO;

import java.time.LocalDateTime;
import java.util.List;

public record PostVO(Long id,
                     UserVO author,
                     String content,
                     String status,
                     Double riskScore,
                     String reviewNote,
                     int likeCount,
                     int commentCount,
                     double ratingAvg,
                     int ratingCount,
                     boolean liked,
                     Integer myScore,
                     List<String> tags,
                     List<MediaItem> media,
                     LocalDateTime createdAt,
                     LocalDateTime updatedAt) {
}
