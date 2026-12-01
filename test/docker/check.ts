/**
 * Docker イメージの中の hisa-compress に、ブログ用の変換 API（POST /api/convert）を試す。
 * test/docker/check.sh から、同じイメージの別のコンテナの中で実行される。
 *
 * 外部の部品を使わない（ネットにつながらない状態でも動く）ように、Deno の標準機能だけで書いている。
 *
 *   deno run --allow-net --allow-read --allow-write=/tmp --allow-run check.ts <サーバーの URL>
 */

const base = (Deno.args[0] ?? "http://localhost:8000").replace(/\/+$/, "");

interface Case {
  /** test/docker/ からのパス */
  file: string;
  /** 何を確かめるか */
  title: string;
  /** 変換後に期待する大きさ */
  width: number;
  height: number;
}

const cases: Case[] = [
  {
    file: "fixtures/portrait.heic",
    title: "iPhone の HEIC（3024×4032）が読めて、幅 1600px に縮む",
    width: 1600,
    height: 2133,
  },
  {
    file: "fixtures/gps-rotated.jpg",
    title:
      "GPS と「90°回して表示」の情報が付いた JPEG（2000×1500）が、縦向きに直り、GPS が消える",
    width: 1500,
    height: 2000,
  },
];

let failed = 0;

await waitForServer();
for (const c of cases) {
  console.log(`\n■ ${c.title}`);
  try {
    await check(c);
  } catch (e) {
    failed++;
    console.log(`  NG: ${e instanceof Error ? e.message : String(e)}`);
  }
}
if (failed > 0) {
  console.log(`\n${failed} 件失敗しました`);
  Deno.exit(1);
}
console.log("\nすべて OK");

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${base}/`);
      await res.body?.cancel();
      if (res.ok) {
        console.log(`サーバーの起動を確認しました（${i} 秒）`);
        return;
      }
    } catch {
      // まだ起動していない
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${base} が 60 秒たっても起動しませんでした`);
}

async function check(c: Case) {
  const input = await Deno.readFile(new URL(c.file, import.meta.url));
  const name = c.file.split("/").pop() as string;

  const form = new FormData();
  form.append("image", new File([input], name));
  form.append("format", "webp");
  form.append("maxWidth", "1600");
  form.append("quality", "80");

  const res = await fetch(`${base}/api/convert`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const output = new Uint8Array(await res.arrayBuffer());

  expect(
    res.headers.get("content-type") === "image/webp",
    `Content-Type が image/webp（実際: ${res.headers.get("content-type")}）`,
  );
  const chunks = webpChunks(output);
  expect(chunks.length > 0, "WebP として読める");
  expect(
    !chunks.includes("EXIF") && !chunks.includes("XMP "),
    `位置情報などのメタ情報（EXIF / XMP）が入っていない（チャンク: ${chunks.join(", ")}）`,
  );

  const headerSize = `${res.headers.get("x-image-width")}x${res.headers.get("x-image-height")}`;
  expect(
    headerSize === `${c.width}x${c.height}`,
    `X-Image-Width / Height が ${c.width}x${c.height}（実際: ${headerSize}）`,
  );

  // ヘッダーだけでなく、実際の画像の大きさも ImageMagick で確かめる
  const path = await Deno.makeTempFile({ suffix: ".webp" });
  await Deno.writeFile(path, output);
  const actualSize = await identify(path);
  expect(
    actualSize === `${c.width}x${c.height}`,
    `実際の画像が ${c.width}x${c.height}（実際: ${actualSize}）`,
  );
  console.log(
    `  （${input.byteLength.toLocaleString()} バイト → ${output.byteLength.toLocaleString()} バイト）`,
  );
}

function expect(ok: boolean, label: string) {
  if (!ok) throw new Error(label);
  console.log(`  OK: ${label}`);
}

/** WebP（RIFF 形式）に入っているチャンクの名前の一覧（VP8 / VP8X / EXIF / XMP など） */
function webpChunks(data: Uint8Array) {
  const text = (from: number, to: number) =>
    String.fromCharCode(...data.subarray(from, to));
  if (text(0, 4) !== "RIFF" || text(8, 12) !== "WEBP") return [];
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const names: string[] = [];
  let offset = 12;
  while (offset + 8 <= data.byteLength) {
    names.push(text(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    offset += 8 + size + (size % 2);
  }
  return names;
}

/** ImageMagick 7 は `magick identify`、6 は `identify` */
async function identify(path: string) {
  for (const [cmd, ...args] of [["magick", "identify"], ["identify"]]) {
    try {
      const { success, stdout } = await new Deno.Command(cmd, {
        args: [...args, "-format", "%wx%h", path],
        stdout: "piped",
        stderr: "null",
      }).output();
      if (success) return new TextDecoder().decode(stdout).trim();
    } catch {
      // このコマンドは無い
    }
  }
  throw new Error("ImageMagick の identify が見つかりません");
}
