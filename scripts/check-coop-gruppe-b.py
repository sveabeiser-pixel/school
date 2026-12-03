import http.client
import sys
import unittest
from contextlib import closing
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

MATERIAL = Path(__file__).resolve().parents[1] / "nwt" / "huehnerstall" / "material" / "gruppe-b"
sys.path.insert(0, str(MATERIAL))

from kamera_mjpeg import Frames, StreamHandler


class LocalStream(unittest.TestCase):
    def test_mjpeg_headers_and_frame_from_buffer(self):
        frame = b"\xff\xd8demo\xff\xd9"
        with ThreadingHTTPServer(("127.0.0.1", 0), StreamHandler) as server:
            server.frames = Frames()
            self.assertEqual(server.frames.write(frame), len(frame))
            self.assertEqual(server.frames.next(0), (1, frame))
            worker = Thread(target=server.serve_forever)
            worker.start()
            try:
                with closing(http.client.HTTPConnection(*server.server_address, timeout=4)) as client:
                    client.request("GET", "/")
                    with client.getresponse() as response:
                        self.assertEqual(response.status, 200)
                        self.assertIn(b'/stream.mjpg', response.read())
                    client.request("GET", "/stream.mjpg")
                    with client.getresponse() as response:
                        self.assertEqual(response.status, 200)
                        self.assertEqual(response.getheader("Content-Type"), "multipart/x-mixed-replace; boundary=FRAME")
                        part = (f"--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: {len(frame)}\r\n\r\n".encode() + frame + b"\r\n")
                        self.assertEqual(response.read(len(part)), part)
            finally:
                server.shutdown()
                worker.join()


if __name__ == "__main__":
    unittest.main()
