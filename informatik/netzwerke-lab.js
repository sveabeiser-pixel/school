(function () {
  'use strict';

  function parseIPv4(value) {
    const parts = value.trim().split('.');
    if (parts.length !== 4 || parts.some(part => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255)) {
      return null;
    }
    return parts.map(Number);
  }

  function showSubnet() {
    const addressField = document.getElementById('net-address');
    const prefix = Number(document.getElementById('net-prefix').value);
    const address = parseIPv4(addressField.value);
    const output = document.getElementById('net-subnet-output');
    const error = document.getElementById('net-subnet-error');
    addressField.setAttribute('aria-invalid', String(address === null));
    output.hidden = address === null;
    error.hidden = address !== null;
    if (address === null) return;

    const base = address.slice(0, 3).join('.') + '.';
    const hostBits = 32 - prefix;
    const size = 2 ** hostBits;
    const last = address[3];
    const network = Math.floor(last / size) * size;
    const broadcast = network + size - 1;
    document.getElementById('net-mask').textContent = '255.255.255.' + (256 - size);
    document.getElementById('net-network').textContent = base + network;
    document.getElementById('net-hosts').textContent = base + (network + 1) + ' bis ' + base + (broadcast - 1);
    document.getElementById('net-broadcast').textContent = base + broadcast;
    document.getElementById('net-role').textContent = last === network ? 'Netz-ID' :
      last === broadcast ? 'Broadcastadresse' : 'Hostadresse';
  }

  const routes = {
    printer: {
      destination: '192.168.178.5',
      network: '192.168.178.0/24',
      devices: ['Laptop', 'Access Point', 'Switch', 'Drucker'],
      message: 'Drucker und Laptop sind im selben Subnetz. Der Druckauftrag bleibt im Heimnetz.'
    },
    internet: {
      destination: '203.0.113.20',
      network: 'außerhalb von 192.168.178.0/24',
      devices: ['Laptop', 'Access Point', 'Switch', 'Heimrouter', 'Modem', 'Router im Internet', 'Webserver'],
      message: 'Das Ziel liegt außerhalb des Heimnetzes. Das Paket geht zuerst an das Standardgateway. Das ist hier der Heimrouter unter 192.168.178.1.'
    }
  };

  function showStations(elementId, devices) {
    const steps = devices.map(name => {
      const step = document.createElement('li');
      step.textContent = name;
      return step;
    });
    document.getElementById(elementId).replaceChildren(...steps);
  }

  function showRoute() {
    const route = routes[document.getElementById('net-destination').value];
    document.getElementById('net-target').textContent = route.destination + ' · ' + route.network;
    showStations('net-route', route.devices);
    document.getElementById('net-route-note').textContent = route.message;
  }

  const projectPaths = {
    ssh: {
      devices: ['Computer als SSH-Client', 'Projektnetz', 'Raspberry Pi als SSH-Server'],
      service: 'SSH auf TCP-Port 22',
      request: 'Nach der Anmeldung sendest du über das Terminal den Befehl hostname an den Pi.',
      response: 'Der Pi führt den Befehl aus. Sein Gerätename erscheint im Terminal am Computer.'
    },
    http: {
      devices: ['ESP32 als HTTP-Client', 'Access Point und Projektnetz', 'Raspberry Pi mit HTTP-API'],
      service: 'HTTP auf TCP-Port 5000',
      request: 'Der ESP32 schickt per POST an /api/messwerte zum Beispiel den Messwert 21,4 °C.',
      response: 'Im Projekt bestätigt der Pi die Speicherung mit dem HTTP-Status 201.'
    }
  };

  function showProjectPath() {
    const selected = projectPaths[document.getElementById('net-project-task').value];
    showStations('net-project-route', selected.devices);
    document.getElementById('net-project-service').textContent = selected.service;
    document.getElementById('net-project-request').textContent = selected.request;
    document.getElementById('net-project-response').textContent = selected.response;
  }

  function mountPlan(block) {
    const template = document.getElementById(block.dataset.netPlan);
    const grid = block.querySelector('.wb-categorize-grid');
    const bank = block.querySelector('.wb-categorize-bank');
    const plan = template.content.cloneNode(true);
    const zones = [...grid.querySelectorAll('.wb-categorize-zone')];
    for (const slot of plan.querySelectorAll('[data-net-slot]')) {
      const zone = zones.find(candidate => candidate.dataset.category === slot.dataset.netSlot);
      if (zone) slot.appendChild(zone);
    }
    grid.replaceChildren(plan);
    grid.before(bank);
    block.querySelector('.wb-drop-hint').hidden = true;
  }

  document.getElementById('net-subnet-form').addEventListener('submit', event => {
    event.preventDefault();
    showSubnet();
  });
  document.getElementById('net-prefix').addEventListener('change', showSubnet);
  document.getElementById('net-destination').addEventListener('change', showRoute);
  document.getElementById('net-project-task').addEventListener('change', showProjectPath);
  showSubnet();
  showRoute();
  showProjectPath();
  document.querySelectorAll('[data-net-plan]').forEach(mountPlan);
})();
