"""Local camera test, accessible on the Pi or with an approved SSH tunnel."""

import io
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Condition

PAGE = b'''<!doctype html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>H&uuml;hnerstall: lokaler Kameratest</title><h1>Lokaler Kameratest</h1>
<img src="/stream.mjpg" alt="Livebild der Kamera" style="max-width:100%;height:auto"></html>'''


class Frames(io.BufferedIOBase):
    def __init__(self):
        self.condition = Condition()
        self.sequence = 0
        self.frame = b""

    def write(self, buf):
        with self.condition:
            self.frame = bytes(buf)
            self.sequence += 1
            self.condition.notify_all()
        return len(buf)

    def next(self, last):
        with self.condition:
            if not self.condition.wait_for(lambda: self.sequence != last, timeout=5):
                return last, b""
            return self.sequence, self.frame


class StreamHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(PAGE)))
            self.end_headers()
            self.wfile.write(PAGE)
        elif self.path == "/stream.mjpg":
            self.stream()
        else:
            self.send_error(404)

    def stream(self):
        sequence, frame = self.server.frames.next(0)
        if not frame:
            self.send_error(503, "No camera frame available")
            return
        self.send_response(200)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=FRAME")
        self.end_headers()
        try:
            while frame:
                self.wfile.write(b"--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: " + str(len(frame)).encode() + b"\r\n\r\n")
                self.wfile.write(frame + b"\r\n")
                sequence, frame = self.server.frames.next(sequence)
        except (ConnectionError, TimeoutError):
            pass


def main():
    from picamera2 import Picamera2
    from picamera2.encoders import MJPEGEncoder
    from picamera2.outputs import FileOutput

    with ThreadingHTTPServer(("127.0.0.1", 8001), StreamHandler) as server, Picamera2() as camera:
        camera.configure(camera.create_video_configuration(main={"size": (640, 480)}, controls={"FrameRate": 10}))
        server.frames = Frames()
        camera.start_recording(MJPEGEncoder(), FileOutput(server.frames))
        try:
            print("Lokaler Kameratest: http://127.0.0.1:8001/", flush=True)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            camera.stop_recording()


if __name__ == "__main__":
    main()
