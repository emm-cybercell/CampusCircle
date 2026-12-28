package com.campuscircle.controller;

import com.campuscircle.common.Result;
import com.campuscircle.service.FileStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
public class FileController {

    private final FileStorageService fileStorageService;

    /**
     * kind 可传 image / video / auto；不传则按扩展名自动识别。
     */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Result<FileStorageService.StoredFile> upload(@RequestPart("file") MultipartFile file,
                                                        @RequestParam(required = false) String kind) {
        return Result.ok(fileStorageService.store(file, kind));
    }
}
