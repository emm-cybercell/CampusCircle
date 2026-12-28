package com.campuscircle.dto.comment;

import com.campuscircle.dto.user.UserVO;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public record CommentVO(Long id,
                        UserVO author,
                        String content,
                        Long parentId,
                        LocalDateTime createdAt,
                        List<CommentVO> replies) {

    public CommentVO withReplies(List<CommentVO> items) {
        return new CommentVO(id, author, content, parentId, createdAt, new ArrayList<>(items));
    }
}
