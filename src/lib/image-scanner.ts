import { promises as fs } from "fs";
import path from "path";

const IMAGE_EXTENSIONS = new Set([
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".svg",
    ".webp",
    ".avif",
]);

// Statically anchored root so Next.js / Turbopack only traces `public/images`
const BASE_IMAGES_DIR = path.join(process.cwd(), "public", "images");

export interface ImageFile {
    path: string;
    name: string;
    folder: string;
}

export async function scanImages(relative = ""): Promise<ImageFile[]> {
    // Resolve the real root path once to guard against symlink escapes
    let resolvedRoot: string;
    try {
        resolvedRoot = await fs.realpath(BASE_IMAGES_DIR);
    } catch {
        // `public/images` does not exist
        return [];
    }

    // Build target path statically from BASE_IMAGES_DIR so Turbopack scopes tracing
    const targetDir = path.join(BASE_IMAGES_DIR, relative);

    let resolvedDir: string;
    try {
        resolvedDir = await fs.realpath(targetDir);
    } catch {
        return [];
    }

    // Guard: ensure target stays within `public/images`
    if (
        resolvedDir !== resolvedRoot &&
        !resolvedDir.startsWith(resolvedRoot + path.sep)
    ) {
        return [];
    }

    const entries = await fs.readdir(path.join(BASE_IMAGES_DIR, relative), {
        withFileTypes: true,
    });

    const images: ImageFile[] = [];

    for (const entry of entries) {
        const entryRelative = path.posix.join(relative, entry.name);
        const fullPath = path.join(BASE_IMAGES_DIR, entryRelative);

        // Guard: resolve symlinks and ensure the target is still inside the root
        let resolvedFull: string;
        try {
            resolvedFull = await fs.realpath(fullPath);
        } catch {
            continue;
        }

        if (
            resolvedFull !== resolvedRoot &&
            !resolvedFull.startsWith(resolvedRoot + path.sep)
        ) {
            continue;
        }

        if (entry.isDirectory()) {
            images.push(...(await scanImages(entryRelative)));
            continue;
        }

        const ext = path.extname(entry.name).toLowerCase();
        if (!IMAGE_EXTENSIONS.has(ext)) {
            continue;
        }

        images.push({
            path: `/images/${entryRelative.replace(/\\/g, "/")}`,
            name: entry.name,
            folder: relative || "",
        });
    }

    return images.sort((a, b) => a.path.localeCompare(b.path));
}
