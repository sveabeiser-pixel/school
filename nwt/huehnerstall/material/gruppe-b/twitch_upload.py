"""Send already encoded video and silent audio without putting the key in argv."""

import os
from pathlib import Path
import re
import sys

import av


CA_FILE = "/etc/ssl/certs/ca-certificates.crt"


def forward(source, destination, *, options=None):
    with av.open(source, format="flv") as incoming:
        with av.open(destination, mode="w", format="flv", options=options) as outgoing:
            streams = {}
            for stream in incoming.streams:
                if stream.type in ("video", "audio"):
                    if hasattr(outgoing, "add_stream_from_template"):
                        streams[stream.index] = outgoing.add_stream_from_template(stream)
                    else:  # PyAV 10, e.g. Raspberry Pi OS Bookworm
                        streams[stream.index] = outgoing.add_stream(template=stream)
            for packet in incoming.demux():
                if packet.dts is not None and packet.stream.index in streams:
                    packet.stream = streams[packet.stream.index]
                    outgoing.mux(packet)


def stream_config():
    url = os.environ.get("STREAM_URL", "").rstrip("/")
    if not re.fullmatch(r"rtmps://[a-z0-9.-]+\.live-video\.net(:[0-9]+)?/app", url):
        raise ValueError("Keine offizielle Twitch-RTMPS-Adresse.")
    credential = Path(os.environ["CREDENTIALS_DIRECTORY"]) / "twitch-key"
    key = credential.read_text(encoding="ascii").strip()
    if not key:
        raise ValueError("Leerer Twitch-Schluessel.")
    return url + "/", {
        "rtmp_app": "app",
        "rtmp_playpath": key,
        "tls_verify": "1",
        "ca_file": CA_FILE,
        "rw_timeout": "10000000",
        "flvflags": "no_duration_filesize",
    }


if __name__ == "__main__":
    try:
        destination, options = stream_config()
        # Protocol diagnostics can include the key. Use a sanitized error below.
        av.logging.set_level(av.logging.PANIC)
        forward(sys.stdin.buffer, destination, options=options)
    except (av.error.FFmpegError, OSError, KeyError, ValueError):
        print("Twitch-Upload fehlgeschlagen: RTMPS, Konfiguration und Dienst pruefen.", file=sys.stderr)
        sys.exit(1)
