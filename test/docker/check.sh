#!/usr/bin/env bash
# Docker イメージの動作確認。
#
#   1. hisa-compress を「インターネットにつながらないネットワーク」で起動する
#      （起動のたびに部品をネットから取りに行っていないことの確認）
#   2. 同じネットワークに、同じイメージでもう 1 つコンテナを立てて check.ts を実行し、
#      HEIC の読み込み・縮小・向きの補正・位置情報の削除を確かめる
#
# 使い方: docker build -t hisa-compress . のあとで bash test/docker/check.sh
set -euo pipefail

IMAGE="${IMAGE:-hisa-compress}"
NETWORK="hisa-compress-check-offline"
SERVER="hisa-compress-check"
HERE="$(cd "$(dirname "$0")" && pwd)"

cleanup() {
  docker rm -f "$SERVER" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

# --internal: このネットワークからはインターネットに出られない
docker network create --internal "$NETWORK" >/dev/null
docker run -d --name "$SERVER" --network "$NETWORK" "$IMAGE" >/dev/null

status=0
docker run --rm --network "$NETWORK" \
  -v "$HERE":/check:ro -w /check \
  --entrypoint deno "$IMAGE" \
  run --allow-net --allow-read --allow-write=/tmp --allow-run \
  check.ts "http://$SERVER:8000" || status=$?

echo
echo "---- hisa-compress のログ ----"
docker logs "$SERVER" 2>&1 | tail -n 50
exit "$status"
