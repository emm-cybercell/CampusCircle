package com.campuscircle;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableAsync;

@EnableAsync
@ConfigurationPropertiesScan
@MapperScan("com.campuscircle.mapper")
@SpringBootApplication
public class CampusCircleApplication {

    public static void main(String[] args) {
        SpringApplication.run(CampusCircleApplication.class, args);
    }
}
