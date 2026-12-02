# Docker イメージの動作確認

`.github/workflows/docker-check.yml` から実行される確認です。手元でも同じことができます。

```bash
docker build -t hisa-compress .
bash test/docker/check.sh
```

## 確かめていること

- インターネットにつながらないネットワークで起動できる（起動のたびに部品をネットから取りに行っていない）
- `fixtures/portrait.heic`（3024×4032 の HEIC）を読み込めて、幅 1600px の WebP（1600×2133）になる
- `fixtures/gps-rotated.jpg`（2000×1500、GPS 付き、「90°回して表示」の情報付き）が、縦向き（1500×2000）に直り、出力に EXIF / XMP（位置情報などのメタ情報）が残らない

## テスト用の画像

どちらも確認用に ImageMagick で作った画像で、写真ではありません。
`gps-rotated.jpg` の GPS（北緯 35°41′22″）は、確認のために付けたダミーの値です。
