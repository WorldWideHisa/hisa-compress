import { crypto, encodeHex, extname, basename } from "../../deps.ts";

/**
 * ユニークなファイル名を生成する
 * @param originalFilename 元のファイル名
 * @returns ユニークなファイル名
 */
export async function generateUniqueFilename(originalFilename: string): Promise<string> {
  // 元のファイル名から拡張子を取得
  // 拡張子とファイル名から、英数字・ハイフン・アンダースコア・ドット以外を取り除く。
  // 変換時にシェル経由でコマンドへ渡るため、記号入りのファイル名でコマンドが壊れないようにする
  const ext = extname(originalFilename).replace(/[^A-Za-z0-9.]/g, "");
  const baseName =
    basename(originalFilename, extname(originalFilename))
      .replace(/[^A-Za-z0-9_-]/g, "_")
      .slice(0, 80) || "image";
  
  // タイムスタンプを含む
  const timestamp = Date.now();
  
  // ランダムな文字列を生成
  const randomBytes = new Uint8Array(8);
  crypto.getRandomValues(randomBytes);
  const randomString = encodeHex(randomBytes);
  
  // ファイル名を組み立て
  return `${baseName}-${timestamp}-${randomString}${ext}`;
}

/**
 * ファイルサイズを人間が読みやすい形式に変換する
 * @param bytes ファイルサイズ（バイト）
 * @returns 読みやすい形式のファイルサイズ
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(2))} ${units[i]}`;
}
