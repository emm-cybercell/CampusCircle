package com.campuscircle.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.campuscircle.entity.PostTag;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface PostTagMapper extends BaseMapper<PostTag> {

    /**
     * AI 打标失败时的兜底：取该用户历史动态里最高频的标签。
     */
    @Select("""
            SELECT t.name
              FROM post_tag pt
              JOIN post p ON p.id = pt.post_id AND p.deleted_at IS NULL
              JOIN tag t ON t.id = pt.tag_id
             WHERE p.user_id = #{userId}
             GROUP BY t.id, t.name
             ORDER BY COUNT(*) DESC, t.id ASC
             LIMIT #{limit}
            """)
    List<String> selectTopTagNamesByUser(@Param("userId") Long userId, @Param("limit") int limit);
}

