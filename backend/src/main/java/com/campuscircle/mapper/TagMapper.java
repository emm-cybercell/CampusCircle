package com.campuscircle.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.campuscircle.entity.Tag;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface TagMapper extends BaseMapper<Tag> {

    @Update("UPDATE tag SET use_count = GREATEST(use_count + #{delta}, 0) WHERE id = #{id}")
    int updateUseCount(@Param("id") Long id, @Param("delta") int delta);
}
