#!/bin/zsh
cd "$(dirname "$0")" || exit 1
if [[ ! -f scripts/local.mjs ]]; then
  cd .. || exit 1
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
for binary in node ffmpeg ffprobe; do
  if ! command -v "$binary" >/dev/null; then
    echo "未找到 $binary，请确认已安装 Node.js 22 和 FFmpeg。"
    exit 1
  fi
done
echo "剪辑时请保持这个窗口打开，完成后可按 Control + C 退出。"
exec node scripts/local.mjs --open
