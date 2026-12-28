package com.campuscircle.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.campuscircle.entity.Post;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Mapper
public interface PostMapper extends BaseMapper<Post> {

    @Select("""
            <script>
            SELECT p.* FROM post p
            JOIN sys_user u ON u.id = p.user_id AND u.status = 1
            WHERE p.deleted_at IS NULL AND p.status = 'PUBLISHED' AND p.visibility = 'PUBLIC'
            <if test="tagId != null">
              AND EXISTS (SELECT 1 FROM post_tag pt WHERE pt.post_id = p.id AND pt.tag_id = #{tagId})
            </if>
            <if test="keyword != null and keyword != ''">
              AND (p.content LIKE CONCAT('%', #{keyword}, '%') OR p.title LIKE CONCAT('%', #{keyword}, '%'))
            </if>
            <if test="dateFrom != null"> AND p.created_at &gt;= #{dateFrom} </if>
            <if test="dateTo != null"> AND p.created_at &lt; #{dateTo} </if>
            ORDER BY p.created_at DESC, p.id DESC
            </script>
            """)
    IPage<Post> selectFeed(Page<Post> page,
                          @Param("tagId") Long tagId,
                          @Param("keyword") String keyword,
                          @Param("dateFrom") LocalDateTime dateFrom,
                          @Param("dateTo") LocalDateTime dateTo);

    @Select("""
            <script>
            SELECT * FROM post
            WHERE deleted_at IS NULL AND user_id = #{userId}
            ORDER BY created_at DESC, id DESC
            </script>
            """)
    IPage<Post> selectMine(Page<Post> page, @Param("userId") Long userId);

    @Select("""
            <script>
            SELECT * FROM post
            WHERE deleted_at IS NULL
            <if test="status != null and status != ''"> AND status = #{status} </if>
            <if test="keyword != null and keyword != ''">
              AND (content LIKE CONCAT('%', #{keyword}, '%') OR title LIKE CONCAT('%', #{keyword}, '%'))
            </if>
            ORDER BY CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END, risk_score DESC, created_at DESC, id DESC
            </script>
            """)
    IPage<Post> selectAdminPage(Page<Post> page,
                                @Param("status") String status,
                                @Param("keyword") String keyword);

    @Select("""
            SELECT * FROM post
            WHERE deleted_at IS NULL
              AND status IN ('PUBLISHED', 'PENDING')
              AND risk_score >= #{minRisk}
            ORDER BY risk_score DESC, created_at ASC
            LIMIT #{limit}
            """)
    List<Post> selectReviewQueue(@Param("minRisk") BigDecimal minRisk, @Param("limit") int limit);

    @Update("UPDATE post SET deleted_at = NOW() WHERE id = #{id} AND user_id = #{userId} AND deleted_at IS NULL")
    int softDeleteByAuthor(@Param("id") Long id, @Param("userId") Long userId);

    @Update("UPDATE post SET deleted_at = NOW(), status = 'REJECTED', deleted_by_admin = 1 WHERE id = #{id} AND deleted_at IS NULL")
    int adminSoftDelete(@Param("id") Long id);

    @Update("UPDATE post SET like_count = GREATEST(like_count + #{delta}, 0) WHERE id = #{id}")
    int updateLikeCount(@Param("id") Long id, @Param("delta") int delta);

    @Update("UPDATE post SET comment_count = GREATEST(comment_count + #{delta}, 0) WHERE id = #{id}")
    int updateCommentCount(@Param("id") Long id, @Param("delta") int delta);

    @Update("""
            UPDATE post
               SET rating_sum = GREATEST(rating_sum + #{deltaSum}, 0),
                   rating_count = GREATEST(rating_count + #{deltaCount}, 0)
             WHERE id = #{id}
            """)
    int updateRating(@Param("id") Long id, @Param("deltaSum") int deltaSum, @Param("deltaCount") int deltaCount);

    @Update("""
            UPDATE post
               SET status = #{status},
                   risk_score = COALESCE(#{risk,jdbcType=DECIMAL}, risk_score),
                   review_note = #{note,jdbcType=VARCHAR}
             WHERE id = #{id}
            """)
    int updateReviewState(@Param("id") Long id,
                          @Param("status") String status,
                          @Param("risk") BigDecimal risk,
                          @Param("note") String note);

    @Update("""
            UPDATE post
               SET status = #{status},
                   risk_score = COALESCE(#{risk,jdbcType=DECIMAL}, risk_score),
                   review_note = #{note,jdbcType=VARCHAR}
             WHERE id = #{id}
               AND deleted_at IS NULL
               AND status != 'REJECTED'
               AND (review_note IS NULL OR review_note NOT LIKE '[人工]%')
            """)
    int updateReviewStateIfNotHuman(@Param("id") Long id,
                                    @Param("status") String status,
                                    @Param("risk") BigDecimal risk,
                                    @Param("note") String note);

    @Select("SELECT DATE(created_at) AS day, COUNT(*) AS total FROM post " +
            "WHERE deleted_at IS NULL AND created_at >= #{from} GROUP BY DATE(created_at) ORDER BY day")
    List<Map<String, Object>> countByDay(@Param("from") LocalDateTime from);
}
