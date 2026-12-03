#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

constexpr bool WLAN_AKTIV = false;  // Erst ab Schritt 2 einschalten.
constexpr bool SENDEN = false;     // Erst nach dem erfolgreichen API-Test einschalten.
const char* SSID = "PROJEKTNETZ";
const char* PASSWORT = "LOKAL_EINTRAGEN";
const char* API_URL = "http://192.0.2.10:5000/api/messwerte";
const char* API_KEY = "";  // Nur lokal eintragen, wenn der Pi einen Schreibschluessel verlangt.

constexpr int DHT_PIN = 4;
constexpr int LDR_PIN = 34;  // ADC1 am klassischen ESP32.
constexpr unsigned long MESSINTERVALL_MS = 5000;
DHT dht(DHT_PIN, DHT11);
unsigned long letzteMessung = 0;
bool warVerbunden = false;

void setup() {
  Serial.begin(115200);
  dht.begin();
  analogReadResolution(12);
  if (WLAN_AKTIV) {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(SSID, PASSWORT);
  }
}

void senden(const char* json) {
  WiFiClient client;
  HTTPClient http;
  http.setConnectTimeout(1500);
  http.setTimeout(1500);
  if (!http.begin(client, API_URL)) {
    Serial.println("Fehler: API-Adresse nicht verwendbar.");
    return;
  }
  http.addHeader("Content-Type", "application/json");
  if (API_KEY[0] != '\0') http.addHeader("X-API-Key", API_KEY);
  int code = http.POST(String(json));
  if (code < 0) {
    Serial.printf("Transportfehler: %d\n", code);
  } else {
    Serial.printf("HTTP %d\n", code);
  }
  http.end();
}

void loop() {
  const bool verbunden = WLAN_AKTIV && WiFi.status() == WL_CONNECTED;
  if (verbunden && !warVerbunden) {
    Serial.print("WLAN verbunden, IP: ");
    Serial.println(WiFi.localIP());
  } else if (!verbunden && warVerbunden) {
    Serial.println("WLAN getrennt; Messung laeuft weiter.");
  }
  warVerbunden = verbunden;

  const unsigned long jetzt = millis();
  if (jetzt - letzteMessung < MESSINTERVALL_MS) return;
  letzteMessung = jetzt;
  const float temperatur = dht.readTemperature();
  const float feuchte = dht.readHumidity();
  long summe = 0;
  for (int i = 0; i < 16; ++i) summe += analogRead(LDR_PIN);
  const int licht = summe / 16;
  if (isnan(temperatur) || isnan(feuchte)) {
    Serial.printf("DHT-Lesefehler; LDR-Rohwert: %d; kein POST\n", licht);
    return;
  }

  Serial.printf("%lu ms | %.1f Grad C | %.1f %%RH | ADC %d\n", jetzt, temperatur, feuchte, licht);
  if (!SENDEN) return;
  if (!verbunden) {
    Serial.println("Kein WLAN; Messung wird nicht gesendet.");
    return;
  }
  char json[128];
  snprintf(json, sizeof(json), "{\"temperature_c\":%.1f,\"humidity_pct\":%.1f,\"light_raw\":%d}", temperatur, feuchte, licht);
  senden(json);
}
