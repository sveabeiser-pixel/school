(() => {
  const sampleKey = 'huehnerstall123';
  const formatTemperature = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 6 });

  document.querySelectorAll('[data-coop-api-demo]').forEach(demo => {
    const find = role => demo.querySelector(`[data-role="${role}"]`);
    const form = demo.querySelector('form');
    const key = find('key');
    const temperature = find('temperature');
    const request = find('request');
    const status = find('status');
    const message = find('message');
    const rows = find('rows');
    const latest = find('latest');
    let count = 0;

    function respond(code, description) {
      status.textContent = code;
      message.textContent = description;
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      const value = temperature.valueAsNumber;
      const authorized = key.value === sampleKey;
      const keyHeader = !key.value
        ? ''
        : `\nX-API-Key: ${authorized ? sampleKey : '[anderer Wert, ausgeblendet]'}`;
      const body = JSON.stringify({ temperature_c: value, humidity_pct: 64, light_raw: 1470 }, null, 2);
      request.textContent = `POST /api/messwerte\nContent-Type: application/json${keyHeader}\n\n${body}`;

      if (!authorized) {
        respond('401 Unauthorized', 'Der Schreibschlüssel fehlt oder ist falsch. Der Pi prüft den Messwert noch nicht.');
        return;
      }
      if (!Number.isFinite(value) || value < -40 || value > 85) {
        respond('400 Bad Request', 'Der Schlüssel stimmt, aber die Temperatur ist keine gültige Zahl von −40 bis 85 °C.');
        return;
      }
      rows.textContent = String(++count);
      latest.textContent = `${formatTemperature.format(value)} °C`;
      respond('201 Created', 'Schlüssel und Messwerte sind gültig. Ein neuer Datensatz wurde angenommen.');
    });

    form.addEventListener('reset', () => {
      count = 0;
      rows.textContent = '0';
      latest.textContent = '–';
      request.textContent = 'Noch keine Anfrage.';
      respond('Noch keine Antwort.', '');
    });
  });
})();
