import { extname } from "../../deps.ts";

// ブログ用の変換で受け付ける形式
export const CONVERT_INPUT_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".heic",
  ".heif",
];

export type ConvertFormat = "webp" | "jpeg";

export interface ConvertOptions {
  format: ConvertFormat;
  /** 長辺ではなく「幅」の上限（px）。これより小さい画像は拡大しない */
  maxWidth: number;
  /** 1〜100 */
  quality: number;
}

export interface ConvertResult {
  data: Uint8Array<ArrayBuffer>;
  contentType: string;
  extension: string;
  width: number;
  height: number;
}

const CONTENT_TYPES: Record<ConvertFormat, string> = {
  webp: "image/webp",
  jpeg: "image/jpeg",
};

/** ImageMagick 7 は `magick`、Debian の 6 系は `convert` なので、使える方を探す */
let imageMagickCommand: string | undefined;
async function findImageMagick(): Promise<string> {
  if (imageMagickCommand) return imageMagickCommand;
  for (const cmd of ["magick", "convert"]) {
    try {
      const { success } = await new Deno.Command(cmd, {
        args: ["-version"],
        stdout: "null",
        stderr: "null",
      }).output();
      if (success) {
        imageMagickCommand = cmd;
        return cmd;
      }
    } catch {
      // コマンドが無い
    }
  }
  throw new Error("ImageMagick (magick / convert) が見つかりません");
}

/**
 * ブログに載せる用に画像を変換する。
 *
 * - `-auto-orient`: iPhone の縦向き写真などを、向きの情報どおりに実際に回転させる
 * - `-strip`: 撮影場所（GPS）や機種などのメタ情報を消す。公開前の位置情報漏れ対策
 * - `-resize "幅x>"`: 指定幅より大きいときだけ縮小する
 *
 * シェルを通さず引数の配列でコマンドを実行するので、ファイル名に記号が入っていても安全。
 */
export async function convertForBlog(
  input: Uint8Array,
  originalName: string,
  options: ConvertOptions,
): Promise<ConvertResult> {
  const ext = extname(originalName).toLowerCase();
  if (!CONVERT_INPUT_EXTENSIONS.includes(ext)) {
    throw new Error(`Unsupported file format: ${ext || "(なし)"}`);
  }

  const cmd = await findImageMagick();
  const dir = await Deno.makeTempDir({ prefix: "hisa-convert-" });
  try {
    const inputPath = `${dir}/input${ext}`;
    const outputExt = options.format === "jpeg" ? "jpg" : "webp";
    const outputPath = `${dir}/output.${outputExt}`;
    await Deno.writeFile(inputPath, input);

    const { success, stderr } = await new Deno.Command(cmd, {
      args: [
        inputPath,
        "-auto-orient",
        "-strip",
        "-resize",
        `${options.maxWidth}x>`,
        "-quality",
        String(options.quality),
        `${outputExt}:${outputPath}`,
      ],
      stdout: "null",
      stderr: "piped",
    }).output();
    if (!success) {
      throw new Error(
        `ImageMagick failed: ${new TextDecoder().decode(stderr).trim()}`,
      );
    }

    const size = await new Deno.Command(cmd === "magick" ? "magick" : "identify", {
      args: cmd === "magick"
        ? ["identify", "-format", "%w %h", outputPath]
        : ["-format", "%w %h", outputPath],
      stdout: "piped",
      stderr: "null",
    }).output();
    const [width, height] = new TextDecoder()
      .decode(size.stdout)
      .trim()
      .split(" ")
      .map(Number);

    return {
      data: await Deno.readFile(outputPath),
      contentType: CONTENT_TYPES[options.format],
      extension: outputExt,
      width: width || 0,
      height: height || 0,
    };
  } finally {
    await Deno.remove(dir, { recursive: true }).catch(() => {});
  }
}
