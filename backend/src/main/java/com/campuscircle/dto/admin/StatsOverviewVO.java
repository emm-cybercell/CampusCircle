package com.campuscircle.dto.admin;

public record StatsOverviewVO(long totalUsers,
                              long totalPosts,
                              long todayPosts,
                              long pendingPosts,
                              long totalComments,
                              long todayComments) {
}
