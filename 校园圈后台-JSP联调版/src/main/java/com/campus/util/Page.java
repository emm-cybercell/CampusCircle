package com.campus.util;

import java.util.List;

/** 简单分页对象 */
public class Page<T> {

    private List<T> list;
    private int page;
    private int pageSize;
    private int total;

    public Page(List<T> list, int page, int pageSize, int total) {
        this.list = list;
        this.page = page;
        this.pageSize = pageSize;
        this.total = total;
    }

    public List<T> getList() {
        return list;
    }

    public int getPage() {
        return page;
    }

    public int getPageSize() {
        return pageSize;
    }

    public int getTotal() {
        return total;
    }

    public int getTotalPages() {
        return total == 0 ? 1 : (total + pageSize - 1) / pageSize;
    }

    public boolean isHasPrev() {
        return page > 1;
    }

    public boolean isHasNext() {
        return page < getTotalPages();
    }

    public int getPrevPage() {
        return Math.max(1, page - 1);
    }

    public int getNextPage() {
        return Math.min(getTotalPages(), page + 1);
    }

    public int getStartRow() {
        return total == 0 ? 0 : (page - 1) * pageSize + 1;
    }

    public int getEndRow() {
        return Math.min(page * pageSize, total);
    }
}
