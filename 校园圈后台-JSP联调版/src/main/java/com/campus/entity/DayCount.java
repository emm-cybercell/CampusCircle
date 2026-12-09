package com.campus.entity;

/** 按天统计的简单对象 */
public class DayCount {

    private final String label;
    private final int count;

    public DayCount(String label, int count) {
        this.label = label;
        this.count = count;
    }

    public String getLabel() {
        return label;
    }

    public int getCount() {
        return count;
    }
}
