#!/usr/bin/env bash
# Uploads out/hls/<version> to the film CDN bucket (infra/film-cdn.yaml) with long,
# immutable caching. Uses your own AWS credentials: AWS_PROFILE / AWS_REGION.
# Usage: ./publish.sh <stack-name>     (default: kavach-film-cdn)
set -euo pipefail
cd "$(dirname "$0")"
STACK=${1:-kavach-film-cdn}
V=$(cat out/hls/LATEST); DIR="out/hls/$V"
out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
BUCKET=$(out BucketName); BASE=$(out FilmBaseUrl)
CC="public, max-age=31536000, immutable"
put() { aws s3 cp "$DIR" "s3://$BUCKET/$V" --recursive --only-show-errors --cache-control "$CC" --exclude '*' --include "$1" --content-type "$2"; }
put '*.m4s' video/iso.segment
put '*/init_*.mp4' video/mp4
put 'film-1080p.mp4' video/mp4
put '*.m3u8' application/vnd.apple.mpegurl
put '*.vtt' 'text/vtt; charset=utf-8'
put '*.jpg' image/jpeg
echo "VITE_FILM_BASE=$BASE/$V"
