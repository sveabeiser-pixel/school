import os
import sqlite3
import sys
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

MATERIAL = Path(__file__).resolve().parents[1] / "nwt" / "huehnerstall" / "material" / "gruppe-a"
sys.path.insert(0, str(MATERIAL))

import homepage
import sensor_api
from csv_nach_sqlite import migrate
from diagramm import draw
from messwerte import FIELDS, read_csv
from veroeffentlichen import upload


class Pipeline(unittest.TestCase):
    def test_optional_api_key_gates_writes_only(self):
        with TemporaryDirectory() as temp:
            csv = Path(temp) / "test.csv"
            key_file = Path(temp) / "api.key"
            key = "ab" * 32
            with patch.dict(os.environ, COOP_DATA_FILE=str(csv), COOP_API_KEY_FILE=str(key_file)):
                with self.assertRaises(RuntimeError):
                    sensor_api.create_app()
                key_file.write_text("not-a-key\n", encoding="ascii")
                with self.assertRaises(RuntimeError):
                    sensor_api.create_app()
                key_file.write_text(key + "\n", encoding="ascii")
                client = sensor_api.create_app().test_client()

            route = "/api/messwerte"
            sample = {"temperature_c": 21.5, "humidity_pct": 64, "light_raw": 1470}
            headers = {"X-API-Key": key}
            self.assertEqual(client.post(route, json=sample).status_code, 401)
            self.assertEqual(client.post(route, data="not JSON", headers={"X-API-Key": "wrong"}).status_code, 401)
            self.assertEqual(client.post(route, data="not JSON", headers=headers).status_code, 415)
            self.assertEqual(client.post(route, json=sample | {"temperature_c": 999}, headers=headers).status_code, 400)
            self.assertFalse(csv.exists())
            self.assertEqual(client.post(route, json=sample, headers=headers).status_code, 201)
            self.assertEqual(len(read_csv(csv)), 1)
            response = client.get("/api/aktuell")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json()["temperature_c"], 21.5)
            self.assertNotIn(key.encode("ascii"), response.data)

    def test_csv_diagram_sqlite_and_publication(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            csv, database, public = (root / name for name in ("test.csv", "test.sqlite3", "live.json"))
            test_token = "x" * 32
            with patch.dict(os.environ, COOP_DATA_FILE=str(csv), COOP_PUBLIC_FILE=str(public), COOP_UPLOAD_TOKEN=test_token):
                os.environ.pop("COOP_API_KEY_FILE", None)
                local = sensor_api.create_app().test_client()
                website = homepage.create_app().test_client()
                with local.get("/") as page:
                    self.assertEqual(page.status_code, 200)
                    self.assertIn(b"./api/aktuell", page.data)
                self.assertEqual(local.get("/messwerte.py").status_code, 404)
                self.assertEqual(local.get("/api/health").get_json(), {"status": "ok"})
                self.assertEqual(local.get("/api/aktuell").get_json(), None)
                self.assertEqual(website.get("/api/aktuell").get_json(), None)
                sample = {"temperature_c": 21.5, "humidity_pct": 53.0, "light_raw": 1470}
                self.assertEqual(local.post("/api/messwerte", data="not JSON").status_code, 415)
                self.assertEqual(local.post("/api/messwerte", data="x" * 3000, content_type="application/json").status_code, 413)
                for value in (130, -1, True, "60", float("nan")):
                    self.assertEqual(local.post("/api/messwerte", json=sample | {"humidity_pct": value}).status_code, 400)
                self.assertFalse(csv.exists())
                self.assertEqual(local.post("/api/messwerte", json=sample).status_code, 201)
                self.assertEqual(local.post("/api/messwerte", json=sample | {"temperature_c": 22}).status_code, 201)
                last = local.get("/api/aktuell").get_json()
                self.assertEqual(len(read_csv(csv)), 2)
                self.assertEqual(last["temperature_c"], 22)
                self.assertEqual(set(last), set(FIELDS))
                self.assertTrue(last["received_at_utc"].endswith("+00:00"))

                png = root / "temperatur.png"
                draw(csv, png)
                self.assertEqual(png.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
                self.assertEqual(migrate(csv, database), 2)
                with self.assertRaises(FileExistsError):
                    migrate(csv, database)
                with patch.dict(os.environ, COOP_DATA_FILE=str(database)):
                    switched = sensor_api.create_app().test_client()
                self.assertEqual(switched.get("/api/aktuell").get_json(), last)
                self.assertEqual(switched.post("/api/messwerte", json=sample).status_code, 201)
                with closing(sqlite3.connect(database)) as db:
                    self.assertEqual(db.execute("SELECT COUNT(*) FROM measurements").fetchone()[0], 3)
                self.assertEqual(len(read_csv(csv)), 2)

                with website.get("/") as page:
                    self.assertIn(b"<title>", page.data)
                self.assertEqual(website.get("/sensor_api.py").status_code, 404)
                self.assertEqual(website.post("/api/publish", json=last).status_code, 401)
                self.assertEqual(website.post("/api/publish", json=sample, headers={"Authorization": f"Bearer {test_token}"}).status_code, 400)
                self.assertFalse(public.exists())

                class LocalTransport:
                    def get(self, url, **options):
                        self.response = local.get("/api/aktuell")
                        return self

                    def post(self, url, json, headers, **options):
                        self.response = website.post("/api/publish", json=json | {"private": "not for publication"}, headers=headers)
                        return self

                    @property
                    def status_code(self):
                        return self.response.status_code

                    def json(self):
                        return self.response.get_json()

                with self.assertRaises(ValueError):
                    upload("http://localhost/api/aktuell", "http://public.example/api/publish", test_token, LocalTransport())
                self.assertTrue(upload("http://localhost/api/aktuell", "https://public.example/api/publish", test_token, LocalTransport()))
                response = website.get("/api/aktuell")
                self.assertEqual(response.headers["Cache-Control"], "no-store")
                self.assertEqual(response.get_json(), last)


if __name__ == "__main__":
    unittest.main()
