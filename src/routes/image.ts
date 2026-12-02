import { Hono } from "../../deps.ts";
import { processImage } from "../services/image.ts";
import { createThumbnail } from "../services/thumbnail.ts";
import { generateUniqueFilename } from "../utils/file.ts";
import {
  CONVERT_INPUT_EXTENSIONS,
  type ConvertFormat,
  convertForBlog,
} from "../services/convert.ts";
import { extname } from "../../deps.ts";

const imageRouter = new Hono();

// 画像アップロードエンドポイント
imageRouter.post("/upload", async (c) => {
  try {
    const formData = await c.req.formData();
    const file = formData.get("image") as File;

    if (!file) {
      return c.json({ message: "No image file provided" }, 400);
    }

    // サポートされているファイル形式をチェック
    const ext = extname(file.name).toLowerCase();
    if (![".png", ".jpg", ".jpeg", ".webp", ".heic"].includes(ext)) {
      return c.json({ message: "Unsupported file format. Please upload PNG, JPEG, WebP, or HEIC images." }, 400);
    }

    // ファイル名の生成
    const uniqueFilename = await generateUniqueFilename(file.name);
    const uploadPath = `./uploads/${uniqueFilename}`;

    // ファイルの保存
    const arrayBuffer = await file.arrayBuffer();
    await Deno.writeFile(uploadPath, new Uint8Array(arrayBuffer));

    return c.json({
      message: "File uploaded successfully",
      filename: uniqueFilename,
      originalName: file.name,
      path: `/uploads/${uniqueFilename}`
    });
  } catch (error) {
    console.error("Upload error:", error);
    return c.json({ message: "Failed to upload file", error: error.message }, 500);
  }
});

// 画像処理エンドポイント
imageRouter.post("/process", async (c) => {
  try {
    const { filename } = await c.req.json();

    if (!filename) {
      return c.json({ message: "Filename is required" }, 400);
    }

    const uploadPath = `./uploads/${filename}`;

    // ファイルの存在確認
    try {
      await Deno.stat(uploadPath);
    } catch {
      return c.json({ message: "File not found" }, 404);
    }

    // 画像処理
    const result = await processImage(uploadPath, filename);

    return c.json({
      message: "Image processed successfully",
      original: {
        filename,
        path: `/uploads/${filename}`
      },
      processed: {
        filename: result.filename,
        path: `/processed/${result.filename}`
      },
      compressionRatio: result.compressionRatio
    });
  } catch (error) {
    console.error("Processing error:", error);
    return c.json({ message: "Failed to process image", error: error.message }, 500);
  }
});

// サムネイル作成エンドポイント
imageRouter.post("/thumbnail", async (c) => {
  try {
    const { filename } = await c.req.json();

    if (!filename) {
      return c.json({ message: "Filename is required" }, 400);
    }

    const uploadPath = `./uploads/${filename}`;

    // ファイルの存在確認
    try {
      await Deno.stat(uploadPath);
    } catch {
      return c.json({ message: "File not found" }, 404);
    }

    // ファイル形式をチェック
    const ext = extname(filename).toLowerCase();
    if ([".heic", ".heif"].includes(ext)) {
      return c.json({ message: "HEIC/HEIF format is not supported for thumbnail creation" }, 400);
    }

    // サムネイル作成
    const result = await createThumbnail(uploadPath, filename);

    return c.json({
      message: "Thumbnail created successfully",
      original: {
        filename,
        path: `/uploads/${filename}`
      },
      thumbnail: {
        filename: result.filename,
        path: `/processed/${result.filename}`
      }
    });
  } catch (error) {
    console.error("Thumbnail error:", error);
    return c.json({ message: "Failed to create thumbnail", error: error.message }, 500);
  }
});

// ブログ用の変換エンドポイント
// 画像を受け取り、向き補正・メタ情報（位置情報など）の削除・縮小をして、変換後の画像をそのまま返す。
// ファイルはサーバーに残さない（ブログの管理画面などから呼ばれる想定）。
//   POST /api/convert  multipart/form-data
//     image:    画像ファイル（PNG / JPEG / WebP / HEIC）
//     format:   webp（既定） | jpeg
//     maxWidth: 幅の上限 px（既定 1600、100〜4000）
//     quality:  1〜100（既定 80）
imageRouter.post("/convert", async (c) => {
  try {
    const formData = await c.req.formData();
    const file = formData.get("image");
    if (!(file instanceof File)) {
      return c.json({ message: "No image file provided" }, 400);
    }
    const ext = extname(file.name).toLowerCase();
    if (!CONVERT_INPUT_EXTENSIONS.includes(ext)) {
      return c.json({ message: `Unsupported file format: ${ext}` }, 400);
    }

    const formatParam = String(formData.get("format") ?? "webp");
    if (formatParam !== "webp" && formatParam !== "jpeg") {
      return c.json({ message: "format must be webp or jpeg" }, 400);
    }
    const maxWidth = Number(formData.get("maxWidth") ?? 1600);
    const quality = Number(formData.get("quality") ?? 80);
    if (!Number.isInteger(maxWidth) || maxWidth < 100 || maxWidth > 4000) {
      return c.json({ message: "maxWidth must be an integer between 100 and 4000" }, 400);
    }
    if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
      return c.json({ message: "quality must be an integer between 1 and 100" }, 400);
    }

    const input = new Uint8Array(await file.arrayBuffer());
    const result = await convertForBlog(input, file.name, {
      format: formatParam as ConvertFormat,
      maxWidth,
      quality,
    });

    return new Response(result.data, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "X-Image-Extension": result.extension,
        "X-Image-Width": String(result.width),
        "X-Image-Height": String(result.height),
        "X-Original-Size": String(input.byteLength),
      },
    });
  } catch (error) {
    console.error("Convert error:", error);
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ message: "Failed to convert image", error: message }, 500);
  }
});

// 処理済み画像の一覧取得
imageRouter.get("/processed", async (c) => {
  try {
    const files = [];

    for await (const entry of Deno.readDir("./processed")) {
      if (entry.isFile) {
        files.push({
          name: entry.name,
          path: `/processed/${entry.name}`
        });
      }
    }

    return c.json({ files });
  } catch (error) {
    console.error("List error:", error);
    return c.json({ message: "Failed to list processed images", error: error.message }, 500);
  }
});

export { imageRouter };
