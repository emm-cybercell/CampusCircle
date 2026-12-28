package com.campuscircle.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.campuscircle.entity.User;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Mapper
public interface UserMapper extends BaseMapper<User> {

    @Select("SELECT DATE(created_at) AS day, COUNT(*) AS total FROM sys_user " +
            "WHERE created_at >= #{from} GROUP BY DATE(created_at) ORDER BY day")
    List<Map<String, Object>> countByDay(@Param("from") LocalDateTime from);
}
