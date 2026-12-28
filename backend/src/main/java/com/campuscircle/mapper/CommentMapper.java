package com.campuscircle.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.campuscircle.entity.Comment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Mapper
public interface CommentMapper extends BaseMapper<Comment> {

    @Select("SELECT DATE(created_at) AS day, COUNT(*) AS total FROM comment " +
            "WHERE deleted_at IS NULL AND status = 1 AND created_at >= #{from} " +
            "GROUP BY DATE(created_at) ORDER BY day")
    List<Map<String, Object>> countByDay(@Param("from") LocalDateTime from);
}
