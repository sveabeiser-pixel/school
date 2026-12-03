#!/bin/bash
set -euo pipefail
unset FFREPORT

key_file="${CREDENTIALS_DIRECTORY:?Run via huehnerstall-twitch.service}/twitch-key"
if [[ ! -s "$key_file" ]]; then
  echo 'Twitch-Schluessel fehlt.' >&2
  exit 1
fi
if [[ ! ${STREAM_URL:-} =~ ^rtmps://[a-z0-9.-]+\.live-video\.net(:[0-9]+)?/app/?$ ]]; then
  echo 'Einen offiziellen Twitch-RTMPS-Endpunkt ohne Schluessel eintragen.' >&2
  exit 1
fi

# MPEG-TS carries timestamps; FFmpeg adds synthetic silence without using a microphone.
# PyAV sends the prepared stream and reads the key inside its own process.
if ! /usr/bin/rpicam-vid -n -t 0 --codec libav --libav-format mpegts \
    --width 1280 --height 720 --framerate 30 --intra 60 --bitrate 3000000 -o - |
  /usr/bin/ffmpeg -nostdin -loglevel quiet -f mpegts -i pipe:0 \
    -f lavfi -i anullsrc=r=48000:cl=stereo \
    -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 96k -shortest \
    -f flv -flvflags no_duration_filesize pipe:1 |
  /usr/bin/python3 "$(dirname -- "$0")/twitch_upload.py"; then
  echo 'Stream abgebrochen. Kamera, FFmpeg-Version, RTMPS und Twitch-Status getrennt testen.' >&2
  exit 1
fi
