#!/usr/bin/env bash
# Packages the 4K master as adaptive HLS (CMAF fMP4, 4 s segments, aligned keyframes)
# into out/hls/<version>/: 2160p60, 1080p60, 720p60, 480p30, plus captions, a poster and
# a 1080p MP4 fallback. The version is a hash of the master, so every path is immutable.
set -euo pipefail
cd "$(dirname "$0")"
SRC=${1:-out/kavach-demo-4k.mp4}
V="v-$(shasum -a 256 "$SRC" | cut -c1-10)"
OUT="out/hls/$V"; rm -rf "$OUT"; mkdir -p "$OUT"
X264="-c:v libx264 -profile:v high -preset slow -pix_fmt yuv420p -sc_threshold 0"
ffmpeg -y -loglevel error -stats -i "$SRC" -filter_complex \
  "[0:v]split=4[a][b][c][d];[b]scale=1920:1080:flags=lanczos[b1];[c]scale=1280:720:flags=lanczos[c1];[d]fps=30,scale=854:480:flags=lanczos[d1]" \
  -map "[a]" -map 0:a -map "[b1]" -map 0:a -map "[c1]" -map 0:a -map "[d1]" -map 0:a \
  $X264 \
  -crf:v:0 21 -maxrate:v:0 16M -bufsize:v:0 32M -g:v:0 120 -keyint_min:v:0 120 \
  -crf:v:1 21 -maxrate:v:1 6M  -bufsize:v:1 12M -g:v:1 120 -keyint_min:v:1 120 \
  -crf:v:2 22 -maxrate:v:2 3M  -bufsize:v:2 6M  -g:v:2 120 -keyint_min:v:2 120 \
  -crf:v:3 23 -maxrate:v:3 1.2M -bufsize:v:3 2.4M -g:v:3 60 -keyint_min:v:3 60 \
  -c:a aac -b:a 160k -ac 2 \
  -f hls -hls_time 4 -hls_playlist_type vod -hls_segment_type fmp4 -hls_flags independent_segments \
  -hls_segment_filename "$OUT/%v/seg-%03d.m4s" -hls_fmp4_init_filename init.mp4 \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0,name:2160p v:1,a:1,name:1080p v:2,a:2,name:720p v:3,a:3,name:480p" \
  "$OUT/%v/index.m3u8"
ffmpeg -y -loglevel error -i out/kavach.srt "$OUT/captions-en.vtt"
ffmpeg -y -loglevel error -i "$SRC" -vf scale=1920:1080:flags=lanczos,fps=30 $X264 -crf 22 -maxrate 6M -bufsize 12M -c:a aac -b:a 160k -movflags +faststart "$OUT/film-1080p.mp4"
cp out/thumbnail-youtube.jpg "$OUT/poster.jpg"
echo "$V" > out/hls/LATEST
du -sh "$OUT"; echo "version $V"
