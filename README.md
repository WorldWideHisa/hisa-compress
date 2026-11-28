# Hisa Compress - 画像圧縮ツール

すべてコーディングエージェントによる自動生成で作ってみる実験。  
Hono + TypeScript + Deno で実装された画像圧縮ツールです。このツールを使用すると、PNG、JPEG、WebP形式の画像をAVIF形式に変換・圧縮し、ダウンロードすることができます。

## 機能

- ドラッグ＆ドロップによる画像アップロード
- PNG、JPEG、WebP、HEIC（iPhone）形式の画像をサポート
- AVIF形式への変換と圧縮（HEIC は JPEG に変換）
- 圧縮済み画像のダウンロード
- ブログの管理画面などから呼ぶための変換 API（`POST /api/convert`）
- 変換時に位置情報（GPS）などのメタ情報を削除し、写真の向きを補正

## 必要条件

- Docker
- Docker Compose (オプション)

## 使用方法

### Dockerを使用した起動方法

#### 1. イメージのビルド

```bash
docker build -t hisa-compress .
```

#### 2. コンテナの起動

```bash
docker run -p 8000:8000 -v $(pwd)/uploads:/app/uploads -v $(pwd)/processed:/app/processed hisa-compress
```

これにより、http://localhost:8000 でアプリケーションにアクセスできます。

### Docker操作コマンド一覧

#### コンテナの停止

実行中のコンテナを停止するには、まずコンテナIDを確認します：

```bash
docker ps
```

次に、コンテナを停止します：

```bash
docker stop <コンテナID>
```

#### コンテナの再起動

停止したコンテナを再起動するには：

```bash
docker start <コンテナID>
```

#### コンテナの削除

不要になったコンテナを削除するには：

```bash
docker rm <コンテナID>
```

#### イメージの削除

不要になったイメージを削除するには：

```bash
docker rmi hisa-compress
```

#### ログの確認

コンテナのログを確認するには：

```bash
docker logs <コンテナID>
```

リアルタイムでログを追跡するには：

```bash
docker logs -f <コンテナID>
```

## 開発環境

### プロジェクト構造

```
/
├── Dockerfile           # Docker設定ファイル
├── deno.json            # Denoプロジェクト設定
├── import_map.json      # 依存関係マッピング
├── deps.ts              # 依存関係をまとめたファイル
├── src/                 # ソースコード
│   ├── main.ts          # エントリーポイント
│   ├── routes/          # APIルート
│   ├── services/        # ビジネスロジック
│   │   └── image.ts     # 画像処理サービス
│   └── utils/           # ユーティリティ関数
├── public/              # 静的ファイル
│   ├── index.html       # フロントエンドのHTML
│   ├── styles.css       # スタイルシート
│   └── scripts.ts       # フロントエンドのスクリプト
├── uploads/             # アップロードされた画像の一時保存場所
└── processed/           # 処理済み画像の保存場所
```

## 画像処理について

このツールでは、以下の画像処理を行います：

- AVIF形式への変換
- 適切な圧縮率での圧縮
- 元の画像のアスペクト比を維持
- Web表示に最適化された解像度調整

## 変換 API（`POST /api/convert`）

ほかのツール（ブログのローカル管理画面など）から呼ぶための窓口です。画像を受け取り、変換後の画像を**そのままレスポンスで返します**。サーバーにはファイルを残しません。

```bash
curl -F "image=@IMG_0001.HEIC" -o out.webp http://localhost:8000/api/convert
```

| フォーム項目 | 内容 | 既定値 |
| --- | --- | --- |
| `image` | 画像ファイル（PNG / JPEG / WebP / HEIC / HEIF） | 必須 |
| `format` | 出力形式 `webp` か `jpeg` | `webp` |
| `maxWidth` | 幅の上限 px（100〜4000）。小さい画像は拡大しない | `1600` |
| `quality` | 画質 1〜100 | `80` |

レスポンスヘッダー: `Content-Type`、`X-Image-Extension`（`webp` / `jpg`）、`X-Image-Width`、`X-Image-Height`、`X-Original-Size`（元のバイト数）

変換では次の処理を必ず行います。

- **位置情報などのメタ情報を削除**（`-strip`）: iPhone の写真には撮影場所の GPS 情報が入っているため、公開前に消す
- **向きの補正**（`-auto-orient`）: 縦向きで撮った写真が横倒しにならないよう、実際に回転させる
- **縮小**: 指定幅より大きいときだけ縮める

## 注意事項

- アップロードされた画像は一時的に `uploads` ディレクトリに保存されます
- 処理済みの画像は `processed` ディレクトリに保存されます
- 大きなファイルのアップロードには時間がかかる場合があります
