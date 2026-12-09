package com.campus.entity;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;

public class Post {

    private long id;
    private long userId;
    private String authorName;
    private String authorUsername;
    private String content;
    private String status;
    private double riskScore;
    private String reviewNote;
    private int likeCount;
    private int commentCount;
    private int ratingSum;
    private int ratingCount;
    private Timestamp createdAt;
    private String coverUrl;
    private int mediaCount;
    private List<String> tags = new ArrayList<>();
    private List<Media> mediaList = new ArrayList<>();

    public long getId() {
        return id;
    }

    public void setId(long id) {
        this.id = id;
    }

    public long getUserId() {
        return userId;
    }

    public void setUserId(long userId) {
        this.userId = userId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public void setAuthorName(String authorName) {
        this.authorName = authorName;
    }

    public String getAuthorUsername() {
        return authorUsername;
    }

    public void setAuthorUsername(String authorUsername) {
        this.authorUsername = authorUsername;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public double getRiskScore() {
        return riskScore;
    }

    public void setRiskScore(double riskScore) {
        this.riskScore = riskScore;
    }

    public String getReviewNote() {
        return reviewNote;
    }

    public void setReviewNote(String reviewNote) {
        this.reviewNote = reviewNote;
    }

    public int getLikeCount() {
        return likeCount;
    }

    public void setLikeCount(int likeCount) {
        this.likeCount = likeCount;
    }

    public int getCommentCount() {
        return commentCount;
    }

    public void setCommentCount(int commentCount) {
        this.commentCount = commentCount;
    }

    public int getRatingSum() {
        return ratingSum;
    }

    public void setRatingSum(int ratingSum) {
        this.ratingSum = ratingSum;
    }

    public int getRatingCount() {
        return ratingCount;
    }

    public void setRatingCount(int ratingCount) {
        this.ratingCount = ratingCount;
    }

    public Timestamp getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Timestamp createdAt) {
        this.createdAt = createdAt;
    }

    public String getCoverUrl() {
        return coverUrl;
    }

    public void setCoverUrl(String coverUrl) {
        this.coverUrl = coverUrl;
    }

    public int getMediaCount() {
        return mediaCount;
    }

    public void setMediaCount(int mediaCount) {
        this.mediaCount = mediaCount;
    }

    public List<String> getTags() {
        return tags;
    }

    public void setTags(List<String> tags) {
        this.tags = tags;
    }

    public List<Media> getMediaList() {
        return mediaList;
    }

    public void setMediaList(List<Media> mediaList) {
        this.mediaList = mediaList;
    }

    public String getStatusText() {
        switch (status) {
            case "PENDING":
                return "待审核";
            case "PUBLISHED":
                return "已发布";
            case "REJECTED":
                return "已驳回";
            default:
                return status;
        }
    }

    public String getRiskLevel() {
        if (riskScore >= 0.8) {
            return "high";
        }
        if (riskScore >= 0.4) {
            return "mid";
        }
        return "low";
    }

    public String getRiskText() {
        if (riskScore >= 0.8) {
            return "建议拒绝";
        }
        if (riskScore >= 0.4) {
            return "需人工复核";
        }
        return "建议放行";
    }

    public double getAvgRating() {
        return ratingCount == 0 ? 0 : Math.round(ratingSum * 10.0 / ratingCount) / 10.0;
    }

    public String getExcerpt() {
        if (content == null) {
            return "";
        }
        return content.length() > 60 ? content.substring(0, 60) + "…" : content;
    }
}
