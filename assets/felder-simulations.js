(function (window, document) {
  "use strict";

  var registry = Object.create(null);
  var EPS0 = 8.854e-12;

  function register(key, initFn) {
    registry[key] = initFn;
  }

  function find(root, role) {
    return root.querySelector('[data-role="' + role + '"]');
  }

  function formatNumber(value, digits) {
    return Number(value).toLocaleString("de-DE", {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits
    });
  }

  function drawArrow(ctx, x1, y1, x2, y2, color) {
    var angle = Math.atan2(y2 - y1, x2 - x1);
    var size = 10;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  function initElectrostaticFieldLab(root) {
    if (!root || (root.dataset && root.dataset.electrostaticFieldMounted === "1")) return;

    if (!find(root, "canvas")) {
      root.innerHTML = [
        '<div class="field-sim-grid field-lab-grid">',
          '<div class="field-sim-controls">',
            '<h2>Feldanordnung bauen</h2>',
            '<div class="field-lab-tools" role="toolbar" aria-label="Werkzeug auswählen">',
              '<button class="field-lab-tool is-active" type="button" data-lab-tool="positive" title="Positive Punktladung setzen" aria-label="Positive Punktladung setzen"><span aria-hidden="true">+</span><small>Ladung</small></button>',
              '<button class="field-lab-tool" type="button" data-lab-tool="negative" title="Negative Punktladung setzen" aria-label="Negative Punktladung setzen"><span aria-hidden="true">−</span><small>Ladung</small></button>',
              '<button class="field-lab-tool" type="button" data-lab-tool="positive-plate" title="Positive Platte setzen" aria-label="Positive Platte setzen"><span aria-hidden="true">+▮</span><small>Platte</small></button>',
              '<button class="field-lab-tool" type="button" data-lab-tool="negative-plate" title="Negative Platte setzen" aria-label="Negative Platte setzen"><span aria-hidden="true">−▮</span><small>Platte</small></button>',
              '<button class="field-lab-tool" type="button" data-lab-tool="erase" title="Objekt löschen" aria-label="Objekt löschen"><span aria-hidden="true">⌫</span><small>Löschen</small></button>',
            '</div>',
            '<p class="field-lab-help">Wähle ein Werkzeug und tippe oder klicke in die Zeichenfläche. Ziehe eine vorhandene Ladung oder Platte, um sie zu verschieben.</p>',
            '<label>Ladungsstärke</label>',
            '<input data-role="charge-strength" type="range" min="1" max="5" value="2" step="0.5">',
            '<div class="field-sim-mono">|q| = <span data-role="charge-strength-value">2,0</span> relative Einheiten</div>',
            '<label>Plattenlänge</label>',
            '<input data-role="plate-length" type="range" min="100" max="340" value="260" step="10">',
            '<div class="field-sim-mono">l = <span data-role="plate-length-value">260</span> px</div>',
            '<label>Plattenrichtung</label>',
            '<select data-role="plate-orientation">',
              '<option value="vertical" selected>senkrecht</option>',
              '<option value="horizontal">waagrecht</option>',
            '</select>',
            '<div class="field-lab-switches">',
              '<label><input data-role="show-field-lines" type="checkbox" checked> Feldlinien</label>',
              '<label><input data-role="show-equipotential" type="checkbox"> Äquipotenziallinien</label>',
              '<label><input data-role="show-potential-map" type="checkbox"> Potenzialfläche färben</label>',
            '</div>',
            '<label>Voreinstellung</label>',
            '<div class="field-lab-presets">',
              '<button class="wb-btn" type="button" data-preset="single">Einzelladung</button>',
              '<button class="wb-btn" type="button" data-preset="dipole">Dipol</button>',
              '<button class="wb-btn" type="button" data-preset="capacitor">Kondensator</button>',
            '</div>',
            '<div class="wb-row field-lab-actions">',
              '<button class="wb-btn" type="button" data-role="undo" title="Letzte Änderung rückgängig machen" aria-label="Letzte Änderung rückgängig machen">↶ Rückgängig</button>',
              '<button class="wb-btn" type="button" data-role="clear">Leeren</button>',
            '</div>',
            '<div class="field-sim-note">',
              '<strong>Beobachte gezielt</strong>',
              '<p>Feldlinien zeigen von Plus nach Minus. Äquipotenziallinien schneiden Feldlinien immer senkrecht. Die Potenzialfläche zeigt positives Potenzial rot, negatives blau und den Übergang bei V = 0 hell.</p>',
            '</div>',
          '</div>',
          '<div>',
            '<div class="field-lab-legend" aria-hidden="true"><span class="field-legend-line"></span> Feldlinie <span class="potential-legend-line"></span> Äquipotenziallinie <span class="potential-color-key"></span> Potenzialfläche</div>',
            '<canvas data-role="canvas" width="980" height="560" aria-label="Interaktives elektrisches Feldlabor mit frei platzierbaren Ladungen, Kondensatorplatten, Feldlinien und Äquipotenziallinien"></canvas>',
            '<div class="field-sim-mono" data-role="readout" aria-live="polite"></div>',
          '</div>',
        '</div>'
      ].join("");
    }

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var strengthEl = find(root, "charge-strength");
    var strengthVal = find(root, "charge-strength-value");
    var plateLengthEl = find(root, "plate-length");
    var plateLengthVal = find(root, "plate-length-value");
    var orientationEl = find(root, "plate-orientation");
    var showFieldEl = find(root, "show-field-lines");
    var showEquipotentialEl = find(root, "show-equipotential");
    var showPotentialMapEl = find(root, "show-potential-map");
    var undoBtn = find(root, "undo");
    var clearBtn = find(root, "clear");
    if (!canvas || !readout || !strengthEl || !plateLengthEl || !orientationEl) return;

    root.dataset.electrostaticFieldMounted = "1";
    var ctx = canvas.getContext("2d");
    var objects = [];
    var history = [];
    var tool = "positive";
    var drag = null;
    var probe = null;
    var margin = 24;
    var potentialMapCanvas = document.createElement("canvas");
    var potentialMapSignature = "";

    function cloneObjects() {
      return objects.map(function (item) {
        var copy = {};
        Object.keys(item).forEach(function (key) { copy[key] = item[key]; });
        return copy;
      });
    }

    function remember() {
      history.push(cloneObjects());
      if (history.length > 24) history.shift();
      if (undoBtn) undoBtn.disabled = history.length === 0;
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function setPreset(name) {
      remember();
      if (name === "single") {
        objects = [{ type: "charge", x: 490, y: 280, q: 3 }];
      } else if (name === "dipole") {
        objects = [
          { type: "charge", x: 350, y: 280, q: 3 },
          { type: "charge", x: 630, y: 280, q: -3 }
        ];
      } else {
        objects = [
          { type: "plate", x: 330, y: 280, q: 2.5, length: 320, orientation: "vertical" },
          { type: "plate", x: 650, y: 280, q: -2.5, length: 320, orientation: "vertical" }
        ];
      }
      probe = null;
      draw();
    }

    function sourcePoints() {
      var result = [];
      objects.forEach(function (item, objectIndex) {
        if (item.type === "charge") {
          result.push({ x: item.x, y: item.y, q: item.q, objectIndex: objectIndex });
          return;
        }
        var samples = Math.max(7, Math.round(item.length / 18));
        for (var i = 0; i < samples; i += 1) {
          var along = samples === 1 ? 0 : (i / (samples - 1) - 0.5) * item.length;
          result.push({
            x: item.x + (item.orientation === "horizontal" ? along : 0),
            y: item.y + (item.orientation === "vertical" ? along : 0),
            q: item.q * 0.32,
            objectIndex: objectIndex
          });
        }
      });
      return result;
    }

    function fieldAt(x, y, sources) {
      var ex = 0;
      var ey = 0;
      var potential = 0;
      var softening = 15 * 15;
      sources.forEach(function (source) {
        var dx = x - source.x;
        var dy = y - source.y;
        var r2 = dx * dx + dy * dy + softening;
        var r = Math.sqrt(r2);
        var factor = source.q / (r2 * r);
        ex += factor * dx;
        ey += factor * dy;
        potential += source.q / r;
      });
      return { ex: ex, ey: ey, magnitude: Math.sqrt(ex * ex + ey * ey), potential: potential };
    }

    function nearObject(x, y, maxDistance) {
      for (var i = objects.length - 1; i >= 0; i -= 1) {
        var item = objects[i];
        if (item.type === "charge") {
          if (Math.hypot(x - item.x, y - item.y) <= maxDistance + 10) return i;
        } else {
          var dx = item.orientation === "vertical" ? Math.abs(x - item.x) : Math.max(0, Math.abs(x - item.x) - item.length / 2);
          var dy = item.orientation === "horizontal" ? Math.abs(y - item.y) : Math.max(0, Math.abs(y - item.y) - item.length / 2);
          if (Math.hypot(dx, dy) <= maxDistance) return i;
        }
      }
      return -1;
    }

    function traceLine(seedX, seedY, direction, sources) {
      var points = [{ x: seedX, y: seedY }];
      var x = seedX;
      var y = seedY;
      for (var i = 0; i < 520; i += 1) {
        var field = fieldAt(x, y, sources);
        if (field.magnitude < 1e-8) break;
        var step = 4.2;
        x += direction * field.ex / field.magnitude * step;
        y += direction * field.ey / field.magnitude * step;
        if (x < margin || x > canvas.width - margin || y < margin || y > canvas.height - margin) break;
        points.push({ x: x, y: y });
        if (i > 6 && nearObject(x, y, 11) >= 0) break;
      }
      if (direction < 0) points.reverse();
      return points;
    }

    function fieldSeeds() {
      var sourceSeeds = [];
      var sinkSeeds = [];
      objects.forEach(function (item) {
        var direction = item.q > 0 ? 1 : -1;
        var target = direction > 0 ? sourceSeeds : sinkSeeds;
        if (item.type === "charge") {
          var count = Math.min(20, 8 + Math.round(Math.abs(item.q) * 2));
          for (var i = 0; i < count; i += 1) {
            var angle = i / count * Math.PI * 2;
            target.push({ x: item.x + Math.cos(angle) * 20, y: item.y + Math.sin(angle) * 20, direction: direction });
          }
        } else {
          var countPlate = Math.max(7, Math.round(item.length / 34));
          for (var p = 0; p < countPlate; p += 1) {
            var along = (p / Math.max(1, countPlate - 1) - 0.5) * item.length * 0.9;
            [-1, 1].forEach(function (side) {
              target.push({
                x: item.x + (item.orientation === "horizontal" ? along : side * 11),
                y: item.y + (item.orientation === "vertical" ? along : side * 11),
                direction: direction
              });
            });
          }
        }
      });
      return sourceSeeds.concat(sinkSeeds);
    }

    function drawFieldLines(sources) {
      var occupied = Object.create(null);
      var cellSize = 9;

      function cell(point) {
        return { x: Math.floor(point.x / cellSize), y: Math.floor(point.y / cellSize) };
      }

      function overlapRatio(points) {
        var start = Math.floor(points.length * 0.12);
        var end = Math.ceil(points.length * 0.88);
        var checked = 0;
        var overlaps = 0;
        for (var i = start; i < end; i += 3) {
          var current = cell(points[i]);
          var found = false;
          for (var ox = -1; ox <= 1 && !found; ox += 1) {
            for (var oy = -1; oy <= 1; oy += 1) {
              if (occupied[(current.x + ox) + ":" + (current.y + oy)]) {
                found = true;
                break;
              }
            }
          }
          checked += 1;
          if (found) overlaps += 1;
        }
        return checked ? overlaps / checked : 0;
      }

      function rememberLine(points) {
        var start = Math.floor(points.length * 0.1);
        var end = Math.ceil(points.length * 0.9);
        for (var i = start; i < end; i += 2) {
          var current = cell(points[i]);
          occupied[current.x + ":" + current.y] = true;
        }
      }

      ctx.save();
      ctx.strokeStyle = "rgba(13,116,144,.72)";
      ctx.fillStyle = "#0e7490";
      ctx.lineWidth = 1.7;
      fieldSeeds().forEach(function (seed) {
        var points = traceLine(seed.x, seed.y, seed.direction, sources);
        var showArrow = true;
        if (points.length < 6) return;
        if (seed.direction < 0) {
          var startObject = nearObject(points[0].x, points[0].y, 16);
          var startsAtPositive = startObject >= 0 && objects[startObject].q > 0;
          if (overlapRatio(points) > 0.55) return;
          showArrow = !startsAtPositive;
        }
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (var i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
        ctx.stroke();
        var arrowIndex = Math.min(points.length - 2, Math.max(2, Math.floor(points.length * 0.58)));
        var a = points[Math.max(0, arrowIndex - 2)];
        var b = points[arrowIndex];
        if (showArrow) drawArrow(ctx, a.x, a.y, b.x, b.y, "#0e7490");
        rememberLine(points);
      });
      ctx.restore();
    }

    function potentialScale(sources) {
      var values = [];
      var columns = 32;
      var rows = 18;
      for (var y = 0; y <= rows; y += 1) {
        for (var x = 0; x <= columns; x += 1) {
          var px = (x + 0.5) * canvas.width / (columns + 1);
          var py = (y + 0.5) * canvas.height / (rows + 1);
          if (nearObject(px, py, 24) < 0) values.push(Math.abs(fieldAt(px, py, sources).potential));
        }
      }
      values.sort(function (a, b) { return a - b; });
      return values[Math.floor(values.length * 0.86)] || 0.02;
    }

    function drawPotentialMap(sources) {
      var width = 196;
      var height = 112;
      var signature = objects.map(function (item) {
        return [item.type, Math.round(item.x * 10), Math.round(item.y * 10), item.q, item.length || 0, item.orientation || ""].join(":");
      }).join("|");

      if (signature !== potentialMapSignature) {
        potentialMapCanvas.width = width;
        potentialMapCanvas.height = height;
        var mapCtx = potentialMapCanvas.getContext("2d");
        var image = mapCtx.createImageData(width, height);
        var scale = potentialScale(sources);

        for (var y = 0; y < height; y += 1) {
          for (var x = 0; x < width; x += 1) {
            var potential = fieldAt((x + 0.5) * canvas.width / width, (y + 0.5) * canvas.height / height, sources).potential;
            var normalized = Math.tanh(potential / Math.max(1e-9, scale * 0.72));
            var intensity = Math.pow(Math.abs(normalized), 0.72);
            var neutral = { r: 248, g: 250, b: 252 };
            var target = normalized >= 0 ? { r: 248, g: 113, b: 113 } : { r: 96, g: 165, b: 250 };
            var index = (y * width + x) * 4;
            image.data[index] = Math.round(neutral.r + (target.r - neutral.r) * intensity);
            image.data[index + 1] = Math.round(neutral.g + (target.g - neutral.g) * intensity);
            image.data[index + 2] = Math.round(neutral.b + (target.b - neutral.b) * intensity);
            image.data[index + 3] = 255;
          }
        }
        mapCtx.putImageData(image, 0, 0);
        potentialMapSignature = signature;
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.74;
      ctx.drawImage(potentialMapCanvas, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    function crossing(a, b, level) {
      if ((a.value < level && b.value < level) || (a.value > level && b.value > level) || a.value === b.value) return null;
      var t = (level - a.value) / (b.value - a.value);
      if (t < 0 || t > 1) return null;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }

    function drawEquipotentials(sources) {
      var cols = 52;
      var rows = 30;
      var dx = canvas.width / cols;
      var dy = canvas.height / rows;
      var grid = [];
      var absValues = [];
      for (var gy = 0; gy <= rows; gy += 1) {
        grid[gy] = [];
        for (var gx = 0; gx <= cols; gx += 1) {
          var px = gx * dx;
          var py = gy * dy;
          var value = fieldAt(px, py, sources).potential;
          grid[gy][gx] = value;
          if (nearObject(px, py, 18) < 0) absValues.push(Math.abs(value));
        }
      }
      absValues.sort(function (a, b) { return a - b; });
      var scale = absValues[Math.floor(absValues.length * 0.88)] || 0.02;
      var levels = [-0.9, -0.6, -0.35, -0.18, 0, 0.18, 0.35, 0.6, 0.9].map(function (factor) { return factor * scale; });
      levels.forEach(function (level) {
        ctx.save();
        ctx.strokeStyle = level > 1e-9 ? "rgba(220,38,38,.62)" : (level < -1e-9 ? "rgba(37,99,235,.62)" : "rgba(71,85,105,.72)");
        ctx.lineWidth = Math.abs(level) < 1e-9 ? 2.1 : 1.35;
        ctx.setLineDash([7, 5]);
        for (var y = 0; y < rows; y += 1) {
          for (var x = 0; x < cols; x += 1) {
            var p0 = { x: x * dx, y: y * dy, value: grid[y][x] };
            var p1 = { x: (x + 1) * dx, y: y * dy, value: grid[y][x + 1] };
            var p2 = { x: (x + 1) * dx, y: (y + 1) * dy, value: grid[y + 1][x + 1] };
            var p3 = { x: x * dx, y: (y + 1) * dy, value: grid[y + 1][x] };
            var hits = [crossing(p0, p1, level), crossing(p1, p2, level), crossing(p2, p3, level), crossing(p3, p0, level)].filter(Boolean);
            if (hits.length === 2) {
              ctx.beginPath();
              ctx.moveTo(hits[0].x, hits[0].y);
              ctx.lineTo(hits[1].x, hits[1].y);
              ctx.stroke();
            } else if (hits.length === 4) {
              ctx.beginPath();
              ctx.moveTo(hits[0].x, hits[0].y);
              ctx.lineTo(hits[1].x, hits[1].y);
              ctx.moveTo(hits[2].x, hits[2].y);
              ctx.lineTo(hits[3].x, hits[3].y);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      });
    }

    function drawGrid(sources) {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (sources.length && showPotentialMapEl && showPotentialMapEl.checked) drawPotentialMap(sources);
      ctx.strokeStyle = "rgba(148,163,184,.18)";
      ctx.lineWidth = 1;
      for (var x = 20; x < canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (var y = 20; y < canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }
      ctx.fillStyle = "#334155";
      ctx.font = "700 18px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Elektrisches Feldlabor", 20, 30);
    }

    function drawChargeLabel(item, positive, preferredX, preferredY) {
      var chargeLabel = "q = " + (positive ? "+" : "−") + formatNumber(Math.abs(item.q), 1) + " rel.";
      ctx.save();
      ctx.font = "700 13px system-ui, sans-serif";
      var labelWidth = ctx.measureText(chargeLabel).width + 12;
      var labelX = clamp(preferredX, labelWidth / 2 + 4, canvas.width - labelWidth / 2 - 4);
      var labelY = clamp(preferredY, 14, canvas.height - 14);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.fillRect(labelX - labelWidth / 2, labelY - 10, labelWidth, 20);
      ctx.strokeStyle = positive ? "rgba(220,38,38,.55)" : "rgba(37,99,235,.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(labelX - labelWidth / 2, labelY - 10, labelWidth, 20);
      ctx.fillStyle = positive ? "#991b1b" : "#1d4ed8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chargeLabel, labelX, labelY);
      ctx.restore();
    }

    function drawObjects() {
      objects.forEach(function (item) {
        var positive = item.q > 0;
        var color = positive ? "#dc2626" : "#2563eb";
        if (item.type === "charge") {
          ctx.beginPath();
          ctx.arc(item.x, item.y, 17, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.font = "800 23px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(positive ? "+" : "−", item.x, item.y - 1);
          drawChargeLabel(item, positive, item.x, item.y > canvas.height - 52 ? item.y - 31 : item.y + 31);
        } else {
          ctx.strokeStyle = color;
          ctx.lineWidth = 12;
          ctx.lineCap = "round";
          ctx.beginPath();
          if (item.orientation === "vertical") {
            ctx.moveTo(item.x, item.y - item.length / 2);
            ctx.lineTo(item.x, item.y + item.length / 2);
          } else {
            ctx.moveTo(item.x - item.length / 2, item.y);
            ctx.lineTo(item.x + item.length / 2, item.y);
          }
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.font = "800 17px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          var marks = Math.max(3, Math.floor(item.length / 55));
          for (var i = 0; i < marks; i += 1) {
            var along = (i / Math.max(1, marks - 1) - 0.5) * item.length * 0.82;
            ctx.fillText(positive ? "+" : "−", item.x + (item.orientation === "horizontal" ? along : 0), item.y + (item.orientation === "vertical" ? along : 0));
          }
          if (item.orientation === "vertical") {
            drawChargeLabel(item, positive, item.x + (item.x < canvas.width / 2 ? -62 : 62), item.y);
          } else {
            drawChargeLabel(item, positive, item.x, item.y + (item.y < canvas.height / 2 ? -25 : 25));
          }
        }
      });
    }

    function drawProbe(sources) {
      if (!probe || objects.length === 0) return;
      var field = fieldAt(probe.x, probe.y, sources);
      if (field.magnitude < 1e-9) return;
      var length = 42;
      drawArrow(ctx, probe.x, probe.y, probe.x + field.ex / field.magnitude * length, probe.y + field.ey / field.magnitude * length, "#7c3aed");
      ctx.beginPath();
      ctx.arc(probe.x, probe.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#7c3aed";
      ctx.fill();
    }

    function updateReadout(sources) {
      var charges = objects.filter(function (item) { return item.type === "charge"; }).length;
      var plates = objects.length - charges;
      var text = charges + " Punktladung" + (charges === 1 ? "" : "en") + ", " + plates + " Platte" + (plates === 1 ? "" : "n") + ".";
      if (probe && sources.length) {
        var field = fieldAt(probe.x, probe.y, sources);
        text += "\nVioletter Pfeil: Feldrichtung am Zeiger. Relative Feldstärke: " + formatNumber(field.magnitude * 100000, 2) + "; Potenzial: " + formatNumber(field.potential * 100, 2) + ".";
      } else {
        text += "\nBewege den Zeiger über die Fläche, um die lokale Feldrichtung anzuzeigen.";
      }
      readout.textContent = text;
    }

    function draw() {
      if (strengthVal) strengthVal.textContent = formatNumber(Number(strengthEl.value), 1);
      if (plateLengthVal) plateLengthVal.textContent = formatNumber(Number(plateLengthEl.value), 0);
      var sources = sourcePoints();
      drawGrid(sources);
      if (sources.length && showEquipotentialEl && showEquipotentialEl.checked) drawEquipotentials(sources);
      if (sources.length && (!showFieldEl || showFieldEl.checked)) drawFieldLines(sources);
      drawObjects();
      drawProbe(sources);
      updateReadout(sources);
    }

    function canvasPoint(event) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: clamp((event.clientX - rect.left) * canvas.width / rect.width, margin, canvas.width - margin),
        y: clamp((event.clientY - rect.top) * canvas.height / rect.height, margin, canvas.height - margin)
      };
    }

    function setTool(nextTool) {
      tool = nextTool;
      Array.prototype.forEach.call(root.querySelectorAll("[data-lab-tool]"), function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-lab-tool") === tool);
      });
      canvas.style.cursor = tool === "erase" ? "not-allowed" : "crosshair";
    }

    Array.prototype.forEach.call(root.querySelectorAll("[data-lab-tool]"), function (button) {
      button.addEventListener("click", function () { setTool(button.getAttribute("data-lab-tool")); });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-preset]"), function (button) {
      button.addEventListener("click", function () { setPreset(button.getAttribute("data-preset")); });
    });
    [strengthEl, plateLengthEl].forEach(function (control) { control.addEventListener("input", draw); });
    if (showFieldEl) showFieldEl.addEventListener("change", draw);
    if (showEquipotentialEl) showEquipotentialEl.addEventListener("change", draw);
    if (showPotentialMapEl) showPotentialMapEl.addEventListener("change", draw);

    canvas.addEventListener("pointerdown", function (event) {
      var point = canvasPoint(event);
      var index = nearObject(point.x, point.y, 14);
      if (tool === "erase") {
        if (index >= 0) {
          remember();
          objects.splice(index, 1);
          draw();
        }
        return;
      }
      if (index >= 0) {
        remember();
        drag = { index: index, dx: point.x - objects[index].x, dy: point.y - objects[index].y };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (objects.length >= 18) {
        readout.textContent = "Maximal 18 Objekte. Lösche zuerst eine Ladung oder Platte.";
        return;
      }
      remember();
      var magnitude = Number(strengthEl.value);
      if (tool === "positive" || tool === "negative") {
        objects.push({ type: "charge", x: point.x, y: point.y, q: (tool === "positive" ? 1 : -1) * magnitude });
      } else {
        var length = Number(plateLengthEl.value);
        var orientation = orientationEl.value;
        var half = length / 2;
        var x = orientation === "horizontal" ? clamp(point.x, margin + half, canvas.width - margin - half) : point.x;
        var y = orientation === "vertical" ? clamp(point.y, margin + half, canvas.height - margin - half) : point.y;
        objects.push({ type: "plate", x: x, y: y, q: (tool === "positive-plate" ? 1 : -1) * magnitude, length: length, orientation: orientation });
      }
      draw();
    });

    canvas.addEventListener("pointermove", function (event) {
      var point = canvasPoint(event);
      probe = point;
      if (drag && objects[drag.index]) {
        var item = objects[drag.index];
        var half = item.type === "plate" ? item.length / 2 : 18;
        item.x = clamp(point.x - drag.dx, item.type === "plate" && item.orientation === "horizontal" ? margin + half : margin, item.type === "plate" && item.orientation === "horizontal" ? canvas.width - margin - half : canvas.width - margin);
        item.y = clamp(point.y - drag.dy, item.type === "plate" && item.orientation === "vertical" ? margin + half : margin, item.type === "plate" && item.orientation === "vertical" ? canvas.height - margin - half : canvas.height - margin);
      }
      draw();
    });

    function endDrag(event) {
      if (drag && canvas.hasPointerCapture && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      drag = null;
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("pointerleave", function () { if (!drag) { probe = null; draw(); } });

    if (undoBtn) undoBtn.addEventListener("click", function () {
      if (!history.length) return;
      objects = history.pop();
      undoBtn.disabled = history.length === 0;
      draw();
    });
    if (clearBtn) clearBtn.addEventListener("click", function () {
      if (!objects.length) return;
      remember();
      objects = [];
      probe = null;
      draw();
    });

    if (showEquipotentialEl && root.getAttribute("data-show-equipotential") === "true") showEquipotentialEl.checked = true;
    if (showPotentialMapEl && root.getAttribute("data-show-potential-map") === "true") showPotentialMapEl.checked = true;
    setTool("positive");
    setPreset(root.getAttribute("data-initial-preset") || "dipole");
    history = [];
    if (undoBtn) undoBtn.disabled = true;
    draw();
  }

  function initCapacitorSim(root) {
    if (!root || (root.dataset && root.dataset.fieldCapacitorMounted === "1")) return;

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var voltageEl = find(root, "voltage");
    var distanceEl = find(root, "distance");
    var areaEl = find(root, "area");
    var epsEl = find(root, "epsilon");
    var sourceEl = find(root, "source-connected");
    var voltageVal = find(root, "voltage-value");
    var distanceVal = find(root, "distance-value");
    var areaVal = find(root, "area-value");
    var epsVal = find(root, "epsilon-value");
    var resetBtn = find(root, "reset");
    if (!canvas || !readout || !voltageEl || !distanceEl || !areaEl || !epsEl) return;

    root.dataset.fieldCapacitorMounted = "1";
    var ctx = canvas.getContext("2d");
    var frozenQ = null;
    var status = document.createElement("p");
    status.className = "capacitor-status";
    status.setAttribute("data-role", "source-status");
    status.setAttribute("aria-live", "polite");
    canvas.parentNode.insertBefore(status, canvas);
    var meters = document.createElement("div");
    meters.className = "capacitor-meters";
    meters.setAttribute("aria-label", "Messwerte am Kondensator");
    meters.innerHTML = [
      '<div class="capacitor-meter"><span>Kapazität C</span><output data-role="capacitance-output"></output><small>C = ε₀ · εᵣ · A / d</small></div>',
      '<div class="capacitor-meter"><span>Plattenladung |Q|</span><output data-role="charge-output"></output><small>eine Platte +Q, die andere −Q</small></div>',
      '<div class="capacitor-meter"><span>Gespeicherte Energie W</span><output data-role="energy-output"></output><small>W = ½ C U² = Q² / (2C)</small></div>',
      '<div class="capacitor-meter capacitor-meter-secondary"><span>Kondensatorspannung U</span><output data-role="capacitor-voltage-output"></output><small>U = E · d</small></div>',
      '<div class="capacitor-meter capacitor-meter-secondary"><span>Feldstärke E</span><output data-role="field-output"></output><small>E = U / d</small></div>'
    ].join("");
    canvas.parentNode.insertBefore(meters, canvas.nextSibling);
    var capacitanceOutput = find(root, "capacitance-output");
    var chargeOutput = find(root, "charge-output");
    var energyOutput = find(root, "energy-output");
    var capacitorVoltageOutput = find(root, "capacitor-voltage-output");
    var fieldOutput = find(root, "field-output");
    var sourceButton = find(root, "source-toggle");

    function capacitance(d, A, epsr) {
      return EPS0 * epsr * A / d;
    }

    function values() {
      var sourceConnected = !sourceEl || sourceEl.checked;
      var sourceU = Number(voltageEl.value) * 1000;
      var d = Number(distanceEl.value) / 100;
      var A = Number(areaEl.value) / 10000;
      var epsr = Number(epsEl.value);
      var C = capacitance(d, A, epsr);
      if (frozenQ === null) frozenQ = C * sourceU;
      var Q = sourceConnected ? C * sourceU : frozenQ;
      var U = sourceConnected ? sourceU : Q / C;
      var E = U / d;
      var sigma = Q / A;
      if (sourceConnected) frozenQ = Q;
      return { U: U, sourceU: sourceU, d: d, A: A, epsr: epsr, E: E, C: C, Q: Q, sigma: sigma, energy: 0.5 * C * U * U, sourceConnected: sourceConnected };
    }

    function syncLabels(v) {
      if (voltageVal) voltageVal.textContent = formatNumber(v.sourceU / 1000, 1);
      if (distanceVal) distanceVal.textContent = formatNumber(v.d * 100, 1);
      if (areaVal) areaVal.textContent = formatNumber(v.A * 10000, 0);
      if (epsVal) epsVal.textContent = formatNumber(v.epsr, 1);
      voltageEl.disabled = !v.sourceConnected;
      voltageEl.title = v.sourceConnected ? "" : "Die Spannungsquelle ist getrennt. Die Ladung Q bleibt konstant.";
      if (sourceButton) {
        sourceButton.textContent = v.sourceConnected ? "Spannungsquelle abtrennen" : "Spannungsquelle anschließen";
        sourceButton.setAttribute("aria-pressed", String(v.sourceConnected));
      }
      status.textContent = v.sourceConnected
        ? "Quelle angeschlossen · Spannung U bleibt konstant"
        : "Quelle getrennt · Plattenladung Q bleibt konstant";
      status.classList.toggle("is-disconnected", !v.sourceConnected);
      function meter(output, value, scale, unit) {
        output.textContent = formatNumber(value * scale, 2) + " " + unit;
        output.dataset.siValue = String(value);
      }
      meter(capacitanceOutput, v.C, 1e12, "pF");
      meter(chargeOutput, Math.abs(v.Q), 1e9, "nC");
      meter(energyOutput, v.energy, 1e6, "µJ");
      meter(capacitorVoltageOutput, v.U, 1e-3, "kV");
      meter(fieldOutput, v.E, 1e-3, "kV/m");
    }

    function plusMinus(ctx, text, x, y, color, size) {
      ctx.fillStyle = color;
      ctx.font = "700 " + size + "px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x, y);
    }

    function draw() {
      var v = values();
      syncLabels(v);

      var W = canvas.width;
      var H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      // Schematic perspective: both plate side lengths scale with sqrt(A).
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 24px system-ui, sans-serif";
      ctx.fillText("Kondensator-Labor", 28, 42);
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillStyle = "#475569";
      ctx.fillText("Platten verschieben und Messwerte vergleichen", 28, 70);

      var sideScale = Math.sqrt(v.A / 0.02);
      var plateWidth = 310 * sideScale;
      var depthX = 52 * sideScale;
      var depthY = 40 * sideScale;
      var centerX = 600;
      var left = centerX - plateWidth / 2;
      var topY = 185;
      var gap = 110 + (v.d - 0.01) / 0.09 * 145;
      var bottomY = topY + gap;
      var charged = Math.abs(v.Q) > 1e-20;

      // Leads have visible gaps at BOTH source terminals when disconnected.
      function lead(y, terminalY, wireY) {
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 4;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(108, terminalY);
        ctx.lineTo(108, wireY);
        ctx.lineTo(255, wireY);
        ctx.moveTo(315, wireY);
        ctx.lineTo(330, wireY);
        ctx.lineTo(330, y);
        ctx.lineTo(left + 16, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(255, wireY);
        ctx.lineTo(315, v.sourceConnected ? wireY : wireY - 26);
        ctx.stroke();
        [255, 315].forEach(function (x) {
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath(); ctx.arc(x, wireY, 5, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        });
      }
      lead(topY, 240, 120);
      lead(bottomY, 350, 460);
      ctx.fillStyle = "#e2e8f0";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 3;
      ctx.fillRect(64, 240, 88, 110);
      ctx.strokeRect(64, 240, 88, 110);
      plusMinus(ctx, "+", 108, 260, "#b91c1c", 28);
      plusMinus(ctx, "−", 108, 331, "#1d4ed8", 28);
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(formatNumber(v.sourceU / 1000, 1) + " kV", 108, 298);
      ctx.fillText("Spannungsquelle", 119, 480);
      ctx.font = "15px system-ui, sans-serif";
      ctx.fillText(v.sourceConnected ? "verbunden" : "beidseitig getrennt", 119, 505);

      if (v.epsr > 1.05) {
        ctx.fillStyle = "rgba(245,158,11,.14)";
        ctx.fillRect(left + depthX, topY + 12, plateWidth - depthX, gap - depthY - 24);
      }
      function plate(y, color) {
        ctx.fillStyle = color;
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + depthX, y - depthY);
        ctx.lineTo(left + plateWidth + depthX, y - depthY);
        ctx.lineTo(left + plateWidth, y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(left, y, plateWidth, 8);
      }
      plate(bottomY, charged ? "#dbeafe" : "#e2e8f0");

      // Symbol density is qualitative and capped; readouts give exact values.
      if (charged) {
        var columns = Math.max(2, Math.min(12, Math.round(2 + Math.log2(1 + Math.abs(v.Q) / 1e-9) * 1.4)));
        for (var row = 0; row < 2; row++) {
          for (var column = 0; column < columns; column++) {
            var fraction = (column + 0.5) / columns;
            var back = (row + 0.5) / 2;
            plusMinus(ctx, "−", left + fraction * plateWidth + back * depthX, bottomY - back * depthY - 1, "#1d4ed8", 21);
          }
        }
        var arrowCount = Math.max(2, Math.min(20, Math.round(plateWidth / 310 * v.E / 12000)));
        for (var j = 0; j < arrowCount; j++) {
          var arrowX = left + depthX + (j + 0.5) / arrowCount * (plateWidth - depthX);
          drawArrow(ctx, arrowX, topY + 20, arrowX, bottomY - depthY - 15, "rgba(14,116,144,.7)");
        }
      }
      plate(topY, charged ? "#fee2e2" : "#e2e8f0");
      if (charged) {
        for (var r = 0; r < 2; r++) {
          for (var c = 0; c < columns; c++) {
            plusMinus(ctx, "+", left + (c + 0.5) / columns * plateWidth + (r + 0.5) / 2 * depthX, topY - (r + 0.5) / 2 * depthY - 1, "#b91c1c", 21);
          }
        }
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 17px system-ui, sans-serif";
      ctx.fillText("+Q", left + plateWidth + depthX + 12, topY - 10);
      ctx.fillText("−Q", left + plateWidth + depthX + 12, bottomY + 28);
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillText("A = " + formatNumber(v.A * 10000, 0) + " cm²", left + 50, topY - depthY - 15);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      var rulerX = left + plateWidth + depthX + 35;
      ctx.beginPath(); ctx.moveTo(rulerX, topY + 8); ctx.lineTo(rulerX, bottomY);
      ctx.moveTo(rulerX - 7, topY + 8); ctx.lineTo(rulerX + 7, topY + 8);
      ctx.moveTo(rulerX - 7, bottomY); ctx.lineTo(rulerX + 7, bottomY); ctx.stroke();
      ctx.save(); ctx.translate(rulerX + 23, (topY + bottomY) / 2); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center"; ctx.fillText("d = " + formatNumber(v.d * 100, 1) + " cm", 0, 0); ctx.restore();
      ctx.fillStyle = "#475569";
      ctx.font = "15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("εᵣ = " + formatNumber(v.epsr, 1) + (v.epsr > 1.05 ? " · Dielektrikum" : " · Luft / Vakuum"), 615, 490);
      ctx.fillText("Darstellung schematisch · Zeichen und Feldlinien qualitativ", 615, 518);

      readout.textContent =
        (v.sourceConnected ? "Spannungsquelle angeschlossen: U vorgegeben, Q verändert sich.\n" : "Spannungsquelle getrennt: Q bleibt konstant, U = Q/C verändert sich.\n") +
        "U = " + formatNumber(v.U / 1000, 2) + " kV\n" +
        "d = " + formatNumber(v.d * 100, 1) + " cm, A = " + formatNumber(v.A * 10000, 0) + " cm², εr = " + formatNumber(v.epsr, 1) + "\n" +
        "E = U/d = " + formatNumber(v.E / 1000, 1) + " kV/m\n" +
        "C = ε0·εr·A/d = " + formatNumber(v.C * 1e12, 2) + " pF\n" +
        "Q = C·U = " + formatNumber(v.Q * 1e9, 2) + " nC\n" +
        "W = ½·C·U² = " + formatNumber(v.energy * 1e6, 2) + " µJ\n" +
        "σ = Q/A = " + formatNumber(v.sigma * 1e9, 2) + " nC/m²";
    }

    function reset() {
      voltageEl.value = "2.0";
      distanceEl.value = "4.0";
      areaEl.value = "200";
      epsEl.value = "1.0";
      if (sourceEl) sourceEl.checked = true;
      frozenQ = null;
      draw();
    }

    [voltageEl, distanceEl, areaEl, epsEl].forEach(function (el) {
      el.addEventListener("input", draw);
    });
    if (sourceEl) {
      sourceEl.addEventListener("change", function () {
        var v = values();
        if (!sourceEl.checked) frozenQ = v.Q;
        draw();
      });
    }
    if (sourceButton && sourceEl) sourceButton.addEventListener("click", function () {
      sourceEl.checked = !sourceEl.checked;
      sourceEl.dispatchEvent(new Event("change", { bubbles: true }));
    });
    if (resetBtn) resetBtn.addEventListener("click", reset);
    draw();
  }

  function initRCCircuitSim(root) {
    if (!root || root.dataset.rcMounted === "1") return;
    root.dataset.rcMounted = "1";
    var controls = [
      ["resistance", "Widerstand R in kΩ", 1, 100, 1, 10],
      ["capacitance", "Kapazität C in µF", 10, 1000, 10, 100],
      ["voltage", "Quellspannung U₀ in V", 1, 24, 1, 12]
    ];
    root.innerHTML = '<div class="rc-parameters">' + controls.map(function (p) {
      return '<div class="rc-parameter"><span>' + p[1] + '</span><input type="range" data-role="' + p[0] + '" min="' + p[2] + '" max="' + p[3] + '" step="' + p[4] + '" value="' + p[5] + '" aria-label="' + p[1] + '"><input type="number" data-role="' + p[0] + '-number" min="' + p[2] + '" max="' + p[3] + '" step="' + p[4] + '" value="' + p[5] + '" aria-label="' + p[1] + ' als Zahl"></div>';
    }).join('') + '</div><div class="rc-toolbar">' +
      '<label>Versuch<select data-role="mode"><option value="charge">Aufladen · leer starten</option><option value="discharge">Entladen · voll starten</option></select></label>' +
      '<label>Wiedergabetempo<select data-role="rate"><option value="0.1">0,1 ×</option><option value="1" selected>1 ×</option><option value="5">5 ×</option><option value="20">20 ×</option></select></label>' +
      '<button class="wb-btn primary" type="button" data-role="play">Start</button><button class="wb-btn" type="button" data-role="reset">Neu starten</button>' +
      '<button class="wb-btn" type="button" data-role="switch">Auf Entladen umschalten</button></div>' +
      '<div class="rc-stage"><div><canvas data-role="canvas" width="560" height="320" role="img" aria-label="RC-Stromkreis mit blauen Elektronen in den stromführenden Leitungen und Pfeilen entgegen der technischen Stromrichtung"></canvas>' +
      '<p class="rc-status" data-role="status" aria-live="polite"></p>' +
      '<dl class="rc-meters"><div><dt>Spannung U_C</dt><dd data-role="uc-output"></dd></div><div><dt>Stromstärke I</dt><dd data-role="i-output"></dd></div><div><dt>Ladungsbetrag Q = C U_C</dt><dd data-role="q-output"></dd></div><div><dt>Energie W = ½ C U_C²</dt><dd data-role="w-output"></dd></div><div><dt>Zeitkonstante τ = RC</dt><dd data-role="tau-output"></dd></div><div><dt>Halbwertszeit T₁/₂ = τ ln 2</dt><dd data-role="half-output"></dd></div></dl></div>' +
      '<div><canvas class="rc-plot" data-role="plot" width="700" height="470" role="img" aria-label="Zeitdiagramme von Kondensatorspannung, Ladungsbetrag und vorzeichenbehafteter Stromstärke"></canvas>' +
      '<label class="rc-time">Zeit seit Start / Umschalten: <output data-role="time-output"></output><input type="range" data-role="time" min="0" max="1000" value="0" step="1"></label>' +
      '<div class="rc-markers"><button class="wb-btn" type="button" data-role="half">T₁/₂</button><button class="wb-btn" type="button" data-role="tau">τ</button><button class="wb-btn" type="button" data-role="five-tau">5τ</button></div>' +
      '<label class="rc-check"><input type="checkbox" data-role="show-current" checked> Elektronen und Elektronenrichtung (blau)</label></div></div>' +
      '<p class="rc-formula">U_C(t) = U_Ziel + (U_Start − U_Ziel) · exp(−t/τ), &nbsp; I(t) = (U_Ziel − U_C(t))/R</p>' +
      '<p class="rc-model">Ein blauer Punkt steht für ein Elektronenpaket mit dem Ladungsbetrag <output data-role="packet-charge-output"></output>. Ein vollständig sichtbares Plattenzeichen entspricht demselben Betrag; angebrochene Anteile werden schrittweise sichtbar. Die Pakete bewegen sich entgegen der technischen Stromrichtung, nicht durch das Dielektrikum oder die Unterbrechung am Schalter. Pluszeichen bedeuten Elektronenmangel, Minuszeichen Elektronenüberschuss. Das I-Diagramm verwendet die technische Stromrichtung: positiv in die obere Kondensatorplatte. Idealer RC-Kreis ohne Leckstrom. Bei „Aufladen“ ist U_Ziel = U₀, bei „Entladen“ U_Ziel = 0. Parameteränderungen beginnen einen neuen Versuch und passen den schematischen Paketmaßstab an. Nach 5τ bleiben etwa 0,67 % der anfänglichen Differenz zum Spannungs-Endwert. Der Endwert wird nicht exakt erreicht.</p>';
    var canvas = find(root, "canvas"), plot = find(root, "plot"), modeEl = find(root, "mode");
    var play = find(root, "play"), timeEl = find(root, "time"), switchBtn = find(root, "switch");
    var model, initialU = 0, t = 0, running = false, raf = null, last = null, mode = "charge";
    var plateSlots = 12;
    function chargePerPacket() { return model.C * model.U0 / plateSlots; }
    function values(time) {
      var U = model.target + (initialU - model.target) * Math.exp(-time / model.tau);
      return {U:U, I:(model.target - U) / model.R, Q:model.C * U, W:.5 * model.C * U * U};
    }
    function stop() {
      running = false; last = null;
      if (raf !== null) window.cancelAnimationFrame(raf);
      raf = null; play.textContent = "Start";
    }
    function configure(startU) {
      var R = Number(find(root, "resistance").value) * 1000;
      var C = Number(find(root, "capacitance").value) * 1e-6;
      var U0 = Number(find(root, "voltage").value);
      model = {R:R, C:C, U0:U0, tau:R * C, target:mode === "charge" ? U0 : 0};
      initialU = startU; t = 0;
      switchBtn.textContent = mode === "charge" ? "Auf Entladen umschalten" : "Auf Aufladen umschalten";
      draw();
    }
    function restart() {
      stop(); mode = modeEl.value;
      configure(mode === "charge" ? 0 : Number(find(root, "voltage").value));
    }
    function surface(element, height) {
      var w = Math.max(270, element.getBoundingClientRect().width || 550), ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (element.width !== Math.round(w * ratio) || element.height !== height * ratio) {
        element.width = Math.round(w * ratio); element.height = height * ratio;
      }
      var ctx = element.getContext("2d"); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, w, height);
      ctx.font = "13px system-ui"; ctx.lineWidth = 2; ctx.textAlign = "center";
      return {ctx:ctx, width:w};
    }
    function wire(ctx, points, color) {
      ctx.strokeStyle = color || "#475569"; ctx.lineWidth = 2;
      ctx.beginPath(); points.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
    }
    function drawCircuit(v) {
      var s = surface(canvas, 320), ctx = s.ctx, w = s.width;
      var xC = w - 34, pivot = 95, contact = 60, rX = (pivot + xC) / 2, top = 80, bottom = 248;
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 14px system-ui"; ctx.fillText(mode === "charge" ? "Aufladen: Quelle angeschlossen" : "Entladen: Quelle abgetrennt", w / 2, 22);
      wire(ctx, [[35,130],[35,55],[contact,55]]);
      wire(ctx, [[35,166],[35,bottom],[xC,bottom],[xC,175]]);
      wire(ctx, [[contact,105],[contact,bottom]]);
      wire(ctx, [[contact,mode === "charge" ? 55 : 105],[pivot,top],[rX-22,top]], "#0e7490");
      wire(ctx, [[rX+22,top],[xC,top],[xC,155]]);
      ctx.strokeStyle = "#334155"; ctx.lineWidth = 2; ctx.strokeRect(rX-22, top-9, 44, 18);
      ctx.fillStyle = "#334155"; ctx.fillText("R", rX, top-18);
      [[contact,55],[contact,105],[pivot,top]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[0],p[1],3,0,2*Math.PI); ctx.fill(); });
      ctx.textAlign = "left"; ctx.fillText("A", contact+5, 48); ctx.fillText("E", contact+5, 124);
      ctx.textAlign = "center"; ctx.fillText("U₀", 14, 191);
      wire(ctx, [[35,130],[35,141]]); wire(ctx, [[35,157],[35,166]]);
      wire(ctx, [[18,141],[52,141]], "#be123c"); wire(ctx, [[25,157],[45,157]], "#1d4ed8");
      ctx.font = "12px system-ui"; ctx.fillStyle = "#be123c"; ctx.fillText("+", 13, 140);
      ctx.fillStyle = "#1d4ed8"; ctx.fillText("−", 13, 161);
      wire(ctx, [[xC-24,155],[xC+24,155]], "#be123c");
      wire(ctx, [[xC-24,175],[xC+24,175]], "#1d4ed8");
      ctx.fillStyle = "#334155"; ctx.fillText("C", xC-35, 170);
      var chargeSteps = Math.max(0, Math.min(plateSlots, v.Q / chargePerPacket()));
      for (var k = 0; k < plateSlots; k++) {
        var share = Math.max(0, Math.min(1, chargeSteps - k));
        if (share === 0) continue;
        var column = k % 6, cx = xC + (column < 3 ? -24 + column * 8 : 8 + (column-3) * 8), row = Math.floor(k / 6);
        ctx.globalAlpha = share;
        ctx.fillStyle = "#be123c"; ctx.fillText("+", cx, 143 - row * 12);
        ctx.fillStyle = "#2563eb"; ctx.beginPath(); ctx.arc(cx,187+row*12,3.4,0,2*Math.PI); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx-2,187+row*12); ctx.lineTo(cx+2,187+row*12); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (find(root, "show-current").checked && Math.abs(v.I) > 1e-12) {
        var electronDir = -Math.sign(v.I), blue = "#2563eb", arrowY = 110;
        drawArrow(ctx, rX-electronDir*22, arrowY, rX+electronDir*22, arrowY, blue);
        ctx.fillStyle = blue; ctx.fillText("e⁻", rX, arrowY+20);
        var lowerX = (contact + xC) / 2;
        drawArrow(ctx, lowerX+electronDir*22, bottom-17, lowerX-electronDir*22, bottom-17, blue);
        drawArrow(ctx, xC-16, 114-electronDir*13, xC-16, 114+electronDir*13, blue);
        var leftX = mode === "charge" ? 18 : contact+17;
        drawArrow(ctx, leftX, 207+electronDir*16, leftX, 207-electronDir*16, blue);
        // Separate conductive paths exclude the capacitor dielectric and source interior.
        var paths = mode === "charge" ? [
          [[35,141],[35,55],[contact,55],[pivot,top],[xC,top],[xC,155]],
          [[xC,175],[xC,bottom],[35,bottom],[35,157]]
        ] : [
          [[xC,175],[xC,bottom],[contact,bottom],[contact,105],[pivot,top],[xC,top],[xC,155]]
        ];
        paths.forEach(function (points) {
          var lengths = [], total = 0;
          for (var i = 1; i < points.length; i++) {
            var length = Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]);
            lengths.push(length); total += length;
          }
          var count = Math.max(4, Math.ceil(total / 35)), spacing = total / count;
          // One packet spacing corresponds to exactly one plate-charge symbol.
          for (var dot = 0; dot < count; dot++) {
            var distance = ((dot*spacing - chargeSteps*spacing) % total + total) % total;
            var segment = 0;
            while (segment < lengths.length-1 && distance > lengths[segment]) { distance -= lengths[segment]; segment++; }
            var fraction = distance / lengths[segment];
            var px = points[segment][0] + fraction*(points[segment+1][0]-points[segment][0]);
            var py = points[segment][1] + fraction*(points[segment+1][1]-points[segment][1]);
            ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(px,py,4.2,0,2*Math.PI); ctx.fill();
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px-2.3,py); ctx.lineTo(px+2.3,py); ctx.stroke();
          }
        });
      }
      ctx.fillStyle = "#475569"; ctx.font = "12px system-ui";
      ctx.fillText("Feldenergie im Kondensator", w / 2, 281);
      ctx.fillStyle = "#dbe3ea"; ctx.fillRect(35,291,w-70,10);
      ctx.fillStyle = "#0e7490"; ctx.fillRect(35,291,(w-70)*Math.min(1, v.W/(.5*model.C*model.U0*model.U0)),10);
    }
    function drawPlots(v) {
      var s = surface(plot,470), ctx=s.ctx, w=s.width, l=47, r=w-14, end=5*model.tau;
      var maximumI=model.U0/model.R;
      var graphs = [
        {label:"U_C in V",max:model.U0,color:"#0e7490",key:"U",unit:1},
        {label:"Q in µC",max:model.C*model.U0,color:"#a16207",key:"Q",unit:1e6},
        {label:"I in mA",max:maximumI,color:"#7e22ce",key:"I",unit:1000}
      ];
      graphs.forEach(function (g,index) {
        var top=30+index*150, height=99, bottom=top+height;
        var y = function (value) { return g.key === "I" ? top+height/2-value/g.max*height/2 : bottom-value/g.max*height; };
        ctx.fillStyle=g.color;ctx.textAlign="left";ctx.font="bold 12px system-ui";ctx.fillText(g.label,l,top-10);
        ctx.strokeStyle="#cbd5e1";ctx.lineWidth=1;ctx.strokeRect(l,top,r-l,height);
        ctx.textAlign="right";ctx.font="11px system-ui";ctx.fillStyle="#475569";
        ctx.fillText(formatNumber(g.max*g.unit, g.max*g.unit<1?2:1),l-5,top+8);
        ctx.fillText("0",l-5,y(0)+4);
        if(g.key==="I")ctx.fillText(formatNumber(-g.max*g.unit,g.max*g.unit<1?2:1),l-5,bottom);
        if(g.key==="I")wire(ctx,[[l,y(0)],[r,y(0)]],"#cbd5e1");
        [Math.LN2,1].forEach(function (factor,i) {
          var x=l+factor/5*(r-l);ctx.setLineDash([3,4]);wire(ctx,[[x,top],[x,bottom]],i?"#94a3b8":"#e2b675");ctx.setLineDash([]);
          if(index===0){ctx.textAlign=i?"left":"right";ctx.font="10px system-ui";ctx.fillStyle="#475569";ctx.fillText(i?"τ":"T₁/₂",x+(i?3:-3),bottom+29);}
        });
        ctx.lineWidth=2;ctx.strokeStyle=g.color;ctx.beginPath();
        for(var i=0;i<=180;i++){var st=values(i/180*end),x=l+i/180*(r-l);if(i)ctx.lineTo(x,y(st[g.key]));else ctx.moveTo(x,y(st[g.key]));}ctx.stroke();
        ctx.fillStyle=g.color;ctx.beginPath();ctx.arc(l+t/end*(r-l),y(v[g.key]),4,0,2*Math.PI);ctx.fill();
        ctx.textAlign="center";ctx.font="10px system-ui";ctx.fillStyle="#334155";
        for(var tick=0;tick<=5;tick++)ctx.fillText(formatNumber(tick*model.tau,model.tau<.1?2:1),l+tick/5*(r-l),bottom+15);
        ctx.textAlign="right";ctx.fillText("t in s",r,bottom+29);
      });
    }
    function draw() {
      if(!model)return;
      var v=values(t);
      [["uc-output",v.U," V",2],["i-output",v.I*1000," mA",3],["q-output",v.Q*1e6," µC",2],["w-output",v.W*1000," mJ",3],
        ["tau-output",model.tau," s",3],["half-output",model.tau*Math.LN2," s",3],["time-output",t," s",3],
        ["packet-charge-output",chargePerPacket()*1e6," µC",2]].forEach(function (item) {find(root,item[0]).textContent=formatNumber(item[1],item[3])+item[2];});
      timeEl.value=String(Math.round(t/(5*model.tau)*1000));
      root.dataset.time=t;root.dataset.voltage=v.U;root.dataset.current=v.I;root.dataset.charge=v.Q;root.dataset.energy=v.W;
      root.dataset.tau=model.tau;root.dataset.initialVoltage=initialU;root.dataset.mode=mode;
      var message=mode==="charge"?"Aufladen: U_C und Q steigen; der positive Strom nimmt ab.":"Entladen: U_C und Q fallen; der Strom ist negativ, sein Betrag nimmt ab.";
      if(Math.abs(initialU-model.target)<1e-10)message="Kein Spannungsunterschied am Widerstand: Es fließt kein Strom.";
      if(t>=5*model.tau)message+=" 5τ erreicht: kleiner Rest statt exakter Grenzwert.";
      if(find(root,"status").textContent!==message)find(root,"status").textContent=message;
      drawCircuit(v);drawPlots(v);
    }
    function frame(ts) {
      if(!running)return;
      if(!root.getClientRects().length||document.hidden){stop();return;}
      if(last!==null)t=Math.min(5*model.tau,t+Math.min((ts-last)/1000,.05)*Number(find(root,"rate").value));
      last=ts;draw();if(t>=5*model.tau)stop();else raf=window.requestAnimationFrame(frame);
    }
    play.addEventListener("click",function(){if(running){stop();return;}if(t>=5*model.tau)restart();running=true;last=null;play.textContent="Pause";raf=window.requestAnimationFrame(frame);});
    find(root,"reset").addEventListener("click",restart);
    modeEl.addEventListener("change",restart);
    switchBtn.addEventListener("click",function(){var U=values(t).U,wasRunning=running;stop();mode=mode==="charge"?"discharge":"charge";modeEl.value=mode;configure(U);if(wasRunning){running=true;play.textContent="Pause";raf=window.requestAnimationFrame(frame);}});
    timeEl.addEventListener("input",function(){stop();t=Number(timeEl.value)/1000*5*model.tau;draw();});
    [["half",Math.LN2],["tau",1],["five-tau",5]].forEach(function (p){find(root,p[0]).addEventListener("click",function(){stop();t=p[1]*model.tau;draw();});});
    find(root,"show-current").addEventListener("change",draw);
    controls.forEach(function(p){var range=find(root,p[0]),number=find(root,p[0]+"-number");range.addEventListener("input",function(){number.value=range.value;restart();});number.addEventListener("input",function(){if(number.value===""||!Number.isFinite(number.valueAsNumber))return;range.value=String(Math.max(p[2],Math.min(p[3],number.valueAsNumber)));restart();});number.addEventListener("change",function(){number.value=range.value;});});
    if(window.ResizeObserver)new window.ResizeObserver(function(){draw();}).observe(root);
    restart();
  }

  function initLongitudinalFieldSim(root) {
    if (!root || root.dataset.longitudinalMounted === "1") return;
    root.dataset.longitudinalMounted = "1";
    var e = 1.602176634e-19, me = 9.1093837139e-31, d = 0.10;
    var parameters = [
      ["field", "Feldkomponente Eₓ", "V/m", -2000, 2000, 50, -1000],
      ["mass", "Masse m / mₑ", "", 1, 2000, 1, 1],
      ["charge", "Ladung q / e", "", -3, 3, 1, -1],
      ["position", "Startort x₀", "cm", 0, 10, 0.1, 0],
      ["velocity", "Anfangsgeschwindigkeit v₀", "10⁶ m/s", -6, 6, 0.1, 0]
    ];
    var switches = [["poles", "Pole", true], ["lines", "Feldlinien", true],
      ["force", "Elektrische Kraft", true], ["acceleration", "Beschleunigung", true],
      ["speed", "Geschwindigkeit", true], ["axes", "Koordinatensystem", true], ["trace", "Spur", true]];
    root.innerHTML = '<div class="field-sim-grid longitudinal-grid"><div class="field-sim-controls">' +
      '<label>Versuch wählen<select data-role="preset"><option value="electron">Elektronenkanone</option><option value="positive">Positive Ladung</option><option value="counter">Gegenfeld</option><option value="neutral">Neutrales Teilchen</option><option value="custom">Eigene Einstellungen</option></select></label>' +
      parameters.map(function (p) {
        return '<div class="longitudinal-parameter"><span>' + p[1] + (p[2] ? ' in ' + p[2] : '') + '</span>' +
          '<input type="range" data-role="' + p[0] + '" min="' + p[3] + '" max="' + p[4] + '" step="' + p[5] + '" value="' + p[6] + '" aria-label="' + p[1] + '">' +
          '<input type="number" data-role="' + p[0] + '-number" min="' + p[3] + '" max="' + p[4] + '" step="' + p[5] + '" value="' + p[6] + '" aria-label="' + p[1] + ' als Zahl"></div>';
      }).join('') +
      '<fieldset class="longitudinal-switches"><legend>Einblenden</legend>' + switches.map(function (s) {
        return '<label><input type="checkbox" data-role="show-' + s[0] + '"' + (s[2] ? ' checked' : '') + '> ' + s[1] + '</label>';
      }).join('') + '</fieldset></div><div class="longitudinal-stage">' +
      '<canvas data-role="canvas" width="840" height="360" role="img" aria-label="Teilchenbewegung zwischen zwei Platten im elektrischen Längsfeld"></canvas>' +
      '<div class="longitudinal-actions"><button class="wb-btn primary" type="button" data-role="play">Start</button><button class="wb-btn" type="button" data-role="step">Zeitschritt</button><button class="wb-btn" type="button" data-role="reset">Zurücksetzen</button></div>' +
      '<label class="longitudinal-time">Zeitpunkt im Versuch<input type="range" data-role="time" min="0" max="1000" step="1" value="0"></label>' +
      '<p class="longitudinal-status" data-role="status" aria-live="polite"></p>' +
      '<dl class="longitudinal-meters"><div><dt>Ort x</dt><dd data-role="x-output"></dd></div><div><dt>Geschwindigkeit vₓ</dt><dd data-role="v-output"></dd></div><div><dt>Kraft Fₓ = qEₓ</dt><dd data-role="f-output"></dd></div><div><dt>Beschleunigung aₓ = qEₓ/m</dt><dd data-role="a-output"></dd></div><div><dt>Zeit t</dt><dd data-role="t-output"></dd></div><div><dt>Kinetische Energie</dt><dd data-role="energy-output"></dd></div></dl>' +
      '<canvas class="longitudinal-plot" data-role="plot" width="840" height="230" role="img" aria-label="Ort-Zeit- und Geschwindigkeit-Zeit-Diagramme"></canvas>' +
      '<p class="longitudinal-model">Homogenes Feld, d = 10 cm; Randfelder, Stöße und Gravitation vernachlässigt. Klassisches Modell in starker Zeitlupe; die Animation endet an der Feldgrenze. mₑ = 9,11 · 10⁻³¹ kg, e = 1,602 · 10⁻¹⁹ C. Die Pfeile für F, a und v haben unterschiedliche Maßstäbe.</p></div></div>';
    var canvas = find(root, "canvas"), plot = find(root, "plot");
    var play = find(root, "play"), timeSlider = find(root, "time"), preset = find(root, "preset");
    var progress = 0, running = false, last = null, raf = null, model;
    function scientific(n, unit) {
      return (n === 0 ? "0" : n.toLocaleString("de-DE", {notation:"scientific", maximumFractionDigits:3})) + " " + unit;
    }
    function buildModel() {
      var E = Number(find(root, "field").value), m = Number(find(root, "mass").value) * me;
      var q = Number(find(root, "charge").value) * e, x0 = Number(find(root, "position").value) / 100;
      var v0 = Number(find(root, "velocity").value) * 1e6, a = q * E / m;
      function at(t) { return {x:x0 + v0 * t + a * t * t / 2, v:v0 + a * t}; }
      var exits = [];
      // Solve the boundary crossings analytically so no time step can skip a reversal.
      [0, d].forEach(function (boundary) {
        if ((boundary === 0 && x0 === 0 && (v0 < 0 || (v0 === 0 && a < 0))) ||
            (boundary === d && x0 === d && (v0 > 0 || (v0 === 0 && a > 0)))) { exits.push(0); return; }
        if (a === 0) {
          if (v0 !== 0 && (boundary - x0) / v0 > 0) exits.push((boundary - x0) / v0);
        } else {
          var disc = v0 * v0 + 2 * a * (boundary - x0);
          if (disc < 0) return;
          var sq = Math.sqrt(disc);
          [(-v0 - sq) / a, (-v0 + sq) / a].forEach(function (t) {
            var velocity = v0 + a * t;
            if (t > 1e-20 && ((boundary === 0 && velocity < 0) || (boundary === d && velocity > 0))) exits.push(t);
          });
        }
      });
      var end = exits.length ? Math.min.apply(Math, exits) : 1e-7;
      return {E:E, m:m, q:q, x0:x0, v0:v0, a:a, F:q * E, end:end, at:at, exits:exits.length > 0};
    }
    function surface(element, height) {
      var width = Math.max(280, element.getBoundingClientRect().width || 600), ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
        element.width = Math.round(width * ratio); element.height = Math.round(height * ratio);
      }
      var ctx = element.getContext("2d"); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, width, height);
      return {ctx:ctx, width:width};
    }
    function shown(key) { return find(root, "show-" + key).checked; }
    function draw() {
      var t = progress * model.end, state = model.at(t), s = surface(canvas, 360), ctx = s.ctx, w = s.width;
      var left = 32, right = w - 32, span = right - left;
      function px(x) { return left + x / d * span; }
      ctx.font = "13px system-ui"; ctx.textAlign = "center";
      ctx.fillStyle = "#0f172a"; ctx.fillText("Elektrisches Längsfeld · d = 10 cm", w / 2, 24);
      if (shown("poles")) {
        [left, right].forEach(function (x, i) {
          var positive = model.E > 0 ? i === 0 : i === 1;
          ctx.fillStyle = model.E === 0 ? "#64748b" : positive ? "#be123c" : "#1d4ed8";
          ctx.fillRect(x - 5, 55, 10, 212);
          ctx.font = "bold 18px system-ui"; ctx.fillText(model.E === 0 ? "0" : positive ? "+" : "−", x, 46);
        });
      }
      if (shown("lines") && model.E !== 0) {
        var rows = 2 + Math.round(Math.abs(model.E) / 250);
        for (var row = 0; row < rows; row++) {
          var y = 63 + row * 192 / (rows - 1);
          ctx.strokeStyle = "#9abfc5"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(left + 8, y); ctx.lineTo(right - 8, y); ctx.stroke();
          var middle = (left + right) / 2;
          drawArrow(ctx, middle - Math.sign(model.E) * 12, y, middle + Math.sign(model.E) * 12, y, "#0e7490");
        }
      }
      if (shown("trace")) {
        for (var dot = 0; dot <= Math.floor(progress * 32); dot++) {
          var old = model.at(model.end * dot / 32);
          ctx.fillStyle = "#a16207"; ctx.beginPath(); ctx.arc(px(old.x), 167, 3, 0, 2 * Math.PI); ctx.fill();
        }
      }
      var x = px(Math.max(0, Math.min(d, state.x)));
      ctx.fillStyle = model.q < 0 ? "#1d4ed8" : model.q > 0 ? "#be123c" : "#64748b";
      ctx.beginPath(); ctx.arc(x, 167, 10, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 14px system-ui";
      ctx.fillText(model.q < 0 ? "−" : model.q > 0 ? "+" : "0", x, 172);
      var vmax = Math.max(Math.abs(model.v0), Math.abs(model.at(model.end).v), 1);
      [["force", model.F, "Fₓ", "#b45309", 103, 1], ["acceleration", model.a, "aₓ", "#7e22ce", 130, 1],
        ["speed", state.v, "vₓ", "#047857", 213, Math.abs(state.v) / vmax]].forEach(function (vector) {
        if (!shown(vector[0])) return;
        var length = Math.min(85, span * .25) * vector[5], direction = Math.sign(vector[1]);
        var origin = Math.max(left + 8 + (direction < 0 ? length : 0), Math.min(right - 8 - (direction > 0 ? length : 0), x));
        if (vector[1] !== 0) drawArrow(ctx, origin, vector[4], origin + direction * length, vector[4], vector[3]);
        ctx.fillStyle = vector[3]; ctx.font = "bold 13px system-ui";
        ctx.fillText(vector[2] + (vector[1] === 0 ? " = 0" : direction > 0 ? " →" : " ←"), origin + direction * length / 2, vector[4] - 9);
      });
      if (shown("axes")) {
        drawArrow(ctx, left, 293, right + 10, 293, "#334155");
        ctx.font = "12px system-ui"; ctx.fillStyle = "#334155";
        for (var tick = 0; tick <= 10; tick += 2) {
          var xt = left + tick / 10 * span;
          ctx.fillRect(xt, 290, 1, 6); ctx.fillText(String(tick), xt, 311);
        }
        ctx.fillText("x in cm", w / 2, 330);
      }
      ctx.fillStyle = "#475569"; ctx.font = "12px system-ui";
      ctx.fillText("Spurpunkte: gleiche Zeitabstände", w / 2, 351);
      find(root, "x-output").textContent = formatNumber(Math.max(0, Math.min(d, state.x)) * 100, 2) + " cm";
      find(root, "v-output").textContent = scientific(state.v, "m/s");
      find(root, "f-output").textContent = scientific(model.F, "N");
      find(root, "a-output").textContent = scientific(model.a, "m/s²");
      find(root, "t-output").textContent = formatNumber(t * 1e9, 2) + " ns";
      find(root, "energy-output").textContent = formatNumber(.5 * model.m * state.v * state.v / e, 2) + " eV";
      root.dataset.x = state.x; root.dataset.v = state.v; root.dataset.a = model.a; root.dataset.time = t;
      root.dataset.duration = model.end;
      var message = progress >= 1 && model.exits ? "Feldgrenze erreicht: Der Versuch ist beendet." :
        model.a === 0 ? (state.v === 0 ? "Keine elektrische Kraft: Das Teilchen bleibt in Ruhe." : "Keine elektrische Kraft: Das Teilchen bewegt sich gleichförmig.") :
        state.v === 0 ? "Momentan in Ruhe: Die elektrische Kraft setzt das Teilchen in Bewegung." :
        state.v * model.a < 0 ? "Gegenfeld: Das Teilchen wird abgebremst; seine Beschleunigung bleibt konstant." : "Das Teilchen wird schneller; seine Beschleunigung bleibt konstant.";
      if (find(root, "status").textContent !== message) find(root, "status").textContent = message;
      timeSlider.value = String(Math.round(progress * 1000));
      drawPlots(t);
    }
    function drawPlots(t) {
      var s = surface(plot, 230), ctx = s.ctx, w = s.width;
      var vmax = Math.max(Math.abs(model.v0), Math.abs(model.at(model.end).v), 1);
      [["x(t) / cm", "#a16207", 28, 102, function (st) {return st.x / d;}],
        ["vₓ(t) / 10⁶ m/s", "#047857", 141, 213, function (st) {return .5 + st.v / vmax * .5;}]].forEach(function (p) {
        var l = 44, r = w - 18, top = p[2], bottom = p[3];
        ctx.textAlign = "left"; ctx.font = "12px system-ui"; ctx.fillStyle = p[1]; ctx.fillText(p[0], l, top - 8);
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1; ctx.strokeRect(l, top, r - l, bottom - top);
        if (top > 100) { ctx.beginPath(); ctx.moveTo(l, (top + bottom) / 2); ctx.lineTo(r, (top + bottom) / 2); ctx.stroke(); }
        ctx.fillStyle = "#475569"; ctx.font = "10px system-ui"; ctx.textAlign = "right";
        ctx.fillText(top > 100 ? formatNumber(vmax / 1e6, 2) : "10", l - 4, top + 8);
        ctx.fillText("0", l - 4, top > 100 ? (top + bottom) / 2 + 3 : bottom);
        if (top > 100) ctx.fillText(formatNumber(-vmax / 1e6, 2), l - 4, bottom);
        ctx.strokeStyle = p[1]; ctx.lineWidth = 2; ctx.beginPath();
        for (var i = 0; i <= 160; i++) {
          var st = model.at(i / 160 * model.end), y = bottom - p[4](st) * (bottom - top);
          if (i === 0) ctx.moveTo(l, y); else ctx.lineTo(l + i / 160 * (r - l), y);
        }
        ctx.stroke();
        var current = model.at(t), cx = l + progress * (r - l), cy = bottom - p[4](current) * (bottom - top);
        ctx.fillStyle = p[1]; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 2 * Math.PI); ctx.fill();
        ctx.textAlign = "right"; ctx.font = "10px system-ui"; ctx.fillStyle = "#334155";
        ctx.fillText("t: 0 … " + formatNumber(model.end * 1e9, 1) + " ns", r, bottom + 12);
      });
    }
    function stop() { running = false; last = null; if (raf !== null) window.cancelAnimationFrame(raf); raf = null; play.textContent = "Start"; }
    function restart() { stop(); progress = 0; model = buildModel(); draw(); }
    function frame(ts) {
      if (!running) return;
      if (!root.getClientRects().length || document.hidden) { stop(); return; }
      if (last !== null) progress = Math.min(1, progress + Math.min((ts - last) / 1000, .05) / 7);
      last = ts; draw();
      if (progress >= 1) stop(); else raf = window.requestAnimationFrame(frame);
    }
    play.addEventListener("click", function () {
      if (running) { stop(); return; }
      if (progress >= 1) progress = 0;
      running = true; last = null; play.textContent = "Pause"; raf = window.requestAnimationFrame(frame);
    });
    find(root, "step").addEventListener("click", function () { stop(); progress = Math.min(1, progress + .025); draw(); });
    find(root, "reset").addEventListener("click", restart);
    timeSlider.addEventListener("input", function () { stop(); progress = Number(timeSlider.value) / 1000; draw(); });
    parameters.forEach(function (p) {
      var range = find(root, p[0]), number = find(root, p[0] + "-number");
      range.addEventListener("input", function () { number.value = range.value; preset.value = "custom"; restart(); });
      number.addEventListener("input", function () {
        if (number.value === "" || !Number.isFinite(number.valueAsNumber)) return;
        range.value = String(Math.max(p[3], Math.min(p[4], number.valueAsNumber)));
        preset.value = "custom"; restart();
      });
      number.addEventListener("change", function () { number.value = range.value; });
    });
    switches.forEach(function (s) { find(root, "show-" + s[0]).addEventListener("change", draw); });
    preset.addEventListener("change", function () {
      var values = {electron:[-1000,1,-1,0,0], positive:[1000,1836,1,0,0], counter:[1000,1,-1,0,4], neutral:[1000,1,0,0,2]}[preset.value];
      if (!values) return;
      parameters.forEach(function (p, i) { find(root, p[0]).value = values[i]; find(root, p[0] + "-number").value = values[i]; });
      restart();
    });
    if (window.ResizeObserver) new window.ResizeObserver(function () { draw(); }).observe(canvas.parentNode);
    restart();
  }

  function initParticleTrajectorySim(root) {
    if (!root || (root.dataset && root.dataset.fieldParticleMounted === "1")) return;

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var chargeEl = find(root, "charge");
    var voltageEl = find(root, "voltage");
    var fieldEl = find(root, "field");
    var velocityEl = find(root, "velocity");
    var directionEl = find(root, "direction");
    var chargeVal = find(root, "charge-value");
    var voltageVal = find(root, "voltage-value");
    var fieldVal = find(root, "field-value");
    var velocityVal = find(root, "velocity-value");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    if (!canvas || !readout || !chargeEl || !voltageEl || !fieldEl || !velocityEl || !directionEl) return;

    root.dataset.fieldParticleMounted = "1";
    var ctx = canvas.getContext("2d");
    var fixedD = 0.05;
    var particleMass = 1.2e-12;
    var trajectoryScale = 0.0025;
    var progress = 0;
    var running = false;
    var rafId = null;
    var lastTs = null;
    var syncing = false;

    function syncFromVoltage() {
      if (syncing) return;
      syncing = true;
      fieldEl.value = String(Math.round((Number(voltageEl.value) / fixedD) * 2) / 2);
      syncing = false;
      restartAtBeginning();
    }

    function syncFromField() {
      if (syncing) return;
      syncing = true;
      voltageEl.value = String(Math.round((Number(fieldEl.value) * fixedD) * 10) / 10);
      syncing = false;
      restartAtBeginning();
    }

    function values() {
      var q = Number(chargeEl.value) * 1e-9;
      var U = Number(voltageEl.value) * 1000;
      var E = Number(fieldEl.value) * 1000;
      var vx = Number(velocityEl.value) * 1000;
      var direction = directionEl.value === "up" ? -1 : 1;
      var signedE = E * direction;
      var F = q * signedE;
      var a = F / particleMass;
      return { q: q, U: U, E: E, signedE: signedE, F: F, a: a, vx: vx, direction: direction };
    }

    function syncLabels(v) {
      if (chargeVal) chargeVal.textContent = formatNumber(v.q * 1e9, 1);
      if (voltageVal) voltageVal.textContent = formatNumber(v.U / 1000, 1);
      if (fieldVal) fieldVal.textContent = formatNumber(v.E / 1000, 0);
      if (velocityVal) velocityVal.textContent = formatNumber(v.vx / 1000, 0);
    }

    function drawPlateLabel(text, x, y, color) {
      ctx.fillStyle = color;
      ctx.font = "800 30px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x, y);
    }

    function trajectoryPoint(v, x, startX, startY, scaleY) {
      var t = Math.max(0, (x - startX) / v.vx);
      return startY + 0.5 * v.a * t * t * scaleY;
    }

    function draw() {
      var v = values();
      syncLabels(v);

      var W = canvas.width;
      var H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      var left = 110;
      var right = W - 70;
      var topPlate = 100;
      var bottomPlate = H - 105;
      var plateH = 20;
      var startX = 45;
      var startY = (topPlate + bottomPlate) / 2;
      var exitX = right - 55;
      var scaleY = trajectoryScale;

      ctx.fillStyle = "rgba(37,99,235,.08)";
      ctx.fillRect(left, topPlate + plateH, right - left, bottomPlate - topPlate - plateH);

      var topPositive = v.direction === 1;
      ctx.fillStyle = topPositive ? "#ef4444" : "#2563eb";
      ctx.fillRect(left, topPlate, right - left, plateH);
      ctx.fillStyle = topPositive ? "#2563eb" : "#ef4444";
      ctx.fillRect(left, bottomPlate, right - left, plateH);

      var signs = 16;
      for (var i = 0; i < signs; i++) {
        var sx = left + 28 + i * ((right - left - 56) / Math.max(1, signs - 1));
        drawPlateLabel(topPositive ? "+" : "-", sx, topPlate + plateH / 2, "#ffffff");
        drawPlateLabel(topPositive ? "-" : "+", sx, bottomPlate + plateH / 2, "#ffffff");
      }

      var fieldCount = Math.max(4, Math.min(18, Math.round(v.E / 6500)));
      for (var j = 0; j < fieldCount; j++) {
        var fx = left + 42 + j * ((right - left - 84) / Math.max(1, fieldCount - 1));
        if (v.direction === 1) {
          drawArrow(ctx, fx, topPlate + 42, fx, bottomPlate - 20, "rgba(30,64,175,.72)");
        } else {
          drawArrow(ctx, fx, bottomPlate - 20, fx, topPlate + 42, "rgba(30,64,175,.72)");
        }
      }

      ctx.strokeStyle = "rgba(15,23,42,.18)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(exitX + 45, startY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = "rgba(245,158,11,.24)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      var predictedStopped = false;
      for (var x = startX; x <= exitX; x += 8) {
        var rawY = trajectoryPoint(v, x, startX, startY, scaleY);
        var y = Math.max(topPlate + 36, Math.min(bottomPlate - 20, rawY));
        if (x === startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if (rawY <= topPlate + 36 || rawY >= bottomPlate - 20) {
          predictedStopped = true;
          break;
        }
      }
      if (!predictedStopped) {
        var fullY = trajectoryPoint(v, exitX, startX, startY, scaleY);
        ctx.lineTo(exitX, Math.max(topPlate + 36, Math.min(bottomPlate - 20, fullY)));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      var trailEndX = startX + (progress * (exitX - startX));
      var trailStopped = false;
      for (var tx = startX; tx <= trailEndX; tx += 6) {
        var trailRawY = trajectoryPoint(v, tx, startX, startY, scaleY);
        var trailY = Math.max(topPlate + 36, Math.min(bottomPlate - 20, trailRawY));
        if (tx === startX) ctx.moveTo(tx, trailY);
        else ctx.lineTo(tx, trailY);
        if (trailRawY <= topPlate + 36 || trailRawY >= bottomPlate - 20) {
          trailStopped = true;
          break;
        }
      }
      if (trailEndX > startX && !trailStopped) {
        var endRawY = trajectoryPoint(v, trailEndX, startX, startY, scaleY);
        var endY = Math.max(topPlate + 36, Math.min(bottomPlate - 20, endRawY));
        ctx.lineTo(trailEndX, endY);
      }
      ctx.stroke();
      ctx.lineCap = "butt";

      var pX = startX + (progress * (exitX - startX));
      var pY = trajectoryPoint(v, pX, startX, startY, scaleY);
      pY = Math.max(topPlate + 36, Math.min(bottomPlate - 20, pY));
      ctx.fillStyle = v.q < 0 ? "#2563eb" : (v.q > 0 ? "#ef4444" : "#64748b");
      ctx.beginPath();
      ctx.arc(pX, pY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(v.q < 0 ? "-" : (v.q > 0 ? "+" : "0"), pX, pY);

      var forceScale = Math.max(-95, Math.min(95, v.F * 1.8e7));
      if (Math.abs(forceScale) > 4) {
        drawArrow(ctx, pX + 26, pY, pX + 26, pY + forceScale, "#dc2626");
        ctx.fillStyle = "#dc2626";
        ctx.font = "700 14px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("F_el", pX + 34, pY + forceScale / 2);
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Teilchenbahn im homogenen Kondensatorfeld", 24, 36);
      ctx.font = "15px system-ui, sans-serif";
      ctx.fillText("Feldrichtung: von Plus nach Minus", 24, 62);
      ctx.fillText("Gelbe Kurve: berechnete Bahn bei konstanter horizontaler Geschwindigkeit", 24, 84);

      var finalY = trajectoryPoint(v, exitX, startX, startY, scaleY);
      var hit = pY <= topPlate + 37 || pY >= bottomPlate - 21;
      var willHit = finalY <= topPlate + 37 || finalY >= bottomPlate - 21;
      readout.textContent =
        "q = " + formatNumber(v.q * 1e9, 2) + " nC\n" +
        "U = " + formatNumber(v.U / 1000, 2) + " kV, d = 5,0 cm\n" +
        "E = U/d = " + formatNumber(v.E / 1000, 1) + " kV/m\n" +
        "v_x = " + formatNumber(v.vx / 1000, 0) + " km/s\n" +
        "F_el = q·E = " + formatNumber(v.F * 1e6, 3) + " µN\n" +
        "Modell: x = v_x·t, y = 1/2·a·t² wie beim waagrechten Wurf\n" +
        "Ablenkung: " + (v.F > 0 ? "nach unten" : (v.F < 0 ? "nach oben" : "keine")) + "\n" +
        (hit ? "Treffer: Das Teilchen hat eine Platte erreicht." : (willHit ? "Hinweis: Bei diesen Werten wird das Teilchen eine Platte treffen." : "Das Teilchen verlässt den Kondensator zwischen den Platten."));
    }

    function tick(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;
      var v = values();
      progress = Math.min(1, progress + dt * 0.34 * Math.max(0.4, Math.min(2.2, v.vx / 26000)));
      draw();
      var W = canvas.width;
      var H = canvas.height;
      var left = 110;
      var right = W - 70;
      var topPlate = 100;
      var bottomPlate = H - 105;
      var startX = 45;
      var startY = (topPlate + bottomPlate) / 2;
      var exitX = right - 55;
      var scaleY = trajectoryScale;
      var pX = startX + (progress * (exitX - startX));
      var pY = trajectoryPoint(v, pX, startX, startY, scaleY);
      var hit = pY <= topPlate + 37 || pY >= bottomPlate - 21;
      if (progress >= 1 || hit) {
        running = false;
        if (playBtn) playBtn.textContent = "Start";
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function startStop() {
      running = !running;
      if (playBtn) playBtn.textContent = running ? "Stop" : "Start";
      if (running) {
        var v = values();
        var W = canvas.width;
        var H = canvas.height;
        var right = W - 70;
        var topPlate = 100;
        var bottomPlate = H - 105;
        var startX = 45;
        var startY = (topPlate + bottomPlate) / 2;
        var exitX = right - 55;
        var pX = startX + (progress * (exitX - startX));
        var pY = trajectoryPoint(v, pX, startX, startY, trajectoryScale);
        if (progress >= 1 || pY <= topPlate + 37 || pY >= bottomPlate - 21) progress = 0;
        lastTs = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function restartAtBeginning() {
      progress = 0;
      running = false;
      lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = null;
      if (playBtn) playBtn.textContent = "Start";
      draw();
    }

    function reset() {
      chargeEl.value = "-2";
      voltageEl.value = "2.0";
      fieldEl.value = "40";
      velocityEl.value = "26";
      directionEl.value = "down";
      restartAtBeginning();
    }

    chargeEl.addEventListener("input", restartAtBeginning);
    voltageEl.addEventListener("input", syncFromVoltage);
    fieldEl.addEventListener("input", syncFromField);
    velocityEl.addEventListener("input", restartAtBeginning);
    directionEl.addEventListener("change", restartAtBeginning);
    if (playBtn) playBtn.addEventListener("click", startStop);
    if (resetBtn) resetBtn.addEventListener("click", reset);
    draw();
  }

  function initMagneticTrajectorySim(root) {
    if (!root || (root.dataset && root.dataset.fieldMagneticMounted === "1")) return;

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var chargeEl = find(root, "charge");
    var speedEl = find(root, "speed");
    var fieldEl = find(root, "field");
    var directionEl = find(root, "direction");
    var chargeVal = find(root, "charge-value");
    var speedVal = find(root, "speed-value");
    var fieldVal = find(root, "field-value");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    if (!canvas || !readout || !chargeEl || !speedEl || !fieldEl || !directionEl) return;

    root.dataset.fieldMagneticMounted = "1";
    var ctx = canvas.getContext("2d");
    var particleMass = 1.2e-12;
    var progress = 0;
    var running = false;
    var rafId = null;
    var lastTs = null;

    function values() {
      var q = Number(chargeEl.value) * 1e-9;
      var speed = Number(speedEl.value) * 1000;
      var B = Number(fieldEl.value) * 1e-3;
      var direction = directionEl.value === "out" ? 1 : -1;
      var F = q * speed * B * direction;
      var absF = Math.abs(q) * speed * B;
      var radiusMeters = Math.abs(q) > 1e-18 && B > 1e-12 ? particleMass * speed / (Math.abs(q) * B) : Infinity;
      return { q: q, speed: speed, B: B, direction: direction, F: F, absF: absF, radiusMeters: radiusMeters };
    }

    function visualRadius(v) {
      if (Math.abs(v.q) < 1e-18 || v.B <= 0) return Infinity;
      var speedKm = v.speed / 1000;
      var absChargeNc = Math.max(0.05, Math.abs(v.q) * 1e9);
      var fieldMt = Math.max(0.05, v.B * 1000);
      var radius = 170 * (speedKm / 30) * (2 / absChargeNc) * (8 / fieldMt);
      return Math.max(45, Math.min(1600, radius));
    }

    function syncLabels(v) {
      if (chargeVal) chargeVal.textContent = formatNumber(v.q * 1e9, 1);
      if (speedVal) speedVal.textContent = formatNumber(v.speed / 1000, 0);
      if (fieldVal) fieldVal.textContent = formatNumber(v.B * 1000, 1);
    }

    function curveDirection(v) {
      if (Math.abs(v.q) < 1e-18 || v.B <= 0) return 0;
      return -Math.sign(v.q) * v.direction;
    }

    function drawMagneticSymbol(x, y, out) {
      ctx.strokeStyle = "rgba(30,64,175,.62)";
      ctx.fillStyle = "rgba(30,64,175,.62)";
      ctx.lineWidth = 2;
      if (out) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - 7, y - 7);
        ctx.lineTo(x + 7, y + 7);
        ctx.moveTo(x + 7, y - 7);
        ctx.lineTo(x - 7, y + 7);
        ctx.stroke();
      }
    }

    function positionOnPath(v, angle, startX, startY, exitX, turn, radiusPx) {
      if (turn === 0 || !isFinite(radiusPx)) {
        var x = startX + (exitX - startX) * Math.min(1, angle / (Math.PI * 1.25));
        return { x: x, y: startY };
      }
      var cx = startX;
      var cy = startY + turn * radiusPx;
      return {
        x: cx + radiusPx * Math.sin(angle),
        y: cy - turn * radiusPx * Math.cos(angle)
      };
    }

    function drawPath(v, maxAngle, startX, startY, exitX, turn, radiusPx, color, width, dashed) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (dashed) ctx.setLineDash([7, 7]);
      ctx.beginPath();
      var started = false;
      var step = Math.max(0.025, maxAngle / 180);
      for (var a = 0; a <= maxAngle; a += step) {
        var p = positionOnPath(v, a, startX, startY, exitX, turn, radiusPx);
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      var end = positionOnPath(v, maxAngle, startX, startY, exitX, turn, radiusPx);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = "butt";
    }

    function draw() {
      var v = values();
      syncLabels(v);

      var W = canvas.width;
      var H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      var left = 58;
      var right = W - 56;
      var top = 86;
      var bottom = H - 70;
      var startX = left + 34;
      var startY = (top + bottom) / 2;
      var exitX = right - 34;
      var turn = curveDirection(v);
      var radiusPx = visualRadius(v);
      var maxAngle = turn === 0 ? Math.PI * 1.25 : Math.PI * 2;
      var currentAngle = maxAngle * progress;
      var centerX = startX;
      var centerY = isFinite(radiusPx) ? startY + turn * radiusPx : startY;

      ctx.fillStyle = "rgba(37,99,235,.08)";
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.strokeStyle = "rgba(30,64,175,.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, right - left, bottom - top);

      var density = Math.max(4, Math.min(11, Math.round(3 + v.B * 1000 / 3)));
      for (var row = 0; row < density; row++) {
        for (var col = 0; col < density + 4; col++) {
          var x = left + 34 + col * ((right - left - 68) / Math.max(1, density + 3));
          var y = top + 34 + row * ((bottom - top - 68) / Math.max(1, density - 1));
          drawMagneticSymbol(x, y, v.direction === 1);
        }
      }

      ctx.strokeStyle = "rgba(15,23,42,.18)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(exitX, startY);
      ctx.stroke();
      ctx.setLineDash([]);

      drawPath(v, maxAngle, startX, startY, exitX, turn, radiusPx, "rgba(245,158,11,.24)", 2, true);
      drawPath(v, currentAngle, startX, startY, exitX, turn, radiusPx, "#f59e0b", 5, false);

      var p = positionOnPath(v, currentAngle, startX, startY, exitX, turn, radiusPx);
      ctx.fillStyle = v.q < 0 ? "#2563eb" : (v.q > 0 ? "#ef4444" : "#64748b");
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(v.q < 0 ? "-" : (v.q > 0 ? "+" : "0"), p.x, p.y);

      var vxDir = turn === 0 ? 1 : Math.cos(currentAngle);
      var vyDir = turn === 0 ? 0 : turn * Math.sin(currentAngle);
      var vLen = Math.max(1, Math.hypot(vxDir, vyDir));
      vxDir /= vLen;
      vyDir /= vLen;
      drawArrow(ctx, p.x, p.y, p.x + vxDir * 58, p.y + vyDir * 58, "#0f172a");
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("v", p.x + vxDir * 66, p.y + vyDir * 66);
      if (turn !== 0) {
        var fxDir = centerX - p.x;
        var fyDir = centerY - p.y;
        var fLen = Math.max(1, Math.hypot(fxDir, fyDir));
        fxDir /= fLen;
        fyDir /= fLen;
        drawArrow(ctx, p.x, p.y, p.x + fxDir * 62, p.y + fyDir * 62, "#dc2626");
        ctx.fillStyle = "#dc2626";
        ctx.fillText("F_L", p.x + fxDir * 70, p.y + fyDir * 70);
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Kreisbahn im homogenen Magnetfeld", 24, 36);
      ctx.font = "15px system-ui, sans-serif";
      ctx.fillText(v.direction === 1 ? "Magnetfeld: aus der Fläche heraus (Punkte)" : "Magnetfeld: in die Fläche hinein (Kreuze)", 24, 62);

      readout.textContent =
        "q = " + formatNumber(v.q * 1e9, 2) + " nC\n" +
        "v = " + formatNumber(v.speed / 1000, 0) + " km/s\n" +
        "B = " + formatNumber(v.B * 1000, 1) + " mT\n" +
        "F_L = q·v·B = " + formatNumber(v.F * 1e6, 3) + " µN\n" +
        "Radius: r = m·v/(|q|·B) = " + (isFinite(v.radiusMeters) ? formatNumber(v.radiusMeters, 2) + " m" : "unendlich") + "\n" +
        "Darstellung: größerer Radius bei größerem v, kleinerer Radius bei größerem |q| oder B.\n" +
        (turn === 0 ? "Keine Kreisbahn: Ohne Ladung oder ohne Magnetfeld wirkt keine Lorentzkraft." : "Die Lorentzkraft steht immer senkrecht zur momentanen Bewegungsrichtung. Deshalb ändert sich die Richtung der Geschwindigkeit, aber nicht ihr Betrag.");
    }

    function tick(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;
      var v = values();
      var speedFactor = Math.max(0.35, Math.min(2.5, v.speed / 30000));
      var bendFactor = Math.max(0.25, Math.min(2.2, Math.abs(v.q) * v.B / (2e-9 * 8e-3)));
      progress = Math.min(1, progress + dt * 0.16 * speedFactor * bendFactor);
      draw();
      if (progress >= 1) {
        running = false;
        if (playBtn) playBtn.textContent = "Start";
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function startStop() {
      running = !running;
      if (playBtn) playBtn.textContent = running ? "Stop" : "Start";
      if (running) {
        if (progress >= 1) progress = 0;
        lastTs = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function restartAtBeginning() {
      progress = 0;
      running = false;
      lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = null;
      if (playBtn) playBtn.textContent = "Start";
      draw();
    }

    function reset() {
      chargeEl.value = "2";
      speedEl.value = "30";
      fieldEl.value = "8";
      directionEl.value = "out";
      restartAtBeginning();
    }

    chargeEl.addEventListener("input", restartAtBeginning);
    speedEl.addEventListener("input", restartAtBeginning);
    fieldEl.addEventListener("input", restartAtBeginning);
    directionEl.addEventListener("change", restartAtBeginning);
    if (playBtn) playBtn.addEventListener("click", startStop);
    if (resetBtn) resetBtn.addEventListener("click", reset);
    draw();
  }

  function initHelixTrajectorySim(root) {
    if (!root || (root.dataset && root.dataset.fieldHelixMounted === "1")) return;

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var chargeEl = find(root, "charge");
    var speedEl = find(root, "speed");
    var electricEl = find(root, "electric");
    var magneticEl = find(root, "magnetic");
    var chargeVal = find(root, "charge-value");
    var speedVal = find(root, "speed-value");
    var electricVal = find(root, "electric-value");
    var magneticVal = find(root, "magnetic-value");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    if (!canvas || !readout || !chargeEl || !speedEl || !electricEl || !magneticEl) return;

    root.dataset.fieldHelixMounted = "1";
    var ctx = canvas.getContext("2d");
    var particleMass = 1.2e-12;
    var progress = 0;
    var running = false;
    var rafId = null;
    var lastTs = null;

    function values() {
      var q = Number(chargeEl.value) * 1e-9;
      var speed = Number(speedEl.value) * 1000;
      var E = Number(electricEl.value) * 1000;
      var B = Number(magneticEl.value) * 1e-3;
      var vParallel = speed * 0.55;
      var vPerp = speed * 0.835;
      var radiusMeters = Math.abs(q) > 1e-18 && B > 1e-12 ? particleMass * vPerp / (Math.abs(q) * B) : Infinity;
      var omega = Math.abs(q) > 1e-18 ? Math.abs(q) * B / particleMass : 0;
      var aParallel = q * E / particleMass;
      var axialFactor = Math.max(0.45, Math.min(2.35, 1 + Math.abs(E) / 45000));
      return { q: q, speed: speed, E: E, B: B, vParallel: vParallel, vPerp: vPerp, radiusMeters: radiusMeters, omega: omega, aParallel: aParallel, axialFactor: axialFactor };
    }

    function syncLabels(v) {
      if (chargeVal) chargeVal.textContent = formatNumber(v.q * 1e9, 1);
      if (speedVal) speedVal.textContent = formatNumber(v.speed / 1000, 0);
      if (electricVal) electricVal.textContent = formatNumber(v.E / 1000, 0);
      if (magneticVal) magneticVal.textContent = formatNumber(v.B * 1000, 1);
    }

    function visualRadius(v) {
      if (Math.abs(v.q) < 1e-18 || v.B <= 0) return 0;
      var speedKm = v.vPerp / 1000;
      var absChargeNc = Math.max(0.05, Math.abs(v.q) * 1e9);
      var fieldMt = Math.max(0.05, v.B * 1000);
      var radius = 105 * (speedKm / 25) * (2 / absChargeNc) * (8 / fieldMt);
      return Math.max(22, Math.min(165, radius));
    }

    function pointOnHelix(v, s, left, right, axisY, radiusPx) {
      var axisLength = right - left;
      var dir = Math.abs(v.q) < 1e-18 || v.B <= 0 ? 1 : Math.sign(v.q);
      var electricShift = Math.max(-0.08, Math.min(0.08, v.aParallel / 2.5e8));
      var x = left + axisLength * Math.max(0, Math.min(1, s + electricShift * s * (1 - s)));
      var turns = Math.max(0.35, Math.min(8.0, (Math.abs(v.q) * 1e9) * (v.B * 1000) / (Math.max(6, v.speed / 1000) * v.axialFactor) * 1.18));
      var angle = dir * s * turns * Math.PI * 2;
      var depth = Math.cos(angle);
      var y = axisY + Math.sin(angle) * radiusPx * 0.64;
      return { x: x, y: y, depth: depth, angle: angle, turns: turns };
    }

    function drawHelixSegments(v, maxS, left, right, axisY, radiusPx, future) {
      var step = 0.009;
      for (var pass = -1; pass <= 1; pass += 2) {
        for (var s = 0; s < maxS; s += step) {
          var p1 = pointOnHelix(v, s, left, right, axisY, radiusPx);
          var p2 = pointOnHelix(v, Math.min(maxS, s + step), left, right, axisY, radiusPx);
          var depth = (p1.depth + p2.depth) / 2;
          if ((pass < 0 && depth >= 0) || (pass > 0 && depth < 0)) continue;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          if (future) {
            ctx.strokeStyle = depth >= 0 ? "rgba(245,158,11,.30)" : "rgba(37,99,235,.18)";
            ctx.lineWidth = depth >= 0 ? 2.4 : 1.6;
            ctx.setLineDash([7, 7]);
          } else {
            ctx.strokeStyle = depth >= 0 ? "#f59e0b" : "rgba(37,99,235,.58)";
            ctx.lineWidth = depth >= 0 ? 6 : 3.2;
            ctx.setLineDash([]);
          }
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      ctx.lineCap = "butt";
    }

    function drawFieldArrow(x1, y1, x2, y2, color, label) {
      drawArrow(ctx, x1, y1, x2, y2, color);
      ctx.fillStyle = color;
      ctx.font = "800 14px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(label, x2 + 8, y2 + 4);
    }

    function draw() {
      var v = values();
      syncLabels(v);

      var W = canvas.width;
      var H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      var left = 92;
      var right = W - 90;
      var top = 82;
      var bottom = H - 78;
      var axisY = (top + bottom) / 2;
      var radiusPx = visualRadius(v);
      var current = progress;

      ctx.fillStyle = "rgba(37,99,235,.08)";
      ctx.fillRect(left - 32, top, right - left + 64, bottom - top);
      ctx.strokeStyle = "rgba(30,64,175,.24)";
      ctx.lineWidth = 2;
      ctx.strokeRect(left - 32, top, right - left + 64, bottom - top);

      var bLines = Math.max(4, Math.min(14, Math.round(3 + v.B * 1000 / 1.5)));
      for (var i = 0; i < bLines; i++) {
        var y = top + 32 + i * ((bottom - top - 64) / Math.max(1, bLines - 1));
        drawArrow(ctx, left - 4, y, right + 4, y, "rgba(30,64,175,.42)");
      }

      var eLines = Math.max(0, Math.min(11, Math.round(Math.abs(v.E) / 9000)));
      for (var j = 0; j < eLines; j++) {
        var ey = top + 48 + j * ((bottom - top - 96) / Math.max(1, eLines - 1));
        if (v.E >= 0) {
          drawArrow(ctx, left + 10, ey + 13, right - 10, ey + 13, "rgba(220,38,38,.32)");
        } else {
          drawArrow(ctx, right - 10, ey + 13, left + 10, ey + 13, "rgba(220,38,38,.32)");
        }
      }

      ctx.strokeStyle = "rgba(15,23,42,.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(left, axisY);
      ctx.lineTo(right, axisY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (radiusPx === 0) {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(left, axisY);
        ctx.lineTo(left + (right - left) * current, axisY);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.ellipse((left + right) / 2, axisY + radiusPx * 0.72 + 18, (right - left) / 2, Math.max(12, radiusPx * 0.16), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = "rgba(15,23,42,.16)";
        ctx.lineWidth = 1.5;
        for (var ring = 0.08; ring <= 0.96; ring += 0.12) {
          var rp = pointOnHelix(v, ring, left, right, axisY, radiusPx);
          ctx.beginPath();
          ctx.ellipse(rp.x, axisY, Math.max(8, radiusPx * 0.26), Math.max(10, radiusPx * 0.64), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        drawHelixSegments(v, 1, left, right, axisY, radiusPx, true);
        drawHelixSegments(v, current, left, right, axisY, radiusPx, false);
      }

      var particle = pointOnHelix(v, current, left, right, axisY, radiusPx);
      var size = 11 + 5 * ((particle.depth + 1) / 2);
      ctx.fillStyle = particle.depth > 0 ? "rgba(239,68,68,.96)" : "rgba(37,99,235,.78)";
      if (v.q < 0) ctx.fillStyle = particle.depth > 0 ? "rgba(37,99,235,.96)" : "rgba(239,68,68,.72)";
      if (Math.abs(v.q) < 1e-18) ctx.fillStyle = "#64748b";
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 17px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(v.q < 0 ? "-" : (v.q > 0 ? "+" : "0"), particle.x, particle.y);

      drawFieldArrow(28, 38, 94, 38, "#1d4ed8", "B");
      if (v.E >= 0) {
        drawFieldArrow(28, 64, 94, 64, "#dc2626", "E");
      } else {
        drawFieldArrow(94, 64, 28, 64, "#dc2626", "E");
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Schraubenbahn im kombinierten E- und B-Feld", 24, 118);
      ctx.font = "15px system-ui, sans-serif";
      ctx.fillText("B erzeugt die Kreisbewegung, E verändert die Bewegung entlang der Feldrichtung.", 24, 142);

      readout.textContent =
        "q = " + formatNumber(v.q * 1e9, 2) + " nC\n" +
        "v = " + formatNumber(v.speed / 1000, 0) + " km/s\n" +
        "E = " + formatNumber(v.E / 1000, 1) + " kV/m, B = " + formatNumber(v.B * 1000, 1) + " mT\n" +
        "F_L = q·v_senkrecht·B, Radius r = m·v_senkrecht/(|q|·B)\n" +
        "r = " + (isFinite(v.radiusMeters) ? formatNumber(v.radiusMeters, 2) + " m" : "unendlich") + "\n" +
        "axiale Geschwindigkeit durch |E|: Faktor " + formatNumber(v.axialFactor, 2) + "\n" +
        "Je größer B oder |q| ist, desto enger wird die Schraube. Je größer |E| ist, desto schneller läuft das Teilchen entlang der Achse.";
    }

    function tick(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;
      var v = values();
      var speedFactor = Math.max(0.4, Math.min(2.4, v.speed / 30000));
      progress = Math.min(1, progress + dt * 0.13 * speedFactor * v.axialFactor);
      draw();
      if (progress >= 1) {
        running = false;
        if (playBtn) playBtn.textContent = "Start";
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function startStop() {
      running = !running;
      if (playBtn) playBtn.textContent = running ? "Stop" : "Start";
      if (running) {
        if (progress >= 1) progress = 0;
        lastTs = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function restartAtBeginning() {
      progress = 0;
      running = false;
      lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = null;
      if (playBtn) playBtn.textContent = "Start";
      draw();
    }

    function reset() {
      chargeEl.value = "2";
      speedEl.value = "32";
      electricEl.value = "20";
      magneticEl.value = "8";
      restartAtBeginning();
    }

    chargeEl.addEventListener("input", restartAtBeginning);
    speedEl.addEventListener("input", restartAtBeginning);
    electricEl.addEventListener("input", restartAtBeginning);
    magneticEl.addEventListener("input", restartAtBeginning);
    if (playBtn) playBtn.addEventListener("click", startStop);
    if (resetBtn) resetBtn.addEventListener("click", reset);
    draw();
  }

  function initInductionLab(root) {
    if (!root || (root.dataset && root.dataset.fieldInductionMounted === "1")) return;

    var canvas = find(root, "canvas");
    var readout = find(root, "readout");
    var modeEl = find(root, "mode");
    var magneticEl = find(root, "magnetic");
    var areaEl = find(root, "area");
    var turnsEl = find(root, "turns");
    var rateEl = find(root, "rate");
    var directionEl = find(root, "direction");
    var magneticVal = find(root, "magnetic-value");
    var areaVal = find(root, "area-value");
    var turnsVal = find(root, "turns-value");
    var rateVal = find(root, "rate-value");
    var modeTitle = find(root, "mode-title");
    var modeHelp = find(root, "mode-help");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    if (!canvas || !readout || !modeEl || !magneticEl || !areaEl || !turnsEl || !rateEl || !directionEl) return;

    root.dataset.fieldInductionMounted = "1";
    var ctx = canvas.getContext("2d");
    var phase = 0;
    var running = false;
    var rafId = null;
    var lastTs = null;
    var FIELD_LEFT = 350;
    var FIELD_RIGHT = 700;
    var FIELD_TOP = 62;
    var FIELD_BOTTOM = 305;

    var modeCopy = {
      translate: {
        title: "Schleife hinein- und herausfahren",
        help: "Beim Eintreten wächst die vom Feld durchsetzte Fläche, im vollständig eingetauchten Zustand bleibt sie konstant und beim Austreten nimmt sie wieder ab."
      },
      rotate: {
        title: "Schleife im Magnetfeld drehen",
        help: "Die Fläche bleibt gleich, aber ihre Projektion senkrecht zum Feld ändert sich. Fluss und Spannung sind um eine Viertelperiode verschoben."
      },
      resize: {
        title: "Schleifenfläche verändern",
        help: "Die Schleife bleibt vollständig im Feld. Bei gleichmäßiger Vergrößerung oder Verkleinerung ändert sich der Fluss linear und die Spannung bleibt abschnittsweise konstant."
      },
      "field-change": {
        title: "Magnetfeld zeitlich verändern",
        help: "Die Schleife ruht und ihre Fläche bleibt konstant. Nur die Dichte der Feldsymbole und damit B ändern sich; trotzdem wird eine Spannung induziert."
      }
    };

    function wrap(value) {
      value %= 1;
      return value < 0 ? value + 1 : value;
    }

    function triangle(value) {
      value = wrap(value);
      return value < 0.5 ? value * 2 : (1 - value) * 2;
    }

    function values() {
      return {
        mode: modeEl.value,
        maxB: Number(magneticEl.value) * 1e-3,
        area: Number(areaEl.value) * 1e-4,
        turns: Number(turnsEl.value),
        rate: Number(rateEl.value),
        fieldSign: directionEl.value === "out" ? 1 : -1
      };
    }

    function visualLoopSize(v) {
      var factor = Math.sqrt(v.area / 0.04);
      return {
        width: Math.max(88, Math.min(230, 170 * factor)),
        height: Math.max(78, Math.min(205, 155 * factor))
      };
    }

    function sampleAt(rawPhase, v) {
      var p = wrap(rawPhase);
      var size = visualLoopSize(v);
      var signedB = v.maxB * v.fieldSign;
      var areaPerp = v.area;
      var currentB = signedB;
      var angle = 0;
      var scale = 1;
      var loopX = 505;
      var loopY = (FIELD_TOP + FIELD_BOTTOM) / 2;
      var overlap = 1;

      if (v.mode === "translate") {
        loopX = 105 + p * 810;
        var loopLeft = loopX - size.width / 2;
        var loopRight = loopX + size.width / 2;
        var overlapWidth = Math.max(0, Math.min(loopRight, FIELD_RIGHT) - Math.max(loopLeft, FIELD_LEFT));
        overlap = overlapWidth / size.width;
        areaPerp = v.area * overlap;
      } else if (v.mode === "rotate") {
        angle = p * Math.PI * 2;
        areaPerp = v.area * Math.cos(angle);
      } else if (v.mode === "resize") {
        scale = 0.35 + 0.65 * triangle(p);
        areaPerp = v.area * scale;
      } else if (v.mode === "field-change") {
        currentB = signedB * triangle(p);
      }

      return {
        phase: p,
        B: currentB,
        areaPerp: areaPerp,
        phi: currentB * areaPerp,
        angle: angle,
        scale: scale,
        loopX: loopX,
        loopY: loopY,
        overlap: overlap,
        width: size.width,
        height: size.height
      };
    }

    function stateAt(rawPhase, v) {
      var sample = sampleAt(rawPhase, v);
      var delta = 0.0005;
      var plus = sampleAt(rawPhase + delta, v).phi;
      var minus = sampleAt(rawPhase - delta, v).phi;
      var cycleRate = 0.12 * v.rate;
      var dPhiDt = (plus - minus) / (2 * delta) * cycleRate;
      var voltage = -v.turns * dPhiDt;
      sample.dPhiDt = dPhiDt;
      sample.voltage = voltage;
      sample.cycleRate = cycleRate;
      return sample;
    }

    function syncLabels(v) {
      if (magneticVal) magneticVal.textContent = formatNumber(v.maxB * 1000, 0);
      if (areaVal) areaVal.textContent = formatNumber(v.area * 10000, 0);
      if (turnsVal) turnsVal.textContent = formatNumber(v.turns, 0);
      if (rateVal) rateVal.textContent = formatNumber(v.rate, 2);
      var copy = modeCopy[v.mode];
      if (modeTitle) modeTitle.textContent = copy.title;
      if (modeHelp) modeHelp.textContent = copy.help;
    }

    function drawMagneticSymbol(x, y, sign, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#1d4ed8";
      ctx.fillStyle = "#1d4ed8";
      ctx.lineWidth = 2;
      if (sign >= 0) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 6);
        ctx.lineTo(x + 6, y + 6);
        ctx.moveTo(x + 6, y - 6);
        ctx.lineTo(x - 6, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawField(state, v) {
      ctx.fillStyle = "rgba(37,99,235,.075)";
      ctx.fillRect(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP);
      ctx.strokeStyle = "rgba(30,64,175,.32)";
      ctx.lineWidth = 2;
      ctx.strokeRect(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP);

      var strength = Math.max(0, Math.min(1, Math.abs(state.B) / 0.1));
      var cols = strength === 0 ? 0 : 3 + Math.round(strength * 12);
      var rows = strength === 0 ? 0 : 2 + Math.round(strength * 7);
      for (var row = 0; row < rows; row++) {
        for (var col = 0; col < cols; col++) {
          var x = FIELD_LEFT + 28 + col * ((FIELD_RIGHT - FIELD_LEFT - 56) / Math.max(1, cols - 1));
          var y = FIELD_TOP + 30 + row * ((FIELD_BOTTOM - FIELD_TOP - 60) / Math.max(1, rows - 1));
          drawMagneticSymbol(x, y, state.B >= 0 ? 1 : -1, 0.42 + strength * 0.4);
        }
      }

      ctx.fillStyle = "#1e3a8a";
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.textAlign = "left";
      if (Math.abs(state.B) < 1e-8) {
        ctx.fillText("B = 0", FIELD_LEFT + 12, FIELD_TOP + 22);
      } else {
        ctx.fillText(state.B > 0 ? "B aus der Fläche" : "B in die Fläche", FIELD_LEFT + 12, FIELD_TOP + 22);
      }
    }

    function drawCurrentArrows(x, y, width, height, direction) {
      if (!direction || width < 34 || height < 34) return;
      var left = x - width / 2;
      var right = x + width / 2;
      var top = y - height / 2;
      var bottom = y + height / 2;
      var color = "#dc2626";
      if (direction > 0) {
        drawArrow(ctx, right - 16, top, left + 16, top, color);
        drawArrow(ctx, left, top + 16, left, bottom - 16, color);
        drawArrow(ctx, left + 16, bottom, right - 16, bottom, color);
        drawArrow(ctx, right, bottom - 16, right, top + 16, color);
      } else {
        drawArrow(ctx, left + 16, top, right - 16, top, color);
        drawArrow(ctx, right, top + 16, right, bottom - 16, color);
        drawArrow(ctx, right - 16, bottom, left + 16, bottom, color);
        drawArrow(ctx, left, bottom - 16, left, top + 16, color);
      }
    }

    function drawLoop(state, v) {
      var x = state.loopX;
      var y = state.loopY;
      var width = state.width;
      var height = state.height;

      if (v.mode === "rotate") {
        width = Math.max(8, Math.abs(Math.cos(state.angle)) * state.width);
      } else if (v.mode === "resize") {
        var sideScale = Math.sqrt(state.scale);
        width *= sideScale;
        height *= sideScale;
      }

      ctx.strokeStyle = "#047857";
      ctx.lineWidth = 7;
      ctx.lineJoin = "round";
      ctx.strokeRect(x - width / 2, y - height / 2, width, height);
      ctx.lineJoin = "miter";

      if (v.mode === "translate" && state.overlap > 0 && state.overlap < 1) {
        var loopLeft = x - width / 2;
        var overlapLeft = Math.max(loopLeft, FIELD_LEFT);
        var overlapRight = Math.min(x + width / 2, FIELD_RIGHT);
        ctx.fillStyle = "rgba(5,150,105,.17)";
        ctx.fillRect(overlapLeft, y - height / 2, Math.max(0, overlapRight - overlapLeft), height);
      }

      if (v.mode === "rotate") {
        var depth = Math.sin(state.angle) * 24;
        ctx.strokeStyle = "rgba(4,120,87,.38)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - width / 2, y - height / 2);
        ctx.lineTo(x - width / 2 + depth, y - height / 2 - 14);
        ctx.moveTo(x + width / 2, y - height / 2);
        ctx.lineTo(x + width / 2 + depth, y - height / 2 - 14);
        ctx.stroke();
      }

      if (v.mode === "resize") {
        ctx.fillStyle = "#f59e0b";
        [[x - width / 2, y - height / 2], [x + width / 2, y - height / 2], [x - width / 2, y + height / 2], [x + width / 2, y + height / 2]].forEach(function (point) {
          ctx.beginPath();
          ctx.arc(point[0], point[1], 7, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      var threshold = 1e-5;
      drawCurrentArrows(x, y, width, height, Math.abs(state.voltage) > threshold ? Math.sign(state.voltage) : 0);
    }

    function drawMetrics(state) {
      var x = 732;
      var y = 66;
      var width = 224;
      var height = 238;
      ctx.fillStyle = "rgba(248,250,252,.94)";
      ctx.strokeStyle = "rgba(100,116,139,.35)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 17px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Momentanwerte", x + 14, y + 26);
      ctx.font = "14px ui-monospace, monospace";
      var lines = [
        "B = " + formatNumber(state.B * 1000, 1) + " mT",
        "A⊥ = " + formatNumber(state.areaPerp * 10000, 1) + " cm²",
        "Φ = " + formatNumber(state.phi * 1000, 3) + " mWb",
        "dΦ/dt = " + formatNumber(state.dPhiDt * 1000, 3) + " mWb/s",
        "Uind = " + formatNumber(state.voltage * 1000, 2) + " mV"
      ];
      lines.forEach(function (line, index) {
        ctx.fillText(line, x + 14, y + 56 + index * 25);
      });
      ctx.font = "700 13px system-ui, sans-serif";
      var induced = Math.abs(state.dPhiDt) < 1e-7 ? "kein Gegenfeld" : (state.dPhiDt > 0 ? "Bind in die Fläche" : "Bind aus der Fläche");
      ctx.fillStyle = Math.abs(state.dPhiDt) < 1e-7 ? "#64748b" : "#b91c1c";
      ctx.fillText(induced, x + 14, y + 218);
    }

    function drawGraph(v, y, height, key, color, label, unitFactor, unit) {
      var left = 60;
      var right = 950;
      var top = y;
      var bottom = y + height;
      var samples = [];
      var maxAbs = 0;
      for (var i = 0; i <= 180; i++) {
        var p = i / 180;
        var value = stateAt(p, v)[key] * unitFactor;
        samples.push(value);
        maxAbs = Math.max(maxAbs, Math.abs(value));
      }
      maxAbs = Math.max(maxAbs, 1e-9);
      var mid = (top + bottom) / 2;
      ctx.strokeStyle = "rgba(100,116,139,.34)";
      ctx.lineWidth = 1;
      ctx.strokeRect(left, top, right - left, height);
      ctx.beginPath();
      ctx.moveTo(left, mid);
      ctx.lineTo(right, mid);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      samples.forEach(function (value, index) {
        var x = left + index / 180 * (right - left);
        var py = mid - value / maxAbs * (height * 0.39);
        if (index === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      });
      ctx.stroke();

      var markerX = left + phase * (right - left);
      ctx.strokeStyle = "rgba(15,23,42,.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(markerX, top);
      ctx.lineTo(markerX, bottom);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(label + "  ±" + formatNumber(maxAbs, maxAbs < 0.1 ? 3 : 2) + " " + unit, left + 8, top + 16);
      ctx.fillStyle = "#475569";
      ctx.textAlign = "right";
      ctx.fillText("eine Periode", right - 8, bottom - 7);
    }

    function draw() {
      var v = values();
      var state = stateAt(phase, v);
      syncLabels(v);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(modeCopy[v.mode].title, 24, 32);
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillStyle = "#475569";
      ctx.fillText("Grün: Leiterschleife · Rot: technischer Induktionsstrom · Blau: äußeres Magnetfeld", 24, 53);

      drawField(state, v);
      drawLoop(state, v);
      drawMetrics(state);
      drawGraph(v, 350, 82, "phi", "#2563eb", "magnetischer Fluss Φ", 1000, "mWb");
      drawGraph(v, 456, 82, "voltage", "#ea580c", "Induktionsspannung Uind", 1000, "mV");

      var change = Math.abs(state.dPhiDt) < 1e-7 ? "konstant" : (state.dPhiDt > 0 ? "nimmt zu" : "nimmt ab");
      var currentDirection = Math.abs(state.voltage) < 1e-5 ? "kein Induktionsstrom" : (state.voltage > 0 ? "gegen den Uhrzeigersinn" : "im Uhrzeigersinn");
      var inducedField = Math.abs(state.dPhiDt) < 1e-7 ? "kein induziertes Gegenfeld" : (state.dPhiDt > 0 ? "in die Fläche hinein" : "aus der Fläche heraus");
      readout.textContent =
        modeCopy[v.mode].title + "\n" +
        "Φ = B·A⊥ = " + formatNumber(state.phi * 1000, 4) + " mWb; der Fluss " + change + ".\n" +
        "U_ind = -n·dΦ/dt = " + formatNumber(state.voltage * 1000, 3) + " mV\n" +
        "Technische Stromrichtung: " + currentDirection + ".\n" +
        "Lenz: " + inducedField + ".";
    }

    function tick(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      phase = wrap(phase + dt * 0.12 * Number(rateEl.value));
      draw();
      rafId = window.requestAnimationFrame(tick);
    }

    function startStop() {
      running = !running;
      if (playBtn) playBtn.textContent = running ? "Stop" : "Start";
      if (running) {
        lastTs = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function stopAtBeginning() {
      running = false;
      phase = 0;
      lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = null;
      if (playBtn) playBtn.textContent = "Start";
      draw();
    }

    function reset() {
      modeEl.value = "translate";
      magneticEl.value = "40";
      areaEl.value = "400";
      turnsEl.value = "20";
      rateEl.value = "1";
      directionEl.value = "out";
      stopAtBeginning();
    }

    modeEl.addEventListener("change", stopAtBeginning);
    [magneticEl, areaEl, turnsEl, rateEl].forEach(function (control) {
      control.addEventListener("input", draw);
    });
    directionEl.addEventListener("change", draw);
    if (playBtn) playBtn.addEventListener("click", startStop);
    if (resetBtn) resetBtn.addEventListener("click", reset);
    draw();
  }

  function initLoopVoltageSim(root) {
    if (find(root, "loop")) return;
    root.innerHTML = `
      <div class="loop-voltage-toolbar">
        <div class="loop-voltage-modes" role="group" aria-label="Bewegungsart">
          <button class="wb-btn primary" type="button" data-role="translate" aria-pressed="true">Hinein und heraus</button>
          <button class="wb-btn" type="button" data-role="rotate" aria-pressed="false">Drehen</button>
        </div>
        <label class="loop-voltage-switch"><input type="checkbox" data-role="closed" checked> Mit Last geschlossen</label>
      </div>
      <div class="loop-voltage-parameters">
        <label>Magnetische Flussdichte B <output data-role="field-value"></output><input data-role="field" type="range" min="0" max="200" step="5" value="100"></label>
        <label><span data-role="speed-label">Geschwindigkeit v</span> <output data-role="speed-value"></output><input data-role="speed" type="range" min="5" max="30" value="20"></label>
        <label class="loop-voltage-switch"><input type="checkbox" data-role="reverse"> Magnetfeld umkehren</label>
      </div>
      <div class="loop-voltage-stage">
        <div>
          <svg class="loop-voltage-scene" viewBox="0 0 420 392" role="img" aria-label="Bewegte Leiterschleife mit den Messklemmen A und B und blauen Elektronen">
            <rect data-role="field-zone" x="16" width="388" rx="5" fill="#e1effd"/>
            <g data-role="symbols" fill="#3c77a7" text-anchor="middle" font-size="17" aria-hidden="true"></g>
            <path data-role="axis" stroke="#6e8190" stroke-width="1.5" stroke-dasharray="5 6" fill="none"/>
            <path data-role="loop" stroke="#243444" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path data-role="load" stroke="#9a4c18" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <g data-role="electrons" fill="#1763bc" stroke="#fff" stroke-width="1.4"></g>
            <path data-role="flow-arrows" fill="#1763bc"/>
            <g data-role="terminal-a"><circle r="6.5" fill="#fff" stroke="#243444" stroke-width="2"/><text x="-12" y="-14" text-anchor="end">A</text><text data-role="polarity-a" y="-14" text-anchor="middle"></text></g>
            <g data-role="terminal-b"><circle r="6.5" fill="#fff" stroke="#243444" stroke-width="2"/><text x="12" y="-14">B</text><text data-role="polarity-b" y="-14" text-anchor="middle"></text></g>
            <g data-role="charge" fill="#1763bc" stroke="#fff" stroke-width="1"><circle cx="-5" cy="4" r="3.5"/><circle cx="4" cy="4" r="3.5"/><circle cy="9" r="3.5"/></g>
            <text data-role="field-symbol" x="27" fill="#17476d" font-size="17" font-weight="700"></text>
          </svg>
          <div class="loop-voltage-legend"><span><i></i> Elektronen</span><span><i></i> Last</span></div>
        </div>
        <div class="loop-voltage-meters">
          <dl><div><dt>Spannung U<sub>AB</sub> = V<sub>A</sub> − V<sub>B</sub></dt><dd data-role="voltage"></dd></div>
              <div><dt>Messzeitpunkt</dt><dd data-role="moment"></dd></div></dl>
          <p data-role="status"></p>
          <svg class="loop-voltage-graph" viewBox="0 0 400 175" role="img" aria-label="Spannungs-Zeit-Diagramm mit Markierung des aktuellen Messzeitpunkts">
            <path d="M58 29V139H382 M58 84H382" fill="none" stroke="#98a8b8" stroke-width="1.4"/>
            <g fill="#273e51" font-size="14"><text x="14" y="20">mV</text><text x="48" y="89" text-anchor="end">0</text><text x="48" y="44" text-anchor="end" data-role="graph-high"></text><text x="48" y="134" text-anchor="end" data-role="graph-low"></text><text x="58" y="160">0</text><text x="382" y="160" text-anchor="end" data-role="graph-time"></text></g>
            <path data-role="graph-line" fill="none" stroke="#b7480f" stroke-width="2.7" stroke-linejoin="round"/>
            <path data-role="graph-cursor" fill="none" stroke="#1f354a" stroke-width="1.5" stroke-dasharray="4 4"/>
            <circle data-role="graph-point" r="4.5" fill="#b7480f" stroke="#fff" stroke-width="1.4"/>
          </svg>
        </div>
      </div>
      <div class="loop-voltage-playback">
        <label>Messzeitpunkt<input data-role="progress" type="range" min="0" max="1000" value="0"></label>
        <div class="wb-row"><button class="wb-btn primary" type="button" data-role="play">Start</button><button class="wb-btn" type="button" data-role="reset">Zurücksetzen</button></div>
      </div>`;

    const nodes = Object.fromEntries([...root.querySelectorAll("[data-role]")].map(el => [el.dataset.role, el]));
    const svg = "http://www.w3.org/2000/svg";
    const width = 0.12;
    const height = 0.10;
    const scale = 800;
    const startY = 72;
    const fieldTop = 125;
    const fieldBottom = 269;
    const distance = 0.34;
    const halfHeight = height * scale / 2;
    const halfWidth = width * scale / 2;
    const changes = [fieldTop - halfHeight, fieldTop + halfHeight, fieldBottom - halfHeight, fieldBottom + halfHeight]
      .map(y => (y - startY) / (distance * scale));
    const corners = [[-22, -halfHeight], [-halfWidth, -halfHeight], [-halfWidth, halfHeight],
      [halfWidth, halfHeight], [halfWidth, -halfHeight], [22, -halfHeight]];
    const bridge = [corners[5], [12, -halfHeight], [8, -halfHeight - 5], [4, -halfHeight + 5],
      [0, -halfHeight - 5], [-4, -halfHeight + 5], [-8, -halfHeight - 5], [-12, -halfHeight], corners[0]];
    const track = corners.concat(bridge.slice(1));
    const lengths = track.slice(1).map(([x,y], i) => Math.hypot(x - track[i][0], y - track[i][1]));
    const perimeter = lengths.reduce((sum, length) => sum + length, 0);
    const particles = Array.from({length: 17}, () => {
      const dot = document.createElementNS(svg, "circle");
      dot.setAttribute("r", "4.1");
      nodes.electrons.appendChild(dot);
      return dot;
    });
    const phases = ["Außerhalb", "Eintritt ins Feld", "Ganz im Feld", "Austritt aus dem Feld", "Außerhalb"];
    let mode = "translate", phase = 0, drift = 0, running = false, frame = 0, lastTime = null;
    let fieldKey = "", graphKey = "";

    function model() {
      const B = Number(nodes.field.value) / 1000 * (nodes.reverse.checked ? 1 : -1);
      const speed = Number(nodes.speed.value) / 100;
      const omega = 2 * Math.PI * speed;
      const rotating = mode === "rotate";
      const peak = Math.abs(B) * width * (rotating ? height * omega : speed);
      return {B, speed, omega, rotating, peak, duration: rotating ? 1 / speed : distance / speed};
    }

    // The path through the wire from A to B is counterclockwise at zero angle.
    // The open terminal voltage V_A - V_B has the opposite sign to the emf along that path.
    function voltageAt(p, m) {
      if (m.rotating) return -m.B * width * height * m.omega * Math.sin(p * 2 * Math.PI);
      const sign = p >= changes[0] && p < changes[1] ? 1 : p >= changes[2] && p < changes[3] ? -1 : 0;
      return m.B * width * m.speed * sign;
    }

    function project([x,y], angle, cy) {
      const depth = x * Math.sin(angle);
      return [210 + x * Math.cos(angle) + depth * 0.38, cy + y + depth * 0.48];
    }

    function pathThrough(points, angle, cy) {
      return points.map((point, i) => (i ? "L" : "M") + project(point, angle, cy).join(" ")).join(" ");
    }

    function dotAt(offset) {
      let s = ((offset % 1 + 1) % 1) * perimeter;
      let i = 0;
      while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
      const t = s / lengths[i];
      return [track[i][0] + (track[i+1][0] - track[i][0]) * t, track[i][1] + (track[i+1][1] - track[i][1]) * t];
    }

    function drawField(m) {
      const key = mode + ":" + m.B;
      if (key === fieldKey) return;
      fieldKey = key;
      const top = m.rotating ? 46 : fieldTop;
      const bottom = m.rotating ? 353 : fieldBottom;
      nodes["field-zone"].setAttribute("y", top);
      nodes["field-zone"].setAttribute("height", bottom - top);
      nodes["field-zone"].setAttribute("opacity", m.B ? "1" : "0");
      nodes["field-symbol"].setAttribute("y", top + 23);
      const glyph = m.B < 0 ? "⊗" : "⊙";
      nodes["field-symbol"].textContent = m.B ? "B " + glyph : "B = 0";
      const marks = [];
      const step = 49 - Math.abs(m.B) * 100;
      if (m.B) for (let y = top + 47; y < bottom - 8; y += step) {
        for (let x = 39; x <= 388; x += step) marks.push(`<text x="${x}" y="${y}">${glyph}</text>`);
      }
      nodes.symbols.innerHTML = marks.join("");
      nodes.axis.setAttribute("d", m.rotating ? "M210 89V305" : "");
    }

    function drawGraph(m, voltage) {
      const key = mode + ":" + m.B + ":" + m.speed;
      const x = p => 58 + 324 * p;
      const y = u => 84 - 44 * u / (m.peak || 1);
      if (key !== graphKey) {
        graphKey = key;
        const points = [];
        if (m.rotating) {
          for (let i = 0; i <= 160; i++) points.push([i / 160, voltageAt(i / 160, m)]);
        } else {
          const edges = [0, ...changes, 1];
          for (let i = 0; i < edges.length - 1; i++) {
            const u = voltageAt((edges[i] + edges[i + 1]) / 2, m);
            points.push([edges[i],u],[edges[i+1],u]);
          }
        }
        nodes["graph-line"].setAttribute("d", points.map(([p,u],i) => (i ? "L" : "M") + x(p) + " " + y(u)).join(" "));
        nodes["graph-high"].textContent = m.peak ? "+" + formatNumber(m.peak * 1000, 1) : "";
        nodes["graph-low"].textContent = m.peak ? "−" + formatNumber(m.peak * 1000, 1) : "";
        nodes["graph-time"].textContent = formatNumber(m.duration, 2) + " s";
      }
      const cx = x(phase);
      nodes["graph-cursor"].setAttribute("d", `M${cx} 29V139`);
      nodes["graph-point"].setAttribute("cx", cx);
      nodes["graph-point"].setAttribute("cy", y(voltage));
    }

    function draw() {
      const m = model();
      const closed = nodes.closed.checked;
      const raw = voltageAt(phase, m);
      const u = Math.abs(raw) < 1e-9 ? 0 : raw;
      const angle = m.rotating ? phase * 2 * Math.PI : 0;
      const cy = m.rotating ? 197 : startY + phase * distance * scale;
      const direction = u < 0 ? "B → A im Draht" : "A → B im Draht";
      drawField(m);
      nodes.loop.setAttribute("d", pathThrough(corners, angle, cy));
      nodes.load.setAttribute("d", closed ? pathThrough(bridge, angle, cy) : "");
      [["a", corners[0], u], ["b", corners[5], -u]].forEach(([which, point, sign]) => {
        const [x, y] = project(point, angle, cy);
        nodes["terminal-" + which].setAttribute("transform", `translate(${x} ${y})`);
        nodes["polarity-" + which].textContent = sign > 0 ? "+" : sign < 0 ? "−" : "";
        nodes["polarity-" + which].setAttribute("fill", sign > 0 ? "#9a400c" : "#155ab5");
      });
      particles.forEach((dot,i) => {
        const [x,y] = project(dotAt(i / particles.length + drift), angle, cy);
        dot.setAttribute("cx", x);
        dot.setAttribute("cy", y);
      });
      nodes.electrons.setAttribute("opacity", closed ? "1" : "0");
      const sign = Math.sign(u);
      const arrow = (x, d) => pathThrough([[x, d * 8], [x - 4, -d * 3], [x + 4, -d * 3]], angle, cy) + "Z";
      nodes["flow-arrows"].setAttribute("d", closed && sign ? arrow(-halfWidth-11, sign) + arrow(halfWidth+11, -sign) : "");
      if (!closed && sign) {
        const [x,y] = project(u < 0 ? corners[0] : corners[5], angle, cy);
        nodes.charge.setAttribute("transform", `translate(${x} ${y})`);
      }
      nodes.charge.setAttribute("opacity", !closed && sign ? "1" : "0");
      nodes.voltage.textContent = (u > 0 ? "+" : u < 0 ? "−" : "") + formatNumber(Math.abs(u) * 1000, 2) + " mV";
      nodes.moment.textContent = m.rotating ? `${formatNumber(phase * 360, 0)}° · ${formatNumber(phase * m.duration, 2)} s`
        : phases[changes.filter(edge => phase >= edge).length] + " · " + formatNumber(phase * m.duration, 2) + " s";
      nodes.status.textContent = !u ? "Keine Induktionsspannung und kein Induktionsstrom."
        : closed ? "Elektronen fließen " + direction + "; über die Last geht es zurück."
        : "Die Klemmen haben unterschiedliche Polung. Kein dauerhafter Elektronenfluss im offenen Kreis.";
      nodes["field-value"].textContent = formatNumber(Math.abs(m.B) * 1000, 0) + " mT";
      nodes["speed-value"].textContent = m.rotating ? formatNumber(m.speed, 2) + " Hz" : formatNumber(m.speed * 100, 0) + " cm/s";
      nodes.progress.setAttribute("aria-valuetext", nodes.moment.textContent);
      drawGraph(m, u);
    }

    function pause() {
      running = false;
      lastTime = null;
      window.cancelAnimationFrame(frame);
      nodes.play.textContent = "Start";
    }

    function tick(ts) {
      if (!running) return;
      const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.06);
      lastTime = ts;
      const m = model();
      if (nodes.closed.checked) drift += dt * 80 * voltageAt(phase, m);
      phase += dt / m.duration;
      phase = m.rotating ? phase % 1 : Math.min(1, phase);
      nodes.progress.value = Math.round(phase * 1000);
      draw();
      if (!m.rotating && phase === 1) pause();
      else frame = window.requestAnimationFrame(tick);
    }

    function setMode(next) {
      pause();
      mode = next;
      phase = drift = 0;
      nodes.progress.value = "0";
      nodes.speed.min = mode === "rotate" ? "15" : "5";
      nodes.speed.max = mode === "rotate" ? "100" : "30";
      nodes.speed.value = mode === "rotate" ? "35" : "20";
      nodes["speed-label"].textContent = mode === "rotate" ? "Drehfrequenz f" : "Geschwindigkeit v";
      ["translate", "rotate"].forEach(key => {
        nodes[key].setAttribute("aria-pressed", String(mode === key));
        nodes[key].classList.toggle("primary", mode === key);
      });
      draw();
    }

    nodes.translate.addEventListener("click", () => { if (mode !== "translate") setMode("translate"); });
    nodes.rotate.addEventListener("click", () => { if (mode !== "rotate") setMode("rotate"); });
    ["field", "speed", "reverse", "closed"].forEach(key => nodes[key].addEventListener("input", draw));
    nodes.progress.addEventListener("input", () => {
      pause();
      phase = Number(nodes.progress.value) / 1000;
      draw();
    });
    nodes.play.addEventListener("click", () => {
      if (running) { pause(); return; }
      if (phase === 1) phase = 0;
      running = true;
      nodes.play.textContent = "Pause";
      frame = window.requestAnimationFrame(tick);
    });
    nodes.reset.addEventListener("click", () => {
      nodes.field.value = "100";
      nodes.reverse.checked = false;
      nodes.closed.checked = true;
      setMode("translate");
    });
    draw();
  }

  function initElectrostaticShieldingSim(root) {
    if (!root || (root.dataset && root.dataset.electrostaticShieldingMounted === "1")) return;
    root.innerHTML = [
      '<div class="field-sim-grid">',
        '<div class="field-sim-controls">',
          '<h3>Abschirmung untersuchen</h3>',
          '<label>Anordnung</label>',
          '<select data-role="shield-mode">',
            '<option value="grid">Metallgitter zwischen Platte und Probe</option>',
            '<option value="cage">Geschlossener Faraday-Käfig</option>',
          '</select>',
          '<label>Vorzeichen der Platte</label>',
          '<select data-role="shield-polarity"><option value="positive">positiv</option><option value="negative">negativ</option></select>',
          '<label>Äußere Feldstärke</label>',
          '<input data-role="shield-strength" type="range" min="1" max="5" value="3" step="1">',
          '<div class="field-sim-mono">E außen = <span data-role="shield-strength-value">3</span> relative Einheiten</div>',
          '<label>Feinheit des Gitters</label>',
          '<input data-role="shield-mesh" type="range" min="3" max="12" value="7" step="1">',
          '<div class="field-sim-mono">Querstreben = <span data-role="shield-mesh-value">7</span></div>',
          '<label class="field-mini-check"><input data-role="shield-grounded" type="checkbox" checked> Leiter erden</label>',
          '<div class="field-sim-note"><strong>Modellgrenze</strong><p>Die Prozentangabe ist ein qualitativer Vergleich, kein Messwert. Entscheidend ist: Ein Gitter schwächt das Feld; eine geschlossene leitende Hülle hält ihre ladungsfreie Höhlung im elektrostatischen Gleichgewicht feldfrei.</p></div>',
        '</div>',
        '<div>',
          '<canvas data-role="canvas" width="840" height="420" aria-label="Simulation zur elektrostatischen Abschirmung durch Metallgitter und Faraday-Käfig"></canvas>',
          '<div class="field-sim-mono" data-role="readout" aria-live="polite"></div>',
        '</div>',
      '</div>'
    ].join("");

    var canvas = find(root, "canvas");
    var modeEl = find(root, "shield-mode");
    var polarityEl = find(root, "shield-polarity");
    var strengthEl = find(root, "shield-strength");
    var strengthValue = find(root, "shield-strength-value");
    var meshEl = find(root, "shield-mesh");
    var meshValue = find(root, "shield-mesh-value");
    var groundedEl = find(root, "shield-grounded");
    var readout = find(root, "readout");
    if (!canvas || !modeEl || !polarityEl || !strengthEl || !meshEl || !groundedEl || !readout) return;

    root.dataset.electrostaticShieldingMounted = "1";
    var requestedMode = root.getAttribute("data-default-mode");
    if (requestedMode === "cage") modeEl.value = "cage";
    var ctx = canvas.getContext("2d");

    function signFor(side) {
      var positiveSource = polarityEl.value === "positive";
      if (side === "near") return positiveSource ? "−" : "+";
      return positiveSource ? "+" : "−";
    }

    function drawGround(x, y) {
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 18); ctx.stroke();
      [18, 12, 6].forEach(function (width, index) {
        ctx.beginPath(); ctx.moveTo(x - width / 2, y + 18 + index * 6); ctx.lineTo(x + width / 2, y + 18 + index * 6); ctx.stroke();
      });
    }

    function drawSourcePlate() {
      ctx.fillStyle = "#475569";
      ctx.fillRect(72, 70, 22, 280);
      ctx.fillStyle = polarityEl.value === "positive" ? "#b91c1c" : "#1d4ed8";
      ctx.font = "bold 26px system-ui";
      ctx.textAlign = "center";
      for (var y = 105; y <= 325; y += 44) ctx.fillText(polarityEl.value === "positive" ? "+" : "−", 83, y);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 15px system-ui";
      ctx.fillText("geladene Platte", 83, 382);
    }

    function drawFieldSegment(x1, x2, y, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      var color = "#0e7490";
      if (polarityEl.value === "positive") drawArrow(ctx, x1, y, x2, y, color);
      else drawArrow(ctx, x2, y, x1, y, color);
      ctx.restore();
    }

    function drawGrid(strength, mesh, grounded) {
      var x = 425;
      var attenuation = grounded ? Math.max(0.08, 0.46 - mesh * 0.032) : Math.max(0.24, 0.68 - mesh * 0.03);
      var lineCount = 4 + strength * 3;
      for (var i = 0; i < lineCount; i++) {
        var y = 80 + i * 260 / Math.max(1, lineCount - 1);
        drawFieldSegment(105, x - 20, y, 0.92);
        drawFieldSegment(x + 20, 760, y, attenuation);
      }
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x, 350); ctx.stroke();
      ctx.lineWidth = 3;
      for (var j = 0; j < mesh; j++) {
        var gy = 72 + j * 266 / Math.max(1, mesh - 1);
        ctx.beginPath(); ctx.moveTo(x - 42, gy); ctx.lineTo(x + 42, gy); ctx.stroke();
      }
      ctx.font = "bold 18px system-ui";
      ctx.fillStyle = signFor("near") === "−" ? "#1d4ed8" : "#b91c1c";
      ctx.fillText(signFor("near"), x - 17, 48);
      ctx.fillStyle = signFor("far") === "−" ? "#1d4ed8" : "#b91c1c";
      ctx.fillText(signFor("far"), x + 17, 48);
      if (grounded) drawGround(x, 352);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 15px system-ui";
      ctx.fillText("Metallgitter", x, 395);
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath(); ctx.arc(720, 210, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 14px system-ui";
      ctx.fillText("Probe", 720, 244);
      if (attenuation > 0.12) drawArrow(ctx, 690, 210, 690 + (polarityEl.value === "positive" ? 42 : -42), 210, "#7c3aed");
      return attenuation;
    }

    function drawCage(strength, grounded) {
      var left = 350, top = 75, width = 360, height = 270;
      var lineCount = 4 + strength * 3;
      for (var i = 0; i < lineCount; i++) {
        var y = 90 + i * 240 / Math.max(1, lineCount - 1);
        drawFieldSegment(105, left - 14, y, 0.92);
      }
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 16;
      ctx.strokeRect(left, top, width, height);
      ctx.font = "bold 18px system-ui";
      ctx.fillStyle = signFor("near") === "−" ? "#1d4ed8" : "#b91c1c";
      for (var yq = 120; yq <= 300; yq += 45) ctx.fillText(signFor("near"), left - 20, yq);
      if (!grounded) {
        ctx.fillStyle = signFor("far") === "−" ? "#1d4ed8" : "#b91c1c";
        for (var yr = 120; yr <= 300; yr += 45) ctx.fillText(signFor("far"), left + width + 20, yr);
      }
      if (grounded) drawGround(left + width / 2, top + height + 8);
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath(); ctx.arc(left + width / 2, top + height / 2, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 15px system-ui";
      ctx.fillText("E innen ≈ 0", left + width / 2, top + height / 2 + 48);
      ctx.fillText("geschlossene Metallhülle", left + width / 2, 395);
      return 0;
    }

    function draw() {
      var strength = Number(strengthEl.value);
      var mesh = Number(meshEl.value);
      var grounded = groundedEl.checked;
      strengthValue.textContent = String(strength);
      meshValue.textContent = String(mesh);
      meshEl.disabled = modeEl.value === "cage";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawSourcePlate();
      var attenuation = modeEl.value === "cage" ? drawCage(strength, grounded) : drawGrid(strength, mesh, grounded);
      if (modeEl.value === "cage") {
        readout.textContent = "Geschlossene Hülle: In der ladungsfreien Höhlung gilt im elektrostatischen Gleichgewicht E ≈ 0. Eine Erdung ist dafür nicht zwingend; sie legt zusätzlich das Potenzial fest und ermöglicht Ladungsaustausch.";
      } else {
        readout.textContent = "Metallgitter: qualitative Restfeldstärke hinter dem Gitter etwa " + Math.round(attenuation * 100) + " %. Kleinere Öffnungen und Erdung verbessern die Abschirmung.";
      }
    }

    [modeEl, polarityEl].forEach(function (control) { control.addEventListener("change", draw); });
    [strengthEl, meshEl].forEach(function (control) { control.addEventListener("input", draw); });
    groundedEl.addEventListener("change", draw);
    draw();
  }

  function initCandleFlameSim(root) {
    if (!root || (root.dataset && root.dataset.candleFlameMounted === "1")) return;
    root.innerHTML = [
      '<div class="field-sim-grid">',
        '<div class="field-sim-controls">',
          '<h3>Kerzenflamme im elektrischen Feld</h3>',
          '<label>Ladung des Stabs</label>',
          '<select data-role="flame-polarity"><option value="negative">negativ</option><option value="positive">positiv</option></select>',
          '<label>Form des Leiters</label>',
          '<select data-role="flame-shape"><option value="blunt">abgerundeter Stab</option><option value="sharp">scharfe Metallspitze</option></select>',
          '<label>Feldstärke</label>',
          '<input data-role="flame-strength" type="range" min="1" max="5" value="3" step="1">',
          '<div class="field-sim-mono">Stärke = <span data-role="flame-strength-value">3</span></div>',
          '<div class="field-mini-actions"><button class="wb-btn primary" type="button" data-role="play">Start</button><button class="wb-btn" type="button" data-role="reset">Zurücksetzen</button></div>',
          '<div class="field-sim-note"><strong>Vergleiche</strong><p>Beim abgerundeten Stab steht die Kraft auf die Ladungsträger der Flamme im Vordergrund. An der Spitze kann zusätzlich ein Ionenwind entstehen, der die Flamme vom Leiter wegdrückt.</p></div>',
        '</div>',
        '<div>',
          '<canvas data-role="canvas" width="840" height="420" aria-label="Animation einer Kerzenflamme neben einem geladenen Stab oder einer geladenen Metallspitze"></canvas>',
          '<div class="field-sim-mono" data-role="readout" aria-live="polite"></div>',
        '</div>',
      '</div>'
    ].join("");

    var canvas = find(root, "canvas");
    var polarityEl = find(root, "flame-polarity");
    var shapeEl = find(root, "flame-shape");
    var strengthEl = find(root, "flame-strength");
    var strengthValue = find(root, "flame-strength-value");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    var readout = find(root, "readout");
    if (!canvas || !polarityEl || !shapeEl || !strengthEl || !playBtn || !resetBtn || !readout) return;

    root.dataset.candleFlameMounted = "1";
    var ctx = canvas.getContext("2d");
    var running = false;
    var phase = 0;
    var lastTs = null;
    var rafId = null;

    function flameBend(strength) {
      if (shapeEl.value === "sharp") return 20 + strength * 15;
      return (polarityEl.value === "negative" ? -1 : 1) * strength * 12;
    }

    function drawFlame(baseX, baseY, bend, flicker) {
      var tipX = baseX + bend + flicker;
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(baseX - 30, baseY);
      ctx.bezierCurveTo(baseX - 48, baseY - 65, tipX - 18, baseY - 135, tipX, baseY - 185);
      ctx.bezierCurveTo(tipX + 34, baseY - 120, baseX + 48, baseY - 62, baseX + 30, baseY);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#2563eb";
      ctx.beginPath();
      ctx.moveTo(baseX - 11, baseY - 4);
      ctx.quadraticCurveTo(baseX + bend * 0.25, baseY - 62, baseX + 10, baseY - 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#dc2626";
      ctx.font = "bold 14px system-ui";
      for (var i = 0; i < 4; i++) ctx.fillText("+", baseX - 12 + i * 9 + bend * 0.28, baseY - 55 - i * 21);
    }

    function draw() {
      var strength = Number(strengthEl.value);
      var bend = flameBend(strength);
      var flicker = running ? Math.sin(phase * 7) * 5 : 0;
      strengthValue.textContent = String(strength);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 30; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(35, 205); ctx.lineTo(shapeEl.value === "sharp" ? 245 : 225, 205); ctx.stroke();
      var fieldLineCount = 3 + strength * 2;
      for (var fieldLine = 0; fieldLine < fieldLineCount; fieldLine++) {
        var fieldY = 112 + fieldLine * 184 / Math.max(1, fieldLineCount - 1);
        if (polarityEl.value === "positive") drawArrow(ctx, tip + 18, fieldY, 590, fieldY, "rgba(14,116,144,.48)");
        else drawArrow(ctx, 590, fieldY, tip + 18, fieldY, "rgba(14,116,144,.48)");
      }
      if (shapeEl.value === "sharp") {
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(225, 190); ctx.lineTo(270, 205); ctx.lineTo(225, 220); ctx.stroke();
      }
      ctx.fillStyle = polarityEl.value === "positive" ? "#b91c1c" : "#1d4ed8";
      ctx.font = "bold 30px system-ui";
      ctx.fillText(polarityEl.value === "positive" ? "+" : "−", 120, 165);
      var tip = shapeEl.value === "sharp" ? 270 : 240;
      var ionColor = polarityEl.value === "positive" ? "#ef4444" : "#3b82f6";
      if (shapeEl.value === "sharp") {
        for (var i = 0; i < 8; i++) {
          var progress = ((phase * 0.55 + i / 8) % 1);
          var x = tip + progress * 390;
          var y = 205 + Math.sin(i * 2.1 + phase * 2) * (18 + progress * 28);
          ctx.fillStyle = ionColor; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.font = "bold 10px system-ui"; ctx.fillText(polarityEl.value === "positive" ? "+" : "−", x - 3, y + 3);
        }
        drawArrow(ctx, 300, 285, 575, 285, "#0e7490");
        ctx.fillStyle = "#0f172a"; ctx.font = "bold 14px system-ui"; ctx.fillText("Ionenwind", 430, 310);
      }
      ctx.fillStyle = "#d97706"; ctx.fillRect(630, 315, 70, 80);
      ctx.fillStyle = "#1f2937"; ctx.fillRect(662, 300, 6, 24);
      drawFlame(665, 315, bend, flicker);
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 15px system-ui";
      ctx.fillText(shapeEl.value === "sharp" ? "Spitzenentladung" : "Kraft auf Ionen", 150, 375);
      if (shapeEl.value === "sharp") {
        readout.textContent = "Scharfe Spitze: Das starke Feld ionisiert Luft. Der Ionenwind drückt die Flamme nach rechts, unabhängig davon, ob die Spitze positiv oder negativ geladen ist.";
      } else if (polarityEl.value === "negative") {
        readout.textContent = "Negativer Stab: Die in der Flamme häufig dominierenden positiven Ionen werden zum Stab gezogen. Die Flamme neigt sich zum Stab.";
      } else {
        readout.textContent = "Positiver Stab: Positive Ionen der Flamme werden abgestoßen. Die Flamme neigt sich vom Stab weg.";
      }
    }

    function frame(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      phase += Math.min(0.04, (ts - lastTs) / 1000) * Number(strengthEl.value);
      lastTs = ts;
      draw();
      rafId = window.requestAnimationFrame(frame);
    }

    function toggle() {
      running = !running;
      playBtn.textContent = running ? "Stopp" : "Start";
      lastTs = null;
      if (running) rafId = window.requestAnimationFrame(frame);
      else if (rafId) window.cancelAnimationFrame(rafId);
      draw();
    }

    function reset() {
      running = false; phase = 0; lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      polarityEl.value = "negative"; shapeEl.value = "blunt"; strengthEl.value = "3"; playBtn.textContent = "Start"; draw();
    }

    [polarityEl, shapeEl].forEach(function (control) { control.addEventListener("change", draw); });
    strengthEl.addEventListener("input", draw);
    playBtn.addEventListener("click", toggle);
    resetBtn.addEventListener("click", reset);
    draw();
  }

  function initElectrostaticPropellerSim(root) {
    if (!root || (root.dataset && root.dataset.electrostaticPropellerMounted === "1")) return;
    root.innerHTML = [
      '<div class="field-sim-grid">',
        '<div class="field-sim-controls">',
          '<h3>Elektrostatischer Propeller</h3>',
          '<label>Ladung des Propellers</label>',
          '<select data-role="propeller-polarity"><option value="positive">positiv</option><option value="negative">negativ</option></select>',
          '<label>Enden der Rotorblätter</label>',
          '<select data-role="propeller-tips"><option value="sharp">geschwungen, mit feiner Spitze</option><option value="round">geschwungen, vollständig abgerundet</option></select>',
          '<label>Feldstärke an den Spitzen</label>',
          '<input data-role="propeller-strength" type="range" min="1" max="5" value="3" step="1">',
          '<div class="field-sim-mono">Stärke = <span data-role="propeller-strength-value">3</span></div>',
          '<div class="field-mini-actions"><button class="wb-btn primary" type="button" data-role="play">Start</button><button class="wb-btn" type="button" data-role="reset">Zurücksetzen</button></div>',
          '<div class="field-sim-note"><strong>Prüfe die Richtung</strong><p>Drei geschwungene Rotorblätter enden jeweils in einer kurzen Entladungsspitze. Die Ionen verlassen die Spitzen tangential. Die Reaktionskraft zeigt entgegengesetzt und dreht den Propeller.</p></div>',
        '</div>',
        '<div>',
          '<canvas data-role="canvas" width="840" height="420" aria-label="Animation eines elektrostatischen Propellers mit Ionenwind"></canvas>',
          '<div class="field-sim-mono" data-role="readout" aria-live="polite"></div>',
        '</div>',
      '</div>'
    ].join("");

    var canvas = find(root, "canvas");
    var polarityEl = find(root, "propeller-polarity");
    var tipsEl = find(root, "propeller-tips");
    var strengthEl = find(root, "propeller-strength");
    var strengthValue = find(root, "propeller-strength-value");
    var playBtn = find(root, "play");
    var resetBtn = find(root, "reset");
    var readout = find(root, "readout");
    if (!canvas || !polarityEl || !tipsEl || !strengthEl || !playBtn || !resetBtn || !readout) return;

    root.dataset.electrostaticPropellerMounted = "1";
    var ctx = canvas.getContext("2d");
    var running = false;
    var angle = 0;
    var ionPhase = 0;
    var lastTs = null;
    var rafId = null;

    function draw() {
      var sharp = tipsEl.value === "sharp";
      var strength = Number(strengthEl.value);
      var cx = 430, cy = 210;
      strengthValue.textContent = String(strength);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, 385); ctx.stroke();
      var ionColor = polarityEl.value === "positive" ? "#ef4444" : "#3b82f6";
      for (var arm = 0; arm < 3; arm++) {
        var theta = angle + arm * Math.PI * 2 / 3;
        var ux = Math.cos(theta), uy = Math.sin(theta);
        var tx = -uy, ty = ux;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(theta);
        ctx.fillStyle = "#0f766e";
        ctx.strokeStyle = "#134e4a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(14, -13);
        ctx.bezierCurveTo(54, -30, 108, -30, 142, 14);
        ctx.bezierCurveTo(114, 13, 62, 30, 14, 13);
        ctx.quadraticCurveTo(5, 0, 14, -13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        var tipX = cx + ux * 142 + tx * 14;
        var tipY = cy + uy * 142 + ty * 14;
        if (sharp) {
          ctx.strokeStyle = "#334155";
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX + tx * 20, tipY + ty * 20);
          ctx.stroke();
          tipX += tx * 20;
          tipY += ty * 20;
        }
        ctx.fillStyle = ionColor; ctx.font = "bold 17px system-ui";
        ctx.fillText(polarityEl.value === "positive" ? "+" : "−", cx + ux * 96 + tx * 8 - 5, cy + uy * 96 + ty * 8 + 5);
        if (sharp) {
          var particleCount = 2 + strength;
          for (var p = 0; p < particleCount; p++) {
            var distance = 18 + ((ionPhase * 70 + p * (115 / particleCount)) % 115);
            var px = tipX + tx * distance, py = tipY + ty * distance;
            ctx.fillStyle = ionColor; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
          }
          drawArrow(ctx, tipX + tx * 10, tipY + ty * 10, tipX + tx * 76, tipY + ty * 76, "#0e7490");
        }
      }
      ctx.fillStyle = "#475569"; ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#cbd5e1"; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 15px system-ui"; ctx.textAlign = "center";
      ctx.fillText(sharp ? "Ionenstrom: gegen den Uhrzeigersinn" : "Kaum Spitzenentladung", cx, 35);
      ctx.fillText(sharp ? "Reaktion und Drehung: im Uhrzeigersinn" : "Kein nennenswertes Drehmoment", cx, 58);
      ctx.textAlign = "start";
      readout.textContent = sharp
        ? "Scharfe Enden: relative Drehzahl " + strength + ". Ein Wechsel des Ladungsvorzeichens ändert die Ionenart, aber nicht die durch die Form festgelegte Drehrichtung."
        : "Abgerundete Enden: Die Feldstärke bleibt kleiner, die Luft wird kaum ionisiert und der Propeller dreht sich im Modell nicht.";
    }

    function frame(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;
      var strength = Number(strengthEl.value);
      if (tipsEl.value === "sharp") angle -= dt * strength * 0.75;
      ionPhase += dt * strength;
      draw();
      rafId = window.requestAnimationFrame(frame);
    }

    function toggle() {
      running = !running;
      playBtn.textContent = running ? "Stopp" : "Start";
      lastTs = null;
      if (running) rafId = window.requestAnimationFrame(frame);
      else if (rafId) window.cancelAnimationFrame(rafId);
      draw();
    }

    function reset() {
      running = false; angle = 0; ionPhase = 0; lastTs = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      polarityEl.value = "positive"; tipsEl.value = "sharp"; strengthEl.value = "3"; playBtn.textContent = "Start"; draw();
    }

    [polarityEl, tipsEl].forEach(function (control) { control.addEventListener("change", draw); });
    strengthEl.addEventListener("input", draw);
    playBtn.addEventListener("click", toggle);
    resetBtn.addEventListener("click", reset);
    draw();
  }

  function initLorentzConductor(root) {
    if (root.dataset.lorentzMounted) return;
    root.dataset.lorentzMounted = "1";
    var motor = root.getAttribute("data-field-sim") === "lorentz-current-wire";
    var uid = "lorentz-" + document.querySelectorAll('[data-lorentz-mounted="1"]').length;
    var parameter = function (role, label, min, max, step, value) {
      return '<label for="' + uid + '-' + role + '">' + label + ' <output data-role="' + role + '-value"></output></label><input id="' + uid + '-' + role + '" data-role="' + role + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">';
    };
    root.innerHTML = '<div class="field-sim-grid lorentz-grid"><div class="field-sim-controls">' +
      '<label for="' + uid + '-direction">Magnetfeld</label><select id="' + uid + '-direction" data-role="direction"><option value="-1">↓ nach unten · N oben, S unten</option><option value="1">↑ nach oben · S oben, N unten</option></select>' +
      '<label for="' + uid + '-drive">' + (motor ? 'Elektronenrichtung im Stab' : 'Bewegungsrichtung des ganzen Stabs') + '</label><select id="' + uid + '-drive" data-role="drive">' +
      (motor ? '<option value="1">A → B</option><option value="-1">B → A</option>' : '<option value="1">→ nach rechts</option><option value="-1">← nach links</option><option value="up">↑ nach oben · parallel zum Feld</option><option value="down">↓ nach unten · parallel zum Feld</option>') + '</select>' +
      (motor ? '<label for="' + uid + '-orientation">Leiterausrichtung</label><select id="' + uid + '-orientation" data-role="orientation"><option value="cross">senkrecht zum Feld</option><option value="parallel">parallel zum Feld</option></select>' : '') +
      parameter("field", "Flussdichte B", 0, 1, 0.05, 0.2) +
      parameter("amount", motor ? "Stromstärke |I|" : "Geschwindigkeit v", 0, motor ? 5 : 2, 0.1, motor ? 2 : 1) +
      parameter("length", "Leiterlänge l", 5, 20, 1, 10) +
      '<label class="lorentz-check"><input data-role="vectors" type="checkbox" checked> Kraftpfeile anzeigen</label>' +
      '<div class="lorentz-actions"><button class="wb-btn primary" type="button" data-role="drive-toggle">' + (motor ? 'Strom einschalten' : 'Bewegung starten') + '</button><button class="wb-btn" type="button" data-role="pause" title="Zeit anhalten oder fortsetzen" aria-label="Zeit anhalten" aria-pressed="false">Ⅱ</button><button class="wb-btn" type="button" data-role="reset" title="Ausgangszustand wiederherstellen" aria-label="Zurücksetzen">↺</button></div>' +
      '<p class="lorentz-model">' + (motor ? 'Die Quelle hält den Strom aufrecht. Gezeigt wird die Kraft auf den gehaltenen Leiter; der Stab wird nicht frei beschleunigt. Die blauen Elektronen bewegen sich entgegen der technischen Stromrichtung I.' : 'Offener Stab ohne angeschlossene Quelle: Die Ladungstrennung endet im Kräftegleichgewicht. Beim Stoppen der Bewegung gleicht sie sich wieder aus. Die Ansicht folgt dem bewegten Stab innerhalb des homogenen Feldes.') + ' Elektronenabstände, Verschiebung und Zeitmaß sind stark vergrößert.</p></div>' +
      '<div class="lorentz-stage"><canvas data-role="canvas" aria-label="Leiter zwischen Nord- und Südpol mit Elektronen und Richtungen"></canvas>' +
      '<div class="lorentz-legend"><span>●− Elektron</span><span>⊕ ortsfestes Gitterion</span><span data-role="endpoints">A: vorne · B: hinten</span></div>' +
      '<h3>Stablupe · entlang des Leiters</h3><canvas data-role="detail" aria-label="Vergrößerte Elektronenbewegung zwischen den Leiterenden A und B"></canvas>' +
      '<dl class="lorentz-meters"><div><dt>' + (motor ? 'Kraft auf den Leiter' : 'Spannung zwischen A und B') + '</dt><dd><span data-role="meter"></span>' + (motor ? '' : '<span class="lorentz-potential"><i>U</i><sub>AB</sub> = <i>V</i><sub>A</sub> − <i>V</i><sub>B</sub></span>') + '</dd></div><div><dt>' + (motor ? 'Technische Stromrichtung' : 'Elektronenüberschuss') + '</dt><dd data-role="result"></dd></div></dl>' +
      '<p class="lorentz-status" data-role="status" aria-live="polite"></p>' +
      '<p class="lorentz-formula">' + (motor ? '|<i>F</i><sub>Leiter</sub>| = <i>B</i> · |<i>I</i>| · <i>l</i> · |sin(α)|<br>Parallel oder antiparallel: <i>F</i><sub>Leiter</sub> = 0' : '|<i>U</i><sub>AB</sub>| = <i>B</i> · <i>v</i><sub>⊥</sub> · <i>l</i><br>Im Kräftegleichgewicht: |<i>F</i><sub>el</sub>| = |<i>F</i><sub>L</sub>|') + '</p></div></div>';

    var canvas = find(root, "canvas"), detail = find(root, "detail");
    var field = find(root, "field"), amount = find(root, "amount"), length = find(root, "length");
    var direction = find(root, "direction"), drive = find(root, "drive"), orientation = find(root, "orientation");
    var vectors = find(root, "vectors"), toggle = find(root, "drive-toggle"), pause = find(root, "pause");
    var active = false, frozen = false, separation = 0, phase = 0, travel = 0, previous = null, raf = 0;
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var lastStatus = "";
    function write(role, text) { var node = find(root, role); if (node.textContent !== text) node.textContent = text; }

    function values() {
      var B = Number(field.value), a = active ? Number(amount.value) : 0;
      var b = Number(direction.value), perpendicular = motor ? orientation.value === "cross" : drive.value === "1" || drive.value === "-1";
      var sign = motor ? -Number(drive.value) * b : -(Number(drive.value) || 0) * b;
      var result = perpendicular ? B * a * Number(length.value) / 100 : 0;
      return { B: B, amount: a, b: b, cross: perpendicular, sign: sign, result: result, target: !motor && result ? sign * result : 0 };
    }

    function surface(element, height) {
      var w = Math.max(230, Math.round(element.getBoundingClientRect().width || 600));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (element.width !== Math.round(w * dpr) || element.height !== Math.round(height * dpr)) {
        element.width = Math.round(w * dpr); element.height = Math.round(height * dpr);
      }
      var ctx = element.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, w, height);
      ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.lineCap = "round";
      return { ctx: ctx, w: w, h: height };
    }
    function dot(ctx, x, y, positive, radius) {
      ctx.fillStyle = positive ? "#fef3c7" : "#2563eb";
      ctx.strokeStyle = positive ? "#92400e" : "#1e3a8a"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = positive ? "#92400e" : "#fff"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - radius * .45, y); ctx.lineTo(x + radius * .45, y);
      if (positive) { ctx.moveTo(x, y - radius * .45); ctx.lineTo(x, y + radius * .45); } ctx.stroke();
    }
    function arrow(ctx, x, y, dx, dy, color, label, index) {
      drawArrow(ctx, x, y, x + dx, y + dy, color);
      var labelX = x + dx / 2, baseline = y + dy / 2 - 10;
      ctx.fillStyle = color;
      if (!index) { ctx.fillText(label, labelX, baseline); return; }
      ctx.save();
      ctx.textAlign = "left";
      ctx.font = "italic bold 14px system-ui";
      var labelWidth = ctx.measureText(label).width;
      ctx.font = "bold 10px system-ui";
      var labelLeft = labelX - (labelWidth + ctx.measureText(index).width) / 2;
      ctx.fillText(index, labelLeft + labelWidth, baseline + 3);
      ctx.font = "italic bold 14px system-ui";
      ctx.fillText(label, labelLeft, baseline);
      ctx.restore();
    }
    function draw() {
      var v = values(), s = surface(canvas, 300), ctx = s.ctx, w = s.w;
      var chargeShift = Math.sign(separation) * Math.min(.8, Math.abs(separation) * 16);
      var scale = Math.min(1, (w - 28) / 440), cx = w / 2, cy = 150;
      var offsetX = !motor ? travel * (Number(drive.value) || 0) : 0;
      var offsetY = !motor && !v.cross ? travel * (drive.value === "up" ? 1 : -1) : 0;
      var parallel = motor && !v.cross;
      write("endpoints", parallel ? "A: unten · B: oben" : "A: vorne · B: hinten");
      function p(x, y, z) { return { x: cx + (x - z * .53) * scale, y: cy + (-y + z * .22) * scale }; }
      function line(a, b, color, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      function plate(y, north) {
        var corners = [p(-170, y, -110), p(170, y, -110), p(170, y, 110), p(-170, y, 110)];
        ctx.fillStyle = north ? "#fee2e2" : "#ccfbf1"; ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.5;
        ctx.beginPath(); corners.forEach(function (pt, i) { if (i) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y); }); ctx.closePath(); ctx.fill(); ctx.stroke();
        var at = p(0, y, 0); ctx.fillStyle = "#0f172a"; ctx.font = "bold 20px system-ui"; ctx.fillText(north ? "N" : "S", at.x, at.y + 6); ctx.font = "bold 14px system-ui";
      }
      plate(112, v.b < 0); plate(-112, v.b > 0);
      var density = v.B === 0 ? 0 : 2 + Math.round(v.B * 4);
      for (var i = 0; i < density; i++) {
        var x = density === 1 ? 0 : -145 + 290 * i / (density - 1), top = p(x, 85 * -v.b, -65), bottom = p(x, -85 * -v.b, -65);
        drawArrow(ctx, top.x, top.y, bottom.x, bottom.y, "#64748b");
      }
      var A = p(offsetX, offsetY + (parallel ? -80 : 0), parallel ? 0 : 105), B = p(offsetX, offsetY + (parallel ? 80 : 0), parallel ? 0 : -105);
      line(A, B, "#334155", 25 * scale); line(A, B, "#cbd5e1", 20 * scale);
      function point(t, row) { return { x: A.x + (B.x - A.x) * t + (parallel ? row : 0), y: A.y + (B.y - A.y) * t + (parallel ? 0 : row) }; }
      if (motor) {
        var left = 20, right = w - 20, bottomY = 276;
        ctx.strokeStyle = "#64748b"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(left, A.y + 35); ctx.lineTo(left, bottomY); ctx.lineTo(right, bottomY); ctx.lineTo(right, B.y + 35); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.fillStyle = "#f8fafc"; ctx.fillRect(cx - 40, bottomY - 12, 80, 24); ctx.fillStyle = "#334155"; ctx.fillText("Quelle", cx, bottomY + 5);
        ctx.fillText(Number(drive.value) > 0 ? "−" : "+", cx - 48, bottomY - 7); ctx.fillText(Number(drive.value) > 0 ? "+" : "−", cx + 48, bottomY - 7);
      }
      for (i = 0; i < 10; i++) {
        var base = (i + .5) / 10, t = motor ? ((base + phase * Number(drive.value)) % 1 + 1) % 1 : base - chargeShift * .38 * 4 * base * (1 - base);
        var ion = point(base, -3 * scale), e = point(t, 4 * scale);
        dot(ctx, ion.x, ion.y, true, 3.5 * scale); dot(ctx, e.x, e.y, false, Math.max(2.5, 4 * scale));
      }
      ctx.fillStyle = "#0f172a"; ctx.fillText("A", A.x - (parallel ? 24 : 12), A.y + 23); ctx.fillText("B", B.x + 18, B.y - 15);
      if (!motor && active && v.amount) {
        var dx = v.cross ? Number(drive.value) * 46 : 0, dy = v.cross ? 0 : drive.value === "up" ? -43 : 43;
        arrow(ctx, cx + 75 * scale, cy, dx, dy, "#0e7490", "v");
      }
      if (motor && v.result && vectors.checked) arrow(ctx, cx, cy + 48, v.sign * Math.min(85, 35 + v.result * 100), 0, "#9a3412", "F", "Leiter");
      if (!motor && v.result && vectors.checked) {
        var mid = point(.5, 0), dz = v.sign * 48 * scale;
        arrow(ctx, mid.x, mid.y - 30, -dz, dz * .42, "#9a3412", "F", "L");
      }
      var d = surface(detail, 170), dc = d.ctx, dw = d.w, x0 = 28, x1 = dw - 28, y = 75;
      dc.fillStyle = "#e2e8f0"; dc.fillRect(x0 - 8, 48, x1 - x0 + 16, 54); dc.strokeStyle = "#64748b"; dc.lineWidth = 1.5; dc.strokeRect(x0 - 8, 48, x1 - x0 + 16, 54);
      var count = Math.max(6, Math.floor((dw - 50) / 34));
      for (i = 0; i < count; i++) {
        var bt = (i + .5) / count;
        var et = motor ? ((bt + phase * Number(drive.value)) % 1 + 1) % 1 : bt - chargeShift * .38 * 4 * bt * (1 - bt);
        dot(dc, x0 + bt * (x1 - x0), y - 10, true, 5);
        dot(dc, x0 + et * (x1 - x0), y + 11, false, 6);
      }
      dc.fillStyle = "#0f172a"; dc.fillText("A", x0, 31); dc.fillText("B", x1, 31);
      if (!motor && Math.abs(separation) > .0001) {
        dc.fillStyle = "#1e3a8a"; dc.fillText(separation > 0 ? "−" : "+", x0, 124); dc.fillText(separation > 0 ? "+" : "−", x1, 124);
      }
      if (motor && v.amount) {
        var edir = Number(drive.value), eStart = edir > 0 ? dw * .3 : dw * .7;
        arrow(dc, eStart, 140, edir * dw * .35, 0, "#1d4ed8", "e⁻");
        arrow(dc, edir > 0 ? dw * .65 : dw * .35, 24, -edir * dw * .3, 0, "#475569", "I");
      } else if (!motor && vectors.checked) {
        if (v.result) arrow(dc, dw / 2, 28, -v.sign * Math.min(62, dw * .2), 0, "#9a3412", "F", "L");
        if (Math.abs(separation) > .0001) arrow(dc, dw / 2, 144, Math.sign(separation) * Math.min(62, dw * .2) * Math.min(1, Math.abs(separation) / Math.max(.0001, Math.abs(v.target))), 0, "#0f766e", "F", "el");
      }
      write("field-value", formatNumber(v.B, 2) + " T");
      write("amount-value", formatNumber(Number(amount.value), 1) + (motor ? " A" : " m/s"));
      write("length-value", length.value + " cm");
      var end = separation > 0 ? "A" : "B";
      write("meter", motor ? formatNumber(v.result * 1000, 1) + " mN · " + (v.result ? v.sign > 0 ? "nach rechts" : "nach links" : "keine Kraft") : formatNumber(-separation * 1000, 1) + " mV");
      write("result", motor ? v.amount ? Number(drive.value) > 0 ? "B → A" : "A → B" : "kein Strom" : Math.abs(separation) < .0001 ? "keiner" : "am Ende " + end);
      var status = motor ? !v.amount ? "Strom aus: keine gerichtete Elektronenwanderung und keine Leiterkraft." : !v.result ? "Elektronen wandern, aber die magnetische Kraft ist null: " + (!v.B ? "B = 0." : "Der Leiter liegt parallel zum Magnetfeld.") : "Elektronen wandern " + (Number(drive.value) > 0 ? "von A nach B" : "von B nach A") + "; auf den Leiter wirkt eine Kraft nach " + (v.sign > 0 ? "rechts." : "links.") :
        !v.result ? Math.abs(separation) > .0001 ? "Keine magnetische Ladungstrennung mehr. Das elektrische Feld treibt die Elektronen zurück; der Stab wird wieder neutral verteilt." : !active ? "Der Stab ruht. Starte eine Bewegung und beobachte die beiden Enden." : "Keine Ladungstrennung: " + (!v.B ? "B = 0." : !v.amount ? "v = 0." : "Bewegung und Magnetfeld sind parallel.") :
        Math.abs(separation - v.target) > Math.max(.0001, Math.abs(v.target) * .01) ? "Die Ladungsverteilung ändert sich. Die magnetische Kraft auf Elektronen zeigt zum Ende " + (v.sign > 0 ? "A" : "B") + "; das elektrische Feld wirkt der Verschiebung entgegen." : "Kräftegleichgewicht: Die Elektronenverschiebung endet. " + (v.sign > 0 ? "A" : "B") + " ist negativ, das andere Ende positiv; es fließt kein dauernder Strom.";
      if (status !== lastStatus) { find(root, "status").textContent = status; lastStatus = status; }
      root.dataset.force = String(motor ? v.sign * v.result : 0);
      root.dataset.voltage = String(-separation);
      root.dataset.targetVoltage = String(-v.sign * v.result);
      root.dataset.separation = String(separation);
    }
    function schedule() { if (!raf && !frozen && root.getClientRects().length && (active || Math.abs(separation) > .00001)) raf = window.requestAnimationFrame(frame); }
    function frame(ts) {
      raf = 0;
      if (frozen || !root.getClientRects().length) { previous = null; return; }
      var dt = previous === null ? 0 : Math.min(.05, (ts - previous) / 1000); previous = ts;
      var v = values();
      separation = v.target + (separation - v.target) * Math.exp(-dt * 4);
      if (Math.abs(separation - v.target) < .00001) separation = v.target;
      if (active) { phase += dt * v.amount * .22; travel = Math.min(34, travel + dt * v.amount * 10); }
      draw(); schedule();
    }
    function change() { draw(); schedule(); }
    function setActive(value) {
      active = value; if (active) travel = 0; previous = null;
      toggle.textContent = motor ? active ? "Strom ausschalten" : "Strom einschalten" : active ? "Bewegung stoppen" : "Bewegung starten";
      toggle.setAttribute("aria-pressed", String(active)); change();
    }
    toggle.addEventListener("click", function () { setActive(!active); });
    pause.addEventListener("click", function () { frozen = !frozen; previous = null; pause.textContent = frozen ? "▶" : "Ⅱ"; pause.setAttribute("aria-pressed", String(frozen)); pause.setAttribute("aria-label", frozen ? "Zeit fortsetzen" : "Zeit anhalten"); pause.title = frozen ? "Zeit fortsetzen" : "Zeit anhalten"; change(); });
    [field, amount, length, direction, drive, orientation, vectors].filter(Boolean).forEach(function (control) { control.addEventListener("input", change); control.addEventListener("change", change); });
    find(root, "reset").addEventListener("click", function () {
      field.value = ".2"; amount.value = motor ? "2" : "1"; length.value = "10"; direction.value = "-1"; drive.value = "1";
      if (orientation) orientation.value = "cross";
      separation = 0; phase = 0; frozen = false; pause.textContent = "Ⅱ"; pause.setAttribute("aria-pressed", "false"); pause.setAttribute("aria-label", "Zeit anhalten"); vectors.checked = true; setActive(false);
    });
    var observer = new ResizeObserver(function () { if (root.getClientRects().length) { previous = null; draw(); schedule(); } }); observer.observe(root);
    draw();
    if (reduced) find(root, "status").textContent = "Die Animation startet erst, wenn du Bewegung oder Strom einschaltest.";
  }

  function mount(root) {
    if (!root || !root.getAttribute) return;
    var key = root.getAttribute("data-field-sim");
    var initFn = registry[key];
    if (initFn) initFn(root);
  }

  function mountAll(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll ? scope.querySelectorAll("[data-field-sim]") : [];
    Array.prototype.forEach.call(nodes, mount);
  }

  register("electrostatic-field", initElectrostaticFieldLab);
  register("capacitor", initCapacitorSim);
  register("rc-circuit", initRCCircuitSim);
  register("particle-trajectory", initParticleTrajectorySim);
  register("longitudinal-field", initLongitudinalFieldSim);
  register("magnetic-trajectory", initMagneticTrajectorySim);
  register("lorentz-moving-rod", initLorentzConductor);
  register("lorentz-current-wire", initLorentzConductor);
  register("helix-trajectory", initHelixTrajectorySim);
  register("induction-lab", initInductionLab);
  register("loop-voltage", initLoopVoltageSim);
  register("electrostatic-shielding", initElectrostaticShieldingSim);
  register("candle-flame", initCandleFlameSim);
  register("electrostatic-propeller", initElectrostaticPropellerSim);
  window.FieldSim = { mountAll: mountAll, mount: mount };
})(window, document);
