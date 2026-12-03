import os
from urllib.parse import urlsplit

import requests

from messwerte import sensor_values, timestamp


def upload(local_url, public_url, token, session=requests):
    parsed = urlsplit(public_url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or len(token) < 32:
        raise ValueError("HTTPS-Upload-URL und COOP_UPLOAD_TOKEN muessen konfiguriert sein.")

    response = session.get(local_url, timeout=5, allow_redirects=False)
    if response.status_code != 200:
        raise ValueError(f"Lokale API antwortet mit HTTP {response.status_code}.")
    data = response.json()
    if data is None:
        return False
    row = sensor_values(data)
    row["received_at_utc"] = timestamp(data.get("received_at_utc"))
    response = session.post(public_url, json=row, headers={"Authorization": f"Bearer {token}"},
                            timeout=8, allow_redirects=False)
    if response.status_code != 200:
        raise ValueError(f"Upload fehlgeschlagen: HTTP {response.status_code}.")
    return True


if __name__ == "__main__":
    try:
        sent = upload(os.getenv("COOP_LOCAL_URL", "http://127.0.0.1:5000/api/aktuell"),
                      os.getenv("COOP_PUBLISH_URL", ""), os.getenv("COOP_UPLOAD_TOKEN", ""))
    except requests.RequestException:
        raise SystemExit("Netz- oder TLS-Fehler: URL, Verbindung und Zertifikat pruefen.") from None
    except ValueError as error:
        raise SystemExit(str(error)) from None
    print("Messwert veroeffentlicht." if sent else "Noch keine Messwerte zum Veröffentlichen.")
