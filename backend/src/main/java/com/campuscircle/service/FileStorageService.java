package com.campuscircle.service;

import com.campuscircle.common.BizException;
import com.campuscircle.config.StorageProperties;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * 媒体落盘服务：校验文件头魔数、图片自动重编码剥离 EXIF/GPS 隐私与潜在脚本载荷。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FileStorageService {

    public record StoredFile(String url, String mediaType, long sizeBytes) {
    }

    private static final Set<String> IMAGE_EXT = Set.of("jpg", "jpeg", "png", "gif", "webp");
    private static final Set<String> VIDEO_EXT = Set.of("mp4", "mov", "m4v", "webm");
    private static final DateTimeFormatter DIR_FORMAT = DateTimeFormatter.ofPattern("yyyy/MM");

    private final StorageProperties properties;
    private Path root;

    @PostConstruct
    public void init() throws IOException {
        root = Paths.get(properties.root()).toAbsolutePath().normalize();
        Files.createDirectories(root);
        log.info("媒体存储目录：{}", root);
    }

    public Path getRoot() {
        return root;
    }

    public StoredFile store(MultipartFile file, String kind) {
        if (file == null || file.isEmpty()) {
            throw new BizException("请选择要上传的文件");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String ext = extension(original);
        if (ext.isEmpty()) {
            throw new BizException("无法识别文件类型");
        }
        boolean isImage = IMAGE_EXT.contains(ext);
        boolean isVideo = VIDEO_EXT.contains(ext);
        if (!isImage && !isVideo) {
            throw new BizException("仅支持 jpg/png/gif/webp 图片或 mp4/mov/webm 视频");
        }
        if (kind != null && !kind.isBlank() && !"auto".equalsIgnoreCase(kind)) {
            if ("image".equalsIgnoreCase(kind) && !isImage) {
                throw new BizException("该接口只接收图片");
            }
            if ("video".equalsIgnoreCase(kind) && !isVideo) {
                throw new BizException("该接口只接收视频");
            }
        }
        long limit = isImage ? properties.imageMaxBytes() : properties.videoMaxBytes();
        if (file.getSize() > limit) {
            throw new BizException(413, isImage ? "图片不能超过 10MB" : "视频不能超过 50MB");
        }
        verifyMagic(file, ext);

        String dir = LocalDate.now().format(DIR_FORMAT);
        String filename = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        Path targetDir = root.resolve(dir).normalize();
        if (!targetDir.startsWith(root)) {
            throw new BizException(400, "非法存储路径");
        }
        try {
            Files.createDirectories(targetDir);
            Path target = targetDir.resolve(filename).normalize();
            long writtenSize;
            if (isImage && ("jpg".equals(ext) || "jpeg".equals(ext) || "png".equals(ext))) {
                writtenSize = sanitizeAndWriteImage(file, target, ext);
            } else {
                file.transferTo(target);
                writtenSize = Files.size(target);
            }
            String url = properties.publicPrefix() + "/" + dir + "/" + filename;
            return new StoredFile(url, isImage ? "IMAGE" : "VIDEO", writtenSize);
        } catch (BizException e) {
            throw e;
        } catch (IOException e) {
            log.error("媒体落盘失败", e);
            throw new BizException(500, "文件保存失败，请稍后重试");
        }
    }

    /**
     * 通过重新绘制 BufferedImage 彻底剥离 EXIF（如 GPS 定位）及尾部附加数据。
     */
    private long sanitizeAndWriteImage(MultipartFile file, Path target, String ext) throws IOException {
        BufferedImage src;
        try (InputStream in = file.getInputStream()) {
            src = ImageIO.read(in);
        }
        if (src == null || src.getWidth() <= 0 || src.getHeight() <= 0) {
            throw new BizException("图片文件已损坏或格式无效");
        }
        if (src.getWidth() > 10_000 || src.getHeight() > 10_000) {
            throw new BizException("图片尺寸过大，请压缩后再上传");
        }
        boolean isPng = "png".equals(ext);
        BufferedImage clean = new BufferedImage(
                src.getWidth(), src.getHeight(),
                isPng ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        Graphics2D g = clean.createGraphics();
        if (!isPng) {
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, src.getWidth(), src.getHeight());
        }
        g.drawImage(src, 0, 0, null);
        g.dispose();
        String fmt = isPng ? "png" : "jpg";
        if (!ImageIO.write(clean, fmt, target.toFile())) {
            throw new BizException(500, "图片处理失败");
        }
        return Files.size(target);
    }

    private String extension(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private void verifyMagic(MultipartFile file, String ext) {
        byte[] head = new byte[12];
        try (InputStream in = file.getInputStream()) {
            int read = in.readNBytes(head, 0, head.length);
            if (!matches(head, read, ext)) {
                throw new BizException("文件内容与扩展名不符，请重新选择");
            }
        } catch (IOException e) {
            throw new BizException(500, "读取上传文件失败");
        }
    }

    private boolean matches(byte[] h, int len, String ext) {
        if (len < 4) {
            return false;
        }
        return switch (ext) {
            case "jpg", "jpeg" -> len >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF;
            case "png" -> len >= 8 && (h[0] & 0xFF) == 0x89 && (h[1] & 0xFF) == 0x50 && (h[2] & 0xFF) == 0x4E
                    && (h[3] & 0xFF) == 0x47 && (h[4] & 0xFF) == 0x0D && (h[5] & 0xFF) == 0x0A
                    && (h[6] & 0xFF) == 0x1A && (h[7] & 0xFF) == 0x0A;
            case "gif" -> (h[0] & 0xFF) == 0x47 && (h[1] & 0xFF) == 0x49 && (h[2] & 0xFF) == 0x46 && (h[3] & 0xFF) == 0x38;
            case "webp" -> len >= 12 && (h[0] & 0xFF) == 0x52 && (h[1] & 0xFF) == 0x49 && (h[2] & 0xFF) == 0x46
                    && (h[3] & 0xFF) == 0x46 && (h[8] & 0xFF) == 0x57 && (h[9] & 0xFF) == 0x45
                    && (h[10] & 0xFF) == 0x42 && (h[11] & 0xFF) == 0x50;
            case "mp4", "mov", "m4v" -> len >= 8 && (h[4] & 0xFF) == 0x66 && (h[5] & 0xFF) == 0x74
                    && (h[6] & 0xFF) == 0x79 && (h[7] & 0xFF) == 0x70;
            case "webm" -> (h[0] & 0xFF) == 0x1A && (h[1] & 0xFF) == 0x45 && (h[2] & 0xFF) == 0xDF && (h[3] & 0xFF) == 0xA3;
            default -> false;
        };
    }
}
