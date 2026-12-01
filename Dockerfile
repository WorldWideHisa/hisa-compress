FROM denoland/deno:latest

# 必要なパッケージを一括インストール
RUN apt-get update && apt-get install -y \
    ffmpeg \
    imagemagick \
    libheif1 \
    libheif-plugin-libde265 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# キャッシュ効率化のためにdeno.jsonとimport_mapを先にコピー
COPY deno.json* .
COPY import_map.json* .
COPY deps.ts .

# キャッシュをクリア
RUN rm -rf /deno-dir/npm

# 依存関係をキャッシュ
RUN deno cache --reload --import-map=import_map.json deps.ts

# ソースコードをコピー
COPY src/ ./src/
COPY public/ ./public/

# 必要なディレクトリを作成
RUN mkdir -p uploads processed

# 必要なポートを公開
EXPOSE 8000

# アプリケーションを実行
# 依存関係はビルド時に deno cache で取得済みなので、起動のたびに取り直さない（--reload を付けない）。
# これで起動が速くなり、ネットにつながっていなくても起動できる
# --allow-ffi: npm 版の ImageScript が、画像の読み書きにネイティブのライブラリを使うため
CMD ["deno", "run", "--allow-net", "--allow-read", "--allow-write", "--allow-env", "--allow-run", "--allow-ffi", "src/main.ts"]
