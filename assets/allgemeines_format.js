/* SB_library_v2.js
   SBBook (Topbar + Sidebar + Paging) + SBBlocks (MCQ/Cloze/Essay)
   autoNav: Navigation automatisch aus Überschriften + Block-Titeln

   Einbindung:
     <link rel="stylesheet" href="wellen_library_v2.css">
     <script src="wellen_library_v2.js"></script>

   Init:
     SBBook.autoMount();
     SBBlocks.autoMount();
*/
(function(global){
  "use strict";
  const qs  = (sel, el=document) => el.querySelector(sel);
  const qsa = (sel, el=document) => Array.from(el.querySelectorAll(sel));
  const NAME_MAX_LENGTH = 30;
  const assetsBase = new URL('.', document.currentScript && document.currentScript.src || new URL('assets/allgemeines_format.js', document.baseURI)).href;
  let resultsPdfLoader = null;
  const resetStorageKeys = new Set();

  // Observe existing grading states, including older page-specific checks.
  const gradingSelector = [
    ".wb-q", ".wb-gap", ".wb-order-slot", ".wb-categorize-chip", ".wb-trace-input",
    ".p2-joined", ".pudding-drop", "[data-trace]", "[data-entry]", "[data-bug-line]",
    ".check-number .feedback"
  ].join(",");
  const gradingControls = new WeakMap();
  const gradingDescriptions = {correct:"wb-grade-correct-description", wrong:"wb-grade-wrong-description"};
  let gradingObserver = null;

  function syncGradingFeedback(node){
    if(!node.matches || !node.matches(gradingSelector)) return;
    const isControl = node.matches("input,textarea,select");
    const hidden = node.hidden || node.getAttribute("aria-hidden") === "true";
    const classes = node.classList;
    const wrong = ["wrong","bad","is-wrong","p2-bad"].some(name => classes.contains(name));
    const correct = ["correct","ok","is-correct","is-right","p2-ok"].some(name => classes.contains(name));
    const state = hidden ? "" : wrong ? "wrong" : correct ? "correct" : "";
    const descriptions = (node.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean)
      .filter(id => !Object.values(gradingDescriptions).includes(id));
    if(state){
      const descriptionId = gradingDescriptions[state];
      if(!document.getElementById(descriptionId)) document.body.appendChild(el("span", {id:descriptionId,class:"wb-grade-description"}, [state === "correct" ? "Antwort richtig." : "Antwort falsch."]));
      node.setAttribute("data-wb-grade",state);
      descriptions.push(descriptionId);
    }else node.removeAttribute("data-wb-grade");
    if(descriptions.length) node.setAttribute("aria-describedby",descriptions.join(" "));
    else node.removeAttribute("aria-describedby");
    if(!isControl) return;

    let record = gradingControls.get(node);
    if(state){
      if(!record){
        record = {invalid:node.getAttribute("aria-invalid"), badge:el("span", {class:"wb-grade-field-result", "aria-hidden":"true"})};
        gradingControls.set(node,record);
      }
      record.badge.textContent = state === "correct" ? "\u2713 Richtig" : "\u2717 Falsch";
      record.badge.setAttribute("data-wb-grade-result",state);
      if(record.badge.previousElementSibling !== node) node.after(record.badge);
      node.setAttribute("aria-invalid",state === "wrong" ? "true" : "false");
    }else if(record){
      record.badge.remove();
      if(record.invalid === null) node.removeAttribute("aria-invalid");
      else node.setAttribute("aria-invalid",record.invalid);
      gradingControls.delete(node);
    }
  }

  function syncGradingTree(root){
    if(root.nodeType !== 1 && root.nodeType !== 9) return;
    if(root.nodeType === 1) syncGradingFeedback(root);
    qsa(gradingSelector,root).forEach(syncGradingFeedback);
  }

  function mountGradingFeedback(){
    if(gradingObserver || !document.body || qs('meta[name="musterloesung-source"]')) return;
    syncGradingTree(document);
    gradingObserver = new MutationObserver(records => {
      const changed = new Set();
      records.forEach(record => {
        if(record.type === "attributes") changed.add(record.target);
        else record.addedNodes.forEach(node => {
          if(node.nodeType !== 1) return;
          if(node.matches(gradingSelector)) changed.add(node);
          qsa(gradingSelector,node).forEach(child => changed.add(child));
        });
      });
      changed.forEach(syncGradingFeedback);
    });
    gradingObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden","aria-hidden"]});
    // A changed answer is ungraded again, not still labelled with its old result.
    const invalidate = event => {
      const target = event.target;
      if(!target.matches || !target.matches("input,textarea,select")) return;
      const graded = target.matches(gradingSelector) ? target : target.closest(".wb-q");
      if(!graded) return;
      graded.classList.remove("correct","wrong","is-correct","is-wrong","is-right");
      if(graded.matches(".wb-q")){
        const feedback = qs("[data-feedback]",graded);
        if(feedback) feedback.textContent = "";
      }
      syncGradingFeedback(graded);
    };
    document.addEventListener("input",invalidate,true);
    document.addEventListener("change",invalidate,true);
  }

  function registerResetStorageKey(key){
    resetStorageKeys.add(String(key));
    return key;
  }

  function shuffleInPlace(arr){
    for(let i = arr.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Zufällig mischen, aber bei mindestens zwei unterscheidbaren Elementen
  // niemals exakt die übergebene Ausgangsreihenfolge stehen lassen.
  function shuffleDifferent(arr, keyFn=(value => value)){
    const original = arr.slice();
    shuffleInPlace(arr);
    if(arr.length < 2) return arr;

    const keys = list => list.map((value, index) => String(keyFn(value, index)));
    const originalKeys = keys(original);
    const sameAsOriginal = list => keys(list).every((value, index) => value === originalKeys[index]);
    if(!sameAsOriginal(arr)) return arr;

    const alternatives = [];
    for(let shift = 1; shift < original.length; shift++){
      const rotated = original.slice(shift).concat(original.slice(0, shift));
      if(!sameAsOriginal(rotated)) alternatives.push(rotated);
    }
    if(alternatives.length){
      const chosen = alternatives[Math.floor(Math.random() * alternatives.length)];
      arr.splice(0, arr.length, ...chosen);
    }
    return arr;
  }

  // Sattolo erzeugt aus eindeutigen Elementen einen Zyklus ohne Fixpunkt:
  // Kein Element bleibt an derselben Position. Das ist für P2 wichtig,
  // damit links und rechts anfangs nicht bereits zeilenweise zusammenpassen.
  function derangeInPlace(arr){
    if(arr.length < 2) return arr;
    for(let i = arr.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function limitName(value){
    return String(value || "").slice(0, NAME_MAX_LENGTH);
  }

function el(tag, attrs = {}, children = []) {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Tags, die wir als SVG behandeln (erweiterbar)
  const svgTags = new Set([
    "svg","g","path","circle","rect","line","polyline","polygon","ellipse",
    "defs","use","symbol","clipPath","mask",
    "linearGradient","radialGradient","stop",
    "pattern","text","tspan"
  ]);

  const isSvg = svgTags.has(String(tag).toLowerCase());
  const node = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);

  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;

    if (k === "class") {
      // class ist auch bei SVG ok
      node.setAttribute("class", v);
    } else if (k.startsWith("on") && typeof v === "function") {
      node.addEventListener(k.slice(2), v);
    } else if (k === "html") {
      // innerHTML in SVG ist in modernen Browsern ok (wird dann im SVG-NS geparst)
      node.innerHTML = v;
    } else {
      // SVG-Attribute wie viewBox müssen genau so gesetzt werden
      node.setAttribute(k, String(v));
    }
  }

  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}



  function el_(tag, attrs={}, children=[]){
    const node = document.createElement(tag);
    for(const [k,v] of Object.entries(attrs)){
      if(k === "class") node.className = v;
      else if(k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if(k === "html") node.innerHTML = v;
      else node.setAttribute(k, String(v));
    }
    for(const c of children){
      if(c == null) continue;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  }

  function assetBasePath(){
    const scriptEl = document.querySelector('script[src*="allgemeines_format.js"]');
    if(scriptEl && scriptEl.src){
      return scriptEl.src.replace(/allgemeines_format\.js(\?.*)?$/, "");
    }
    return "../assets/";
  }

  function typesetMath(root){
    if(!root) return;
    const mj = global.MathJax;
    if(mj && typeof mj.typesetPromise === "function"){
      mj.typesetPromise([root]).catch(() => {});
    }
  }

  function buildTaskIcon(type){
    const typeMap = {
      "mcq": "mcq.png",
      "verify": "verify.png",
      "reveal": "reveal.png",
      "reveal-img": "reveal.png",
      "cloze": "cloze.png",
      "essay": "essay.png",
      "p2": "p2.png",
      "order": "order.png",
      "categorize": "categorize.png",
      "trace": "trace.svg",
      "heftaufgabe": "heftaufgabe.svg"
    };
    const key = String(type || "").toLowerCase();
    const imgName = typeMap[key];
    if(!imgName) return null;
    const typeLabel = ({
      mcq:"Multiple Choice",
      verify:"Wahr oder falsch",
      reveal:"Frage und Antwort",
      "reveal-img":"Bild anzeigen",
      cloze:"Lückentext",
      essay:"Freitext",
      p2:"Zuordnung",
      order:"Reihenfolge",
      categorize:"Kategorisieren",
      trace:"Ablaufspur",
      heftaufgabe:"Heftaufgabe"
    })[key] || key.toUpperCase();
    return el_("div", {class:"wb-img wb-task-icon", "data-wb-task-icon": key}, [
      el_("img", {src: assetBasePath() + imgName, alt: `Aufgabentyp: ${typeLabel}`})
    ]);
  }

  function ensureTaskIcon(mountEl, type){
    if(!mountEl) return;
    const iconEl = buildTaskIcon(type);
    if(!iconEl) return;

    let prev = mountEl.previousElementSibling;
    while(prev && prev.classList && prev.classList.contains("wb-task-icon")){
      const toRemove = prev;
      prev = prev.previousElementSibling;
      toRemove.remove();
    }

    const head = mountEl.querySelector && mountEl.querySelector(".wb-head");
    if(head){
      const existing = head.querySelector(".wb-task-icon");
      if(!existing) head.appendChild(iconEl);
      return;
    }

    mountEl.parentNode.insertBefore(iconEl, mountEl);
  }
  function readJsonScript(mountEl, selector){
    const cfgScript = qs(selector, mountEl);
    if(!cfgScript) throw new Error(`Missing JSON script: ${selector}`);
    return JSON.parse(cfgScript.textContent);
  }
  function slugify(s){
    return String(s || "")
      .toLowerCase()
      .trim()
      .replace(/[^À-ɏḀ-ỿA-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item";
  }
  function ensureId(node, suggested){
    if(node.id && node.id.trim()) return node.id;
    let base = suggested ? slugify(suggested) : "wb";
    let id = base;
    let k = 2;
    while(document.getElementById(id)) id = `${base}-${k++}`;
    node.id = id;
    return id;
  }

  function wrapBlock(type, cfg, bodyEl){
    const title = cfg.title || ({mcq:"Multiple Choice", verify:"Wahr oder Falsch", cloze:"Lückentext (Drag the Words)", order:"Reihenfolge", categorize:"Kategorisieren", trace:"Ablaufspur", heftaufgabe:"Heftaufgabe", essay:"Essay / Freitext", reveal:"Frage & Antwort", "reveal-img":"Bild anzeigen"}[type] || "Baustein");
    const hint = cfg.hint || "";
    const head = el("div", {class:"wb-head"}, [
      el("div", {}, [
        el("div", {class:"wb-title"}, [title]),
        hint ? el("div", {class:"wb-hint"}, [hint]) : null
      ])
    ]);
    return el("div", {class:"wb-block", "data-wb-rendered":"1", "data-wb-type":type}, [
      head,
      el("div", {class:"wb-body"}, [bodyEl])
    ]);
  }

  // ---------- Blocks ----------
  function createHeftaufgabe(cfg, mountEl){
    if(!Array.isArray(cfg.tasks) || !cfg.tasks.length) throw new Error("Heftaufgabe: cfg.tasks braucht mindestens einen Eintrag.");
    const templates = new Map((mountEl ? qsa(":scope > template[data-wb-heft-content]", mountEl) : [])
      .map(template => [template.dataset.wbHeftContent, template]));
    const intro = templates.get(cfg.introContent);
    const hasNumber = task => task.number || /^(?:\d+(?:[a-z]|[-–]\d+)?[.):]|[a-z]\))\s/i.test(task.title || task.prompt || "");
    const autoNumber = cfg.tasks.length > 1 && !cfg.tasks.some(hasNumber);
    const tasks = cfg.tasks.map((task, index) => {
      const content = templates.get(task.content);
      const number = task.number || (autoNumber ? `${index + 1}.` : "");
      const label = task.title || (number ? `Aufgabe ${number.replace(/[.)]$/, "")}` : `Aufgabe ${index + 1}`);
      const hint = task.hint ? el("details", {class:"wb-heft-tip"}, [
        el("summary", {"aria-label":`Hilfestellung zu ${label}`}, ["Hilfestellung"]),
        el("p", {}, [task.hint])
      ]) : null;
      return el("div", {class:number ? "wb-heft-task wb-heft-task-numbered" : "wb-heft-task",role:"listitem"}, [
        number ? el("span", {class:"wb-heft-number"}, [number]) : null,
        el("div", {class:"wb-heft-item"}, [
          task.title ? el("h3", {}, [task.title]) : null,
          task.prompt ? el("p", {}, [task.prompt]) : null,
          content ? el("div", {class:"wb-heft-content"}, [content.content.cloneNode(true)]) : null,
          hint
        ])
      ]);
    });
    const body = el("div", {}, [
      intro ? el("div", {class:"wb-heft-content wb-heft-intro"}, [intro.content.cloneNode(true)]) : null,
      el("div", {class:cfg.layout === "grid" ? "wb-heft wb-heft-grid" : "wb-heft",role:"list"}, tasks)
    ]);
    const node = wrapBlock("heftaufgabe", {...cfg, hint:cfg.hint || "Bearbeite die Aufgaben im Heft."}, body);
    const heading = mountEl && qs(":scope > h2", mountEl);
    if(heading){
      heading.classList.add("wb-title");
      qs(".wb-title", node).replaceWith(heading);
    }
    return {node};
  }

  function getMCQSelection(question){
    const select = qs(".wb-choice-select", question);
    if(select) return select.value ? [select.value] : [];
    return qsa("input:checked", question).map(input => input.value);
  }

  function setMCQSelection(question, selected){
    const select = qs(".wb-choice-select", question);
    if(select) select.value = selected[0] || "";
    else qsa("input", question).forEach(input => input.checked = selected.includes(input.value));
  }

  function createMCQ(cfg){
    if(!Array.isArray(cfg.questions)) throw new Error("MCQ: cfg.questions must be an array");
    const container = el("div", {});
    const scoreEl = el("div", {class:"wb-score", "aria-live":"polite"});
    const qEls = [];
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "mcq_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "mcq"));

    cfg.questions.forEach((q, qi) => {
      const qEl = el("div", {class:"wb-q", "data-qi": String(qi)});
      const heading = el("h3", {}, [`${qi+1}. ${q.text || ""}`]);
      qEl.appendChild(heading);
      const hasMultipleCorrect = Array.isArray(q.correct) && q.correct.length > 1;
      const type = (q.multiple || hasMultipleCorrect) ? "checkbox" : "radio";
      const name = `wbq_${cfg.id || "mcq"}_${qi}`;
      const choices = (q.choices || []).slice();
      if(cfg.shuffleChoices !== false) shuffleDifferent(choices, choice => choice.id || choice.label || "");
      if(cfg.choiceMode === "select" && type === "radio"){
        const headingId = ensureId(heading, `${name}-frage`);
        const options = [el("option", {value:""}, ["Antwort wählen"])];
        choices.forEach(choice => options.push(el("option", {value:choice.id || ""}, [choice.label || ""])));
        qEl.appendChild(el("select", {class:"wb-choice-select", name, "aria-labelledby":headingId}, options));
      }else{
        choices.forEach(choice => {
          const inp = el("input", {type, name, value: choice.id || ""});
          const label = el("label", {class:"wb-choice"}, [inp, el("span", {}, [choice.label || ""])]);
          qEl.appendChild(label);
        });
      }
      const fb = el("div", {class:"wb-feedback", "data-feedback":"1"});
      qEl.appendChild(fb);
      container.appendChild(qEl);
      qEls.push(qEl);
    });

    function save(){
      try{
        const data = {};
        qEls.forEach(qEl => {
          const qi = Number(qEl.getAttribute("data-qi"));
          data[qi] = getMCQSelection(qEl);
        });
        localStorage.setItem(storageKey, JSON.stringify(data));
      }catch(_e){}
    }

    function loadSaved(){
      try{
        const raw = localStorage.getItem(storageKey);
        if(!raw) return;
        const data = JSON.parse(raw);
        qEls.forEach(qEl => {
          const qi = Number(qEl.getAttribute("data-qi"));
          setMCQSelection(qEl, data[qi] || []);
        });
      }catch(_e){}
    }

    qEls.forEach(qEl => {
      qsa("input, .wb-choice-select", qEl).forEach(control => control.addEventListener("change", () => {
        if(control.matches(".wb-choice-select")){
          qEl.classList.remove("correct", "wrong");
          qs("[data-feedback]", qEl).textContent = "";
          scoreEl.textContent = "";
        }
        save();
        updateCheckState();
      }));
    });

    function check(){
      let correctCount = 0;
      qEls.forEach(qEl => {
        qEl.classList.remove("correct","wrong");
        const qi = Number(qEl.getAttribute("data-qi"));
        const q = cfg.questions[qi];
        const selected = getMCQSelection(qEl).sort();
        const expected = (q.correct || []).slice().sort();
        const ok = selected.length === expected.length && selected.every((v,i) => v === expected[i]);
        qEl.classList.add(ok ? "correct" : "wrong");
        const fb = qs("[data-feedback]", qEl);
        fb.textContent = q.explain || (ok ? "Richtig." : "Nicht ganz.");
        typesetMath(fb);
        if(ok) correctCount += 1;
      });
      scoreEl.textContent = `Punkte: ${correctCount}/${qEls.length}`;
      return {correct: correctCount, total: qEls.length};
    }
    function reset(){
      qEls.forEach(qEl => {
        setMCQSelection(qEl, []);
        qEl.classList.remove("correct","wrong");
        const fb = qs("[data-feedback]", qEl);
        if(fb) fb.textContent = "";
      });
      scoreEl.textContent = "";
      try{ localStorage.removeItem(storageKey); }catch(_e){}
      updateCheckState();
    }
    const requireComplete = cfg.requireComplete !== false;
    const btnCheck = el("button", {class:"wb-btn primary", type:"button", onclick: check}, ["Überprüfen"]);
    function updateCheckState(){
      if(!requireComplete) return;
      const allAnswered = qEls.every(qEl => {
        return !qs("input, .wb-choice-select", qEl) || getMCQSelection(qEl).length > 0;
      });
      btnCheck.disabled = !allAnswered;
    }
    const controls = el("div", {class:"wb-row"}, [
      btnCheck,
      el("button", {class:"wb-btn", type:"button", onclick: reset}, ["Zurücksetzen"]),
      scoreEl
    ]);
    loadSaved();
    updateCheckState();
    return { node: wrapBlock("mcq", cfg, el("div", {}, [container, controls])), check, reset };
  }

  function verifyConfig(cfg){
    const rawItems = Array.isArray(cfg.questions) ? cfg.questions : [];
    const derivedItems = rawItems.length ? rawItems : (cfg.statement || cfg.text ? [{
      text: cfg.statement || cfg.text || "",
      correct: cfg.answer === false ? ["false"] : ["true"],
      explain: cfg.explain || ""
    }] : []);
    if(!derivedItems.length) throw new Error("Verify: cfg.questions or cfg.statement is required");

    return Object.assign({}, cfg, {
      shuffleChoices: false,
      questions: derivedItems.map(item => ({
        text: item.text || item.statement || "",
        multiple: false,
        choices: [
          {id:"true", label: item.trueLabel || cfg.trueLabel || "Wahr"},
          {id:"false", label: item.falseLabel || cfg.falseLabel || "Falsch"}
        ],
        correct: Array.isArray(item.correct) ? item.correct : [item.answer === false ? "false" : "true"],
        explain: item.explain || cfg.explain || ""
      }))
    });

  }

  function createVerify(cfg){
    const verifyCfg = verifyConfig(cfg);
    const inst = createMCQ(verifyCfg);
    inst.node.setAttribute("data-wb-type", "verify");
    return {
      node: wrapBlock("verify", verifyCfg, qs(".wb-body", inst.node).firstChild),
      check: inst.check,
      reset: inst.reset
    };
  }

  function createCloze(cfg){
    if(!Array.isArray(cfg.bank)) throw new Error("Cloze: cfg.bank must be an array");
    if(!Array.isArray(cfg.segments)) throw new Error("Cloze: cfg.segments must be an array");
    const bank = el("div", {class:"wb-bank", "data-bank":"1"});
    const scoreEl = el("div", {class:"wb-score", "aria-live":"polite"});
    const gaps = [];
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "cloze_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "cloze"));
    let selectedChip = null;
    function normalizeGapAnswers(raw){
      if(Array.isArray(raw)){
        return raw.map(v => String(v == null ? "" : v).trim()).filter(v => v !== "");
      }
      const s = String(raw == null ? "" : raw).trim();
      return s ? [s] : [];
    }

    function clearGap(g){
      g.classList.remove("filled","ok","bad");
      g.innerHTML = "&nbsp;";
    }

    function nextEmptyGap(){
      return gaps.find(g => !qs(".wb-chip", g)) || null;
    }

    function clearSelection(){
      if(selectedChip) selectedChip.classList.remove("wb-chip-selected");
      selectedChip = null;
    }

    function selectChip(chip){
      if(selectedChip === chip){
        clearSelection();
        return;
      }
      if(selectedChip) selectedChip.classList.remove("wb-chip-selected");
      selectedChip = chip;
      selectedChip.classList.add("wb-chip-selected");
    }

    function placeChipInGap(chip, gap){
      if(!chip || !gap) return false;
      const fromGap = chip.parentElement && chip.parentElement.closest(".wb-gap");
      if(fromGap && fromGap !== gap && !qs(".wb-chip", fromGap)) clearGap(fromGap);

      const existing = qs(".wb-chip", gap);
      if(existing && existing !== chip) bank.appendChild(existing);

      gap.innerHTML = "";
      gap.appendChild(chip);
      gap.classList.add("filled");
      gap.classList.remove("ok","bad");
      save();
      updateCheckState();
      return true;
    }

    function attachChip(chip){
      chip.addEventListener("dragstart", (e) => {
        global.__wbDragChip = chip;
        // stabiler in Browsern:
        if(e.dataTransfer){
          e.dataTransfer.setData("text/plain", chip.getAttribute("data-token") || "");
          e.dataTransfer.effectAllowed = "move";
        }
      });
      chip.addEventListener("dragend", () => { global.__wbDragChip = null; });

      // Klick = zurück in Wortbank
      chip.addEventListener("click", () => {
        const fromGap = chip.parentElement && chip.parentElement.closest(".wb-gap");
        if(fromGap){
          bank.appendChild(chip);
          if(!qs(".wb-chip", fromGap)) clearGap(fromGap);
          save();
          updateCheckState();
          clearSelection();
          return;
        }
        // Klick aus der Bank: naechste freie Luecke fuellen
        const empty = nextEmptyGap();
        if(empty){
          placeChipInGap(chip, empty);
          clearSelection();
          return;
        }
        // Wenn keine freie Luecke, Chip nur markieren
        selectChip(chip);
      });
    }

    function makeChip(token){
      const chip = el("div", {class:"wb-chip", draggable:"true", "data-token": token}, [token]);
      attachChip(chip);
      return chip;
    }

    // Bank zufällig befüllen. Wenn die Wortbank genau aus den Lösungen besteht,
    // darf sie auch dann nicht zufällig wieder in Lücken-Reihenfolge erscheinen.
    const initialBankTokens = shuffleDifferent(cfg.bank.map(t => String(t)), token => token);
    const primaryGapAnswers = cfg.segments
      .filter(segment => segment.t === "gap")
      .map(segment => normalizeGapAnswers(segment.a)[0] || "");
    const bankShowsSolutionOrder = initialBankTokens.length === primaryGapAnswers.length
      && initialBankTokens.every((token, index) => token === primaryGapAnswers[index]);
    if(bankShowsSolutionOrder) shuffleDifferent(initialBankTokens, token => token);
    initialBankTokens.forEach(t => bank.appendChild(makeChip(t)));

    // --- Drop auf GAP ---
    function allowDropGap(gap){
      gap.addEventListener("dragover", (e) => e.preventDefault());
      gap.addEventListener("drop", (e) => {
        e.preventDefault();
        const chip = global.__wbDragChip;
        if(!chip) return;
        placeChipInGap(chip, gap);
      });

      // Klick auf Luecke: ausgewählten Chip einsetzen
      gap.addEventListener("click", () => {
        if(!selectedChip) return;
        if(placeChipInGap(selectedChip, gap)){
          clearSelection();
        }
      });
    }

    // --- Drop auf BANK (WICHTIG: NICHT innerHTML leeren!) ---
    bank.addEventListener("dragover", (e) => e.preventDefault());
    bank.addEventListener("drop", (e) => {
      e.preventDefault();
      const chip = global.__wbDragChip;
      if(!chip) return;

      const fromGap = chip.parentElement && chip.parentElement.closest(".wb-gap");
      bank.appendChild(chip);
      if(fromGap && !qs(".wb-chip", fromGap)) clearGap(fromGap);
      save();
      updateCheckState();
    });


    const text = el("div", {class:"wb-text"});
    cfg.segments.forEach(s => {
      if(s.t === "text") text.appendChild(document.createTextNode(String(s.v || "")));
      if(s.t === "gap"){
        const answers = normalizeGapAnswers(s.a);
        const g = el("span", {
          class:"wb-gap",
          "data-answer": answers[0] || "",
          "data-answers": JSON.stringify(answers)
        }, []);
        g.innerHTML = "&nbsp;";
        allowDropGap(g);
        gaps.push(g);
        text.appendChild(g);
      }
    });
    

    function save(){
      try{
        const data = gaps.map(g => {
          const chip = qs(".wb-chip", g);
          return chip ? (chip.getAttribute("data-token") || "") : "";
        });
        localStorage.setItem(storageKey, JSON.stringify(data));
      }catch(_e){}
    }

    function loadSaved(){
      try{
        const raw = localStorage.getItem(storageKey);
        if(!raw) return;
        const data = JSON.parse(raw);
        if(!Array.isArray(data)) return;
        const chipMap = {};
        qsa(".wb-chip", bank).forEach(chip => {
          const token = chip.getAttribute("data-token") || "";
          if(!chipMap[token]) chipMap[token] = [];
          chipMap[token].push(chip);
        });
        gaps.forEach((g, idx) => {
          const token = data[idx] || "";
          const pool = chipMap[token];
          if(!token || !pool || pool.length === 0) return;
          const chip = pool.shift();
          g.innerHTML = "";
          g.appendChild(chip);
          g.classList.add("filled");
          g.classList.remove("ok","bad");
        });
      }catch(_e){}
    }

    function check(){
      let okCount = 0;
      gaps.forEach(g => {
        g.classList.remove("ok","bad");
        let expectedList = [];
        try{
          const raw = g.getAttribute("data-answers") || "[]";
          const parsed = JSON.parse(raw);
          if(Array.isArray(parsed)){
            expectedList = parsed.map(v => String(v == null ? "" : v).trim()).filter(v => v !== "");
          }
        }catch(_){}
        if(expectedList.length === 0){
          const expected = (g.getAttribute("data-answer") || "").trim();
          if(expected) expectedList = [expected];
        }
        const chip = qs(".wb-chip", g);
        const got = chip ? (chip.getAttribute("data-token") || "").trim() : "";
        const ok = got !== "" && expectedList.includes(got);
        g.classList.add(ok ? "ok" : "bad");
        if(ok) okCount += 1;
      });
      scoreEl.textContent = `Punkte: ${okCount}/${gaps.length}`;
      return {correct: okCount, total: gaps.length};
    }
    function reset(){
      gaps.forEach(g => {
        const chip = qs(".wb-chip", g);
        if(chip) bank.appendChild(chip);
        g.classList.remove("filled","ok","bad");
        g.innerHTML = "&nbsp;";
      });
      shuffleDifferent(Array.from(bank.children), chip => chip.getAttribute("data-token") || "")
        .forEach(chip => bank.appendChild(chip));
      scoreEl.textContent = "";
      try{ localStorage.removeItem(storageKey); }catch(_e){}
      updateCheckState();
    }
    const hint = el("div", {class:"wb-drop-hint"}, [cfg.dropHint || "Hinweis: Ziehe Wörter in die Lücken. Klick = zurück in Wortbank."]);
    const requireComplete = cfg.requireComplete !== false;
    const btnCheck = el("button", {class:"wb-btn primary", type:"button", onclick: check}, ["Überprüfen"]);
    function updateCheckState(){
      if(!requireComplete) return;
      const allFilled = gaps.every(g => !!qs(".wb-chip", g));
      btnCheck.disabled = !allFilled;
    }
    const controls = el("div", {class:"wb-row"}, [
      btnCheck,
      el("button", {class:"wb-btn", type:"button", onclick: reset}, ["Zurücksetzen"]),
      scoreEl
    ]);
    loadSaved();
    updateCheckState();
    return { node: wrapBlock("cloze", cfg, el("div", {}, [bank, text, hint, controls])), check, reset };
  }

  function createTrace(cfg){
    if(!Array.isArray(cfg.columns) || cfg.columns.length === 0) throw new Error("Ablaufspur: cfg.columns muss ein Array sein");
    if(!Array.isArray(cfg.rows) || cfg.rows.length === 0) throw new Error("Ablaufspur: cfg.rows muss ein Array sein");

    const columns = cfg.columns.map((column, index) => {
      if(column && typeof column === "object"){
        return {
          label: String(column.label || column.title || `Spalte ${index + 1}`),
          width: column.width ? String(column.width) : "",
          hint: String(column.hint || ""),
          answerOptions: Array.isArray(column.answerOptions) ? column.answerOptions.map(String) : []
        };
      }
      return {label: String(column), width: "", hint:"", answerOptions:[]};
    });
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "trace_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "trace"));
    const fields = [];
    const table = el("table", {class:"wb-trace-table"});
    const colgroup = el("colgroup");
    columns.forEach(column => {
      colgroup.appendChild(el("col", column.width ? {style:`width:${column.width}`} : {}));
    });
    table.appendChild(colgroup);
    const columnHints = columns.map((column, index) => {
      const text = [column.hint, column.answerOptions.length ? "Mögliche Einträge: " + column.answerOptions.map(option => `„${option}“`).join(" · ") : ""].filter(Boolean).join("\n");
      if(!text) return null;
      const hint = el("div", {class:"wb-trace-column-hint"}, [text]);
      ensureId(hint, `${cfg.id || "trace"}-spalte-${index + 1}-antwortvorgabe`);
      return hint;
    });
    const headerRow = el("tr");
    columns.forEach((column, index) => {
      const heading = el("th", {scope:"col"}, [column.label]);
      if(columnHints[index]) heading.appendChild(columnHints[index]);
      headerRow.appendChild(heading);
    });
    table.appendChild(el("thead", {}, [headerRow]));
    const tbody = el("tbody");

    function answerList(cell){
      const raw = cell && typeof cell === "object" ? (cell.answers != null ? cell.answers : cell.answer) : null;
      if(Array.isArray(raw)) return raw.map(value => String(value));
      if(raw == null) return [];
      return String(raw).split("|").map(value => value.trim()).filter(Boolean);
    }

    function normalize(value){
      return String(value == null ? "" : value)
        .trim()
        .toLocaleLowerCase("de-DE")
        .replace(/\s+/g, " ")
        .replace(/\s*([=<>+\-*/])\s*/g, "$1")
        .replace(/,/g, ".");
    }

    cfg.rows.forEach((row, rowIndex) => {
      const cells = Array.isArray(row) ? row : (row && Array.isArray(row.cells) ? row.cells : []);
      if(cells.length !== columns.length){
        throw new Error(`Ablaufspur: Zeile ${rowIndex + 1} muss ${columns.length} Zellen enthalten`);
      }
      const tr = el("tr");
      cells.forEach((rawCell, columnIndex) => {
        const cell = rawCell && typeof rawCell === "object" ? rawCell : {given: rawCell};
        const hasGiven = Object.prototype.hasOwnProperty.call(cell, "given") || Object.prototype.hasOwnProperty.call(cell, "value");
        const td = el("td", hasGiven ? {class:"wb-trace-given"} : {});
        if(hasGiven){
          const value = String(cell.given != null ? cell.given : (cell.value != null ? cell.value : ""));
          td.appendChild(cell.code ? el("code", {}, [value]) : document.createTextNode(value));
        }else{
          const answers = answerList(cell);
          const tag = cell.kind === "textarea" ? "textarea" : "input";
          const attrs = {
            class:"wb-trace-input",
            "data-wb-trace-field":"1",
            "data-wb-trace-answers":JSON.stringify(answers),
            "data-wb-trace-match":cell.match === "contains" ? "contains" : "exact",
            "data-wb-trace-row":String(rowIndex),
            "data-wb-trace-column":String(columnIndex),
            "aria-label":cell.ariaLabel || `${columns[columnIndex].label}, Zeile ${rowIndex + 1}`,
            placeholder:cell.placeholder || ""
          };
          if(columnHints[columnIndex]) attrs["aria-describedby"] = columnHints[columnIndex].id;
          if(tag === "input") attrs.type = "text";
          const input = el(tag, attrs);
          td.appendChild(input);
          fields.push(input);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const status = el("div", {class:"wb-trace-status", "aria-live":"polite"}, ["Noch nicht geprüft"]);
    const btnCheck = el("button", {class:"wb-btn primary", type:"button"}, [cfg.checkLabel || "Überprüfen"]);
    const btnReset = el("button", {class:"wb-btn", type:"button"}, [cfg.resetLabel || "Zurücksetzen"]);

    function gradedFields(){
      return fields.filter(field => {
        try{return JSON.parse(field.getAttribute("data-wb-trace-answers") || "[]").length > 0;}catch(_){return false;}
      });
    }

    function save(){
      try{
        localStorage.setItem(storageKey, JSON.stringify(fields.map(field => field.value)));
      }catch(_e){}
    }

    function loadSaved(){
      try{
        const values = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if(Array.isArray(values)) fields.forEach((field, index) => { field.value = values[index] == null ? "" : String(values[index]); });
      }catch(_e){}
    }

    function evaluateField(field, mark){
      let answers = [];
      try{ answers = JSON.parse(field.getAttribute("data-wb-trace-answers") || "[]"); }catch(_e){}
      const got = normalize(field.value);
      const mode = field.getAttribute("data-wb-trace-match") || "exact";
      const ok = got !== "" && answers.some(answer => {
        const expected = normalize(answer);
        return mode === "contains" ? got.includes(expected) : got === expected;
      });
      if(mark){
        field.classList.remove("is-correct", "is-wrong");
        field.classList.add(ok ? "is-correct" : "is-wrong");
      }
      return {got:field.value.trim(), expected:answers.join(" | "), ok};
    }

    function check(){
      const graded = gradedFields();
      const items = graded.map(field => evaluateField(field, true));
      const correctCount = items.filter(item => item.ok).length;
      status.textContent = `Richtig: ${correctCount} von ${items.length}`;
      return {correct:correctCount, total:items.length, correctCount, items};
    }

    function updateCheckState(){
      if(cfg.requireComplete === false) return;
      btnCheck.disabled = gradedFields().some(field => !field.value.trim());
    }

    function reset(){
      fields.forEach(field => {
        field.value = "";
        field.classList.remove("is-correct", "is-wrong");
      });
      status.textContent = "Ablaufspur zurückgesetzt";
      try{ localStorage.removeItem(storageKey); }catch(_e){}
      updateCheckState();
    }

    fields.forEach(field => field.addEventListener("input", () => {
      field.classList.remove("is-correct", "is-wrong");
      status.textContent = "Eingabe geändert – erneut prüfen";
      save();
      updateCheckState();
    }));
    btnCheck.addEventListener("click", check);
    btnReset.addEventListener("click", reset);
    loadSaved();
    updateCheckState();

    const body = el("div", {class:"wb-trace"}, [
      el("div", {class:"wb-trace-scroll", tabindex:"0", role:"region", "aria-label":cfg.tableLabel || cfg.title || "Ablaufspur"}, [table]),
      el("div", {class:"wb-row wb-trace-controls"}, [btnCheck, btnReset, status])
    ]);
    return {node:wrapBlock("trace", cfg, body), check, reset};
  }

  function createOrder(cfg){
    if(!Array.isArray(cfg.items)) throw new Error("Order: cfg.items must be an array");
    const rawItems = cfg.items.map((it, idx) => {
      if(it && typeof it === "object"){
        const label = String(it.label || it.text || it.id || "");
        const id = String(it.id || label || `item_${idx}`);
        return { id, label };
      }
      const label = String(it);
      return { id: label || `item_${idx}`, label };
    });

    const seen = new Set();
    const items = rawItems.map((it, idx) => {
      let id = it.id;
      if(seen.has(id)) id = `${id}__${idx}`;
      seen.add(id);
      return { id, label: it.label };
    });
    const canonicalOrder = items.map(it => it.id);
    const indexToId = items.map(it => it.id);
    const labelToId = new Map(items.map(it => [it.label, it.id]));

    function normalizeOrderEntry(v){
      if(typeof v === "number" && Number.isInteger(v)){
        const id = indexToId[v - 1];
        return id || null;
      }
      const s = String(v == null ? "" : v).trim();
      if(!s) return null;
      if(/^\d+$/.test(s)){
        const idx = Number(s);
        const id = indexToId[idx - 1];
        if(id) return id;
      }
      if(indexToId.includes(s)) return s;
      if(labelToId.has(s)) return labelToId.get(s);
      return null;
    }

    function normalizeAcceptedOrders(){
      const raw = cfg.acceptedOrders;
      if(!Array.isArray(raw) || raw.length === 0) return [canonicalOrder];
      const out = [];
      raw.forEach(ord => {
        if(!Array.isArray(ord) || ord.length !== items.length) return;
        const ids = ord.map(normalizeOrderEntry);
        if(ids.some(x => !x)) return;
        const uniq = new Set(ids);
        if(uniq.size !== items.length) return;
        if(!ids.every(id => indexToId.includes(id))) return;
        out.push(ids);
      });
      if(out.length === 0) return [canonicalOrder];
      const dedup = [];
      const seenSig = new Set();
      out.forEach(ids => {
        const sig = ids.join("|");
        if(seenSig.has(sig)) return;
        seenSig.add(sig);
        dedup.push(ids);
      });
      return dedup;
    }
    const acceptedOrders = normalizeAcceptedOrders();

    const scoreEl = el("div", {class:"wb-score", "aria-live":"polite"});
    const bank = el("div", {class:"wb-order-bank", "data-order-bank":"1"});
    const slotsWrap = el("div", {class:"wb-order-slots"});
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "order_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "order"));

    function makeChip(item){
      const chip = el("div", {class:"wb-order-chip", draggable:"true", "data-id": item.id}, [item.label]);
      chip.addEventListener("dragstart", (e) => {
        global.__wbOrderDrag = chip;
        if(e.dataTransfer){
          e.dataTransfer.setData("text/plain", item.id);
          e.dataTransfer.effectAllowed = "move";
        }
      });
      chip.addEventListener("dragend", () => { global.__wbOrderDrag = null; });
      chip.addEventListener("click", () => {
        const slot = chip.parentElement && chip.parentElement.closest(".wb-order-drop");
        if(slot) bank.appendChild(chip);
        else{
          const empty = nextEmptyDrop();
          if(empty){
            placeChipInDrop(chip, empty);
            return;
          }
        }
        updateCheckState();
        save();
      });
      return chip;
    }

    const chips = items.map(makeChip);
    const order = (cfg.shuffle === false) ? chips : shuffleDifferent(chips.slice(), chip => chip.getAttribute("data-id") || "");
    order.forEach(ch => bank.appendChild(ch));

    function nextEmptyDrop(){
      return Array.from(slotsWrap.querySelectorAll(".wb-order-drop")).find(d => !d.querySelector(".wb-order-chip")) || null;
    }

    function placeChipInDrop(chip, dropEl){
      if(!chip || !dropEl) return false;
      const existing = dropEl.querySelector(".wb-order-chip");
      if(existing && existing !== chip) bank.appendChild(existing);
      dropEl.appendChild(chip);
      updateCheckState();
      save();
      return true;
    }

    function allowDropSlot(dropEl){
      dropEl.addEventListener("dragover", (e) => e.preventDefault());
      dropEl.addEventListener("drop", (e) => {
        e.preventDefault();
        const chip = global.__wbOrderDrag;
        if(!chip) return;
        placeChipInDrop(chip, dropEl);
      });
    }

    bank.addEventListener("dragover", (e) => e.preventDefault());
    bank.addEventListener("drop", (e) => {
      e.preventDefault();
      const chip = global.__wbOrderDrag;
      if(!chip) return;
      bank.appendChild(chip);
      updateCheckState();
      save();
    });

    items.forEach((it, idx) => {
      const drop = el("div", {
        class:"wb-order-drop",
        "data-expected-id": it.id,
        "data-expected-label": it.label
      });
      allowDropSlot(drop);
      const slot = el("div", {class:"wb-order-slot"}, [
        el("div", {class:"wb-order-num"}, [`${idx + 1}.`]),
        drop
      ]);
      slotsWrap.appendChild(slot);
    });

    function save(){
      try{
        const data = Array.from(slotsWrap.querySelectorAll(".wb-order-drop")).map(d => {
          const chip = d.querySelector(".wb-order-chip");
          return chip ? (chip.getAttribute("data-id") || "") : "";
        });
        localStorage.setItem(storageKey, JSON.stringify(data));
      }catch(_e){}
    }

    function loadSaved(){
      try{
        const raw = localStorage.getItem(storageKey);
        if(!raw) return;
        const data = JSON.parse(raw);
        if(!Array.isArray(data)) return;
        const chipMap = {};
        chips.forEach(ch => {
          const id = ch.getAttribute("data-id") || "";
          if(!chipMap[id]) chipMap[id] = [];
          chipMap[id].push(ch);
        });
        Array.from(slotsWrap.querySelectorAll(".wb-order-drop")).forEach((drop, i) => {
          const id = data[i] || "";
          const pool = chipMap[id];
          if(!id || !pool || pool.length === 0) return;
          drop.appendChild(pool.shift());
        });
      }catch(_e){}
    }

    function check(){
      const drops = Array.from(slotsWrap.querySelectorAll(".wb-order-drop"));
      const gotIds = drops.map(drop => {
        const chip = drop.querySelector(".wb-order-chip");
        return chip ? (chip.getAttribute("data-id") || "") : "";
      });
      const fullMatch = acceptedOrders.find(order => order.every((id, i) => gotIds[i] !== "" && gotIds[i] === id));
      let targetOrder = fullMatch || acceptedOrders[0] || canonicalOrder;
      if(!fullMatch){
        let bestScore = -1;
        acceptedOrders.forEach(order => {
          const score = order.reduce((n, id, i) => n + ((gotIds[i] !== "" && gotIds[i] === id) ? 1 : 0), 0);
          if(score > bestScore){
            bestScore = score;
            targetOrder = order;
          }
        });
      }
      let okCount = 0;
      drops.forEach((drop, i) => {
        const slot = drop.closest(".wb-order-slot");
        if(slot) slot.classList.remove("ok","bad");
        const got = gotIds[i];
        const ok = got !== "" && got === targetOrder[i];
        if(slot) slot.classList.add(ok ? "ok" : "bad");
        if(ok) okCount += 1;
      });
      if(fullMatch) okCount = items.length;
      scoreEl.textContent = `Punkte: ${okCount}/${items.length}`;
      return {correct: okCount, total: items.length};
    }

    function reset(){
      Array.from(slotsWrap.querySelectorAll(".wb-order-slot")).forEach(s => s.classList.remove("ok","bad"));
      chips.forEach(ch => bank.appendChild(ch));
      if(cfg.shuffle !== false) shuffleDifferent(chips.slice(), chip => chip.getAttribute("data-id") || "").forEach(ch => bank.appendChild(ch));
      scoreEl.textContent = "";
      try{ localStorage.removeItem(storageKey); }catch(_e){}
      updateCheckState();
    }

    const requireComplete = cfg.requireComplete !== false;
    const btnCheck = el("button", {class:"wb-btn primary", type:"button", onclick: check}, ["Überprüfen"]);
    function updateCheckState(){
      if(!requireComplete) return;
      const allFilled = Array.from(slotsWrap.querySelectorAll(".wb-order-drop")).every(d => !!d.querySelector(".wb-order-chip"));
      btnCheck.disabled = !allFilled;
    }

    const controls = el("div", {class:"wb-row"}, [
      btnCheck,
      el("button", {class:"wb-btn", type:"button", onclick: reset}, ["Zurücksetzen"]),
      scoreEl
    ]);

    loadSaved();
    updateCheckState();
    return { node: wrapBlock("order", cfg, el("div", {}, [bank, slotsWrap, controls])), check, reset };
  }

  function categoryMatches(chip, category, interchangeableChips = []){
    if(!category) return false;
    if(chip.getAttribute("data-answer") === category) return true;
    return interchangeableChips.some(other =>
      other.textContent === chip.textContent && other.getAttribute("data-answer") === category
    );
  }

  function createCategorize(cfg){
    if(!Array.isArray(cfg.categories) || !cfg.categories.length) throw new Error("Categorize: cfg.categories must be a non-empty array");
    if(!Array.isArray(cfg.items) || !cfg.items.length) throw new Error("Categorize: cfg.items must be a non-empty array");

    const categories = cfg.categories.map((cat, idx) => ({
      id: String(cat.id || `cat_${idx+1}`),
      title: String(cat.title || `Kategorie ${idx+1}`)
    }));
    const items = cfg.items.map((item, idx) => ({
      id: String(item.id || `item_${idx+1}`),
      label: String(item.label || ""),
      category: String(item.category || "")
    }));
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "categorize_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "categorize"));

    const host = el("div", {});
    const grid = el("div", {class:"wb-categorize-grid"}, []);
    const bank = el("div", {class:"wb-categorize-bank", "data-categorize-bank":"1"}, []);
    const singlePerCategory = cfg.singlePerCategory === true;
    const status = el("div", {class:"wb-categorize-status", "aria-live":"polite"}, ["Noch nicht überprüft."]);
    let dragChip = null;
    let selectedChip = null;
    let pointerDrag = null;
    let ignoreClickUntil = 0;
    const zoneBodies = new Map();

    function allChips(){
      return qsa(".wb-categorize-chip", host);
    }

    function clearCheckState(){
      allChips().forEach(chip => chip.classList.remove("correct", "wrong"));
      status.textContent = "Noch nicht überprüft.";
    }

    function selectChip(chip){
      if(selectedChip && selectedChip !== chip) selectedChip.classList.remove("is-selected");
      selectedChip = selectedChip === chip ? null : chip;
      allChips().forEach(node => {
        const active = node === selectedChip;
        node.classList.toggle("is-selected", active);
        node.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function placeChip(chip, container){
      if(singlePerCategory && container !== bank){
        const previous = qs(".wb-categorize-chip", container);
        if(previous && previous !== chip) bank.appendChild(previous);
      }
      container.appendChild(chip);
    }

    function moveSelectedChip(container){
      if(!selectedChip || !container) return;
      placeChip(selectedChip, container);
      selectChip(selectedChip);
      clearCheckState();
      saveState();
    }

    function pointerTarget(clientX, clientY){
      const pointNode = document.elementFromPoint(clientX, clientY);
      if(!pointNode) return null;
      const zone = pointNode.closest && pointNode.closest(".wb-categorize-zone");
      if(zone && host.contains(zone)){
        return {container: qs(".wb-categorize-zone-body", zone), highlight: zone};
      }
      const targetBank = pointNode.closest && pointNode.closest(".wb-categorize-bank");
      if(targetBank === bank) return {container: bank, highlight: bank};
      return null;
    }

    function updatePointerDrag(e){
      if(!pointerDrag || e.pointerId !== pointerDrag.pointerId) return;
      e.preventDefault();
      if(!pointerDrag.moved){
        const distance = Math.hypot(e.clientX - pointerDrag.startX, e.clientY - pointerDrag.startY);
        if(distance < 8) return;
      }
      pointerDrag.moved = true;
      pointerDrag.ghost.style.left = `${e.clientX - pointerDrag.offsetX}px`;
      pointerDrag.ghost.style.top = `${e.clientY - pointerDrag.offsetY}px`;
      qsa(".wb-categorize-zone", grid).forEach(z => z.classList.remove("is-over"));
      bank.classList.remove("is-over");
      const target = pointerTarget(e.clientX, e.clientY);
      if(target) target.highlight.classList.add("is-over");
    }

    function endPointerDrag(e, cancelled){
      if(!pointerDrag || e.pointerId !== pointerDrag.pointerId) return;
      e.preventDefault();
      const active = pointerDrag;
      const target = !cancelled && active.moved ? pointerTarget(e.clientX, e.clientY) : null;
      if(target && target.container) placeChip(active.chip, target.container);
      active.chip.classList.remove("is-touch-dragging");
      if(active.ghost.parentNode) active.ghost.parentNode.removeChild(active.ghost);
      qsa(".wb-categorize-zone", grid).forEach(z => z.classList.remove("is-over"));
      bank.classList.remove("is-over");
      pointerDrag = null;
      dragChip = null;
      ignoreClickUntil = Date.now() + 400;
      if(!cancelled && !active.moved){
        selectChip(active.chip);
        return;
      }
      if(target){
        selectChip(null);
        clearCheckState();
        saveState();
      }
    }

    function saveState(){
      try{
        const data = {};
        items.forEach(item => {
          const chip = qs(`.wb-categorize-chip[data-id="${item.id}"]`, host);
          if(!chip) return;
          const zone = chip.closest(".wb-categorize-zone");
          data[item.id] = zone ? String(zone.getAttribute("data-category") || "") : "";
        });
        localStorage.setItem(storageKey, JSON.stringify(data));
      }catch(_e){}
    }

    function makeChip(item){
      const chip = el("div", {
        class:"wb-categorize-chip",
        draggable:"true",
        role:"button",
        tabindex:"0",
        "aria-pressed":"false",
        "aria-label": `${item.label} auswählen`,
        "data-id": item.id,
        "data-answer": item.category
      }, [item.label]);
      chip.addEventListener("dragstart", () => {
        dragChip = chip;
        chip.classList.remove("correct", "wrong");
      });
      chip.addEventListener("dragend", () => {
        dragChip = null;
        ignoreClickUntil = Date.now() + 250;
        qsa(".wb-categorize-zone", grid).forEach(z => z.classList.remove("is-over"));
      });
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        if(Date.now() < ignoreClickUntil) return;
        selectChip(chip);
      });
      chip.addEventListener("keydown", (e) => {
        if(e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        selectChip(chip);
      });
      chip.addEventListener("pointerdown", (e) => {
        if(e.pointerType === "mouse" || (e.button != null && e.button !== 0)) return;
        e.preventDefault();
        const rect = chip.getBoundingClientRect();
        const ghost = chip.cloneNode(true);
        ghost.classList.add("wb-categorize-drag-ghost");
        ghost.classList.remove("is-selected", "correct", "wrong");
        ghost.removeAttribute("draggable");
        ghost.style.width = `${rect.width}px`;
        ghost.style.left = `${rect.left}px`;
        ghost.style.top = `${rect.top}px`;
        document.body.appendChild(ghost);
        chip.classList.add("is-touch-dragging");
        dragChip = chip;
        clearCheckState();
        pointerDrag = {
          pointerId: e.pointerId,
          chip,
          ghost,
          startX: e.clientX,
          startY: e.clientY,
          offsetX: e.clientX - rect.left,
          offsetY: e.clientY - rect.top,
          moved: false
        };
        try{ chip.setPointerCapture(e.pointerId); }catch(_e){}
      });
      chip.addEventListener("pointermove", updatePointerDrag);
      chip.addEventListener("pointerup", (e) => endPointerDrag(e, false));
      chip.addEventListener("pointercancel", (e) => endPointerDrag(e, true));
      return chip;
    }

    categories.forEach(cat => {
      const body = el("div", {class:"wb-categorize-zone-body", "data-category-body":cat.id}, []);
      zoneBodies.set(cat.id, body);
      const heading = el("div", {class:"wb-categorize-zone-head"}, [cat.title]);
      if(singlePerCategory){
        heading.setAttribute("role", "button");
        heading.setAttribute("tabindex", "0");
        heading.addEventListener("keydown", event => {
          if(event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          moveSelectedChip(body);
        });
      }
      const zone = el("div", {class:"wb-categorize-zone", "data-category":cat.id}, [
        heading,
        body
      ]);
      zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("is-over");
      });
      zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("is-over");
        if(dragChip) placeChip(dragChip, body);
        clearCheckState();
        saveState();
      });
      zone.addEventListener("click", (e) => {
        if(e.target.closest && e.target.closest(".wb-categorize-chip")) return;
        moveSelectedChip(body);
      });
      grid.appendChild(zone);
    });

    bank.addEventListener("dragover", (e) => e.preventDefault());
    bank.addEventListener("drop", (e) => {
      e.preventDefault();
      if(dragChip) bank.appendChild(dragChip);
      clearCheckState();
      saveState();
    });
    bank.addEventListener("click", (e) => {
      if(e.target.closest && e.target.closest(".wb-categorize-chip")) return;
      moveSelectedChip(bank);
    });

    function loadState(){
      try{
        const raw = localStorage.getItem(storageKey);
        if(!raw) return false;
        const data = JSON.parse(raw);
        items.forEach(item => {
          const chip = qs(`.wb-categorize-chip[data-id="${item.id}"]`, host);
          const catId = data[item.id];
          const body = zoneBodies.get(catId);
          if(chip && body) placeChip(chip, body);
        });
        return true;
      }catch(_e){
        return false;
      }
    }

    function reset(){
      selectChip(null);
      items.forEach(item => {
        const chip = qs(`.wb-categorize-chip[data-id="${item.id}"]`, host);
        if(chip) bank.appendChild(chip);
      });
      if(cfg.shuffle !== false) shuffleDifferent(Array.from(bank.children), chip => chip.getAttribute("data-id") || "").forEach(ch => bank.appendChild(ch));
      clearCheckState();
      try{ localStorage.removeItem(storageKey); }catch(_e){}
    }

    function check(){
      let correct = 0;
      let placed = 0;
      const interchangeableChips = singlePerCategory ? allChips() : [];
      items.forEach(item => {
        const chip = qs(`.wb-categorize-chip[data-id="${item.id}"]`, host);
        if(!chip) return;
        const zone = chip.closest(".wb-categorize-zone");
        const got = zone ? String(zone.getAttribute("data-category") || "") : "";
        chip.classList.remove("correct", "wrong");
        if(!got) return;
        placed += 1;
        const ok = categoryMatches(chip, got, interchangeableChips);
        chip.classList.add(ok ? "correct" : "wrong");
        if(ok) correct += 1;
      });
      const missing = items.length - placed;
      status.textContent = missing > 0
        ? `Richtig: ${correct}/${items.length}. Es fehlen noch ${missing} Karten.`
        : `Richtig: ${correct}/${items.length}.`;
      saveState();
      return {correct: correct, total: items.length};
    }

    items.forEach(item => bank.appendChild(makeChip(item)));
    if(cfg.shuffle !== false) shuffleDifferent(Array.from(bank.children), chip => chip.getAttribute("data-id") || "").forEach(ch => bank.appendChild(ch));

    const controls = el("div", {class:"wb-row"}, [
      el("button", {class:"wb-btn primary", type:"button", onclick: check}, ["Überprüfen"]),
      el("button", {class:"wb-btn", type:"button", onclick: reset}, ["Zurücksetzen"]),
      status
    ]);

    host.appendChild(el("div", {class:"wb-drop-hint"}, ["Ziehe die Begriffe in eine Kategorie. Auf einem Touchgerät kannst du alternativ erst einen Begriff und dann die Zielkategorie antippen."]));
    host.appendChild(grid);
    host.appendChild(bank);
    host.appendChild(controls);
    loadState();
    return { node: wrapBlock("categorize", cfg, host), check, reset };
  }

  function essayFields(cfg){
    const fields = Array.isArray(cfg.fields) ? cfg.fields : [
      {label:"Antwort", key:"text", kind:"textarea", placeholder:"Schreibe hier..."}
    ];
    return fields.filter(f => String(f.key || "").trim().toLowerCase() !== "name");
  }

  let fieldPromptSequence = 0;
  function attachFieldPrompt(input, text){
    const promptText = String(text || "").trim();
    if(!promptText) return null;
    const prompt = el("p", {class:"wb-field-prompt"}, [promptText]);
    ensureId(prompt, `wb-field-prompt-${++fieldPromptSequence}`);
    const descriptions = String(input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    input.setAttribute("aria-describedby", [...descriptions, prompt.id].join(" "));
    input.removeAttribute("placeholder");
    return prompt;
  }

  function fieldPrompt(placeholder, label){
    const text = String(placeholder || "").trim();
    if(text === String(label || "").trim() || /^(?:schreibe hier|deine antwort|antwort)[.\s\u2026]*$/i.test(text)) return "";
    return text;
  }

  function mountExportPrompts(){
    qsa("textarea[data-wb-export],input[data-wb-export]").forEach(input => {
      if(input.hasAttribute("data-wb-prompt-mounted")) return;
      const text = input.getAttribute("data-wb-prompt") || fieldPrompt(input.getAttribute("placeholder"), input.getAttribute("data-wb-label"));
      const prompt = attachFieldPrompt(input, text);
      if(prompt) input.before(prompt);
      input.setAttribute("data-wb-prompt-mounted", "1");
    });
  }

  function createEssay(cfg){
    const storagePrefix = (cfg.storagePrefix != null ? String(cfg.storagePrefix) : "wb_");
    const id = String(cfg.id || "essay");
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const fields = essayFields(cfg);
    const status = el("div", {class:"wb-score", "aria-live":"polite"});
    const inputs = fields.map(f => {
      const label = el("label", {class:"wb-label"}, [String(f.label || f.key || "")]);
      const input = (f.kind === "textarea")
        ? el("textarea", {class:"wb-textarea", placeholder: String(f.placeholder || ""), "data-wb-key": String(f.key || "")})
        : el("input", {class:"wb-input", type:"text", placeholder: String(f.placeholder || ""), "data-wb-key": String(f.key || "")});
      const inputId = ensureId(input, `wb-essay-field-${++fieldPromptSequence}`);
      label.setAttribute("for", inputId);
      const prompt = attachFieldPrompt(input, f.prompt || fieldPrompt(f.placeholder, f.label));
      return {label, prompt, input, key: String(f.key || "")};
    });

    const body = el("div", {});
    inputs.forEach((fi, i) => {
      body.appendChild(fi.label);
      if(fi.prompt) body.appendChild(fi.prompt);
      body.appendChild(fi.input);
      if(i < inputs.length-1) body.appendChild(el("div", {class:"wb-spacer"}));
    });

    const storageKey = (k) => registerResetStorageKey(`${storagePrefix}${pageKey}_${id}__${k}`);
    const load = () => inputs.forEach(fi => {
      const v = localStorage.getItem(storageKey(fi.key));
      if(v != null) fi.input.value = v;
    });
    const save = () => {
      inputs.forEach(fi => {
        localStorage.setItem(storageKey(fi.key), fi.input.value || "");
      });
      status.textContent = "Gespeichert.";
      clearTimeout(global.__wbSaveTimer);
      global.__wbSaveTimer = setTimeout(() => status.textContent = "", 900);
    };
    inputs.forEach(fi => fi.input.addEventListener("input", save));
    load();

    function exportTxt(){
      const lines = [];
      inputs.forEach(fi => {
        const label = fi.label.textContent || fi.key;
        lines.push(`## ${label}
${fi.input.value || ""}
`);
      });
      const text = lines.join("\n");

      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(() => {
          status.textContent = "In Zwischenablage kopiert.";
          setTimeout(() => status.textContent = "", 1200);
        }).catch(() => {
          status.textContent = "Kopieren fehlgeschlagen.";
          setTimeout(() => status.textContent = "", 1200);
        });
        return;
      }

      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "absolute";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try{
        const ok = document.execCommand("copy");
        status.textContent = ok ? "In Zwischenablage kopiert." : "Kopieren fehlgeschlagen.";
      }catch(_e){
        status.textContent = "Kopieren fehlgeschlagen.";
      }
      setTimeout(() => status.textContent = "", 1200);
      ta.remove();
    }
    function clearSaved(){
      inputs.forEach(fi => { localStorage.removeItem(storageKey(fi.key)); fi.input.value = ""; });
      status.textContent = "Gespeichertes gelöscht.";
      setTimeout(() => status.textContent = "", 1200);
    }
    const controls = el("div", {class:"wb-row"}, [
      el("button", {class:"wb-btn", type:"button", onclick: exportTxt}, ["In Zwischenablage kopieren"]),
      el("button", {class:"wb-btn", type:"button", onclick: clearSaved}, ["Gespeichertes löschen"]),
      status
    ]);
    return { node: wrapBlock("essay", cfg, el("div", {}, [body, controls])), exportTxt, clearSaved };
  }


  function normalizeLines(value){
    if(Array.isArray(value)) return value.join("\n");
    if(value == null) return "";
    return String(value);
  }

  function createReveal(cfg){
    const question = String(cfg.question || "");
    const answer = normalizeLines(cfg.answer || "");
    const answerHtml = cfg.answerHtml != null ? normalizeLines(cfg.answerHtml) : "";
    const btnShow = String(cfg.buttonLabel || "Antwort anzeigen");
    const btnHide = String(cfg.buttonHideLabel || "Antwort verbergen");
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "reveal_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "reveal"));

    const qEl = el("div", {class:"wb-reveal-q"}, [question]);
    const aEl = el("div", {class:"wb-reveal-a", "data-wb-reveal":"1"}, []);
    if(answerHtml){
      aEl.innerHTML = answerHtml;
    }else{
      aEl.textContent = answer;
      if(answer.indexOf("\n") !== -1) aEl.style.whiteSpace = "pre-line";
    }
    aEl.style.display = "none";

    const btn = el("button", {class:"wb-btn primary wb-reveal-btn", type:"button"}, [btnShow]);
    function setOpen(isOpen){
      aEl.style.display = isOpen ? "" : "none";
      btn.textContent = isOpen ? btnHide : btnShow;
      try{ localStorage.setItem(storageKey, isOpen ? "1" : "0"); }catch(_e){}
    }
    btn.addEventListener("click", () => {
      const isHidden = aEl.style.display === "none";
      setOpen(isHidden);
    });
    try{
      if(localStorage.getItem(storageKey) === "1") setOpen(true);
    }catch(_e){}

    return { node: wrapBlock("reveal", cfg, el("div", {class:"wb-reveal"}, [qEl, btn, aEl])) };
  }

  function createRevealImage(cfg){
    const question = String(cfg.question || "");
    const src = String(cfg.src || cfg.image || "");
    const alt = String(cfg.alt || "");
    const btnShow = String(cfg.buttonLabel || "Bild anzeigen");
    const btnHide = String(cfg.buttonHideLabel || "Bild verbergen");
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey((cfg.storagePrefix || "wb_") + "revealimg_" + pageKey + "_" + (cfg.__wbKey || cfg.id || "revealimg"));

    const qEl = el("div", {class:"wb-reveal-q"}, [question]);
    const imgEl = el("img", {src, alt, class:"wb-reveal-img"}, []);
    const aEl = el("div", {class:"wb-reveal-a", "data-wb-reveal":"1"}, [imgEl]);
    aEl.style.display = "none";

    const btn = el("button", {class:"wb-btn primary wb-reveal-btn", type:"button"}, [btnShow]);
    function setOpen(isOpen){
      aEl.style.display = isOpen ? "" : "none";
      btn.textContent = isOpen ? btnHide : btnShow;
      try{ localStorage.setItem(storageKey, isOpen ? "1" : "0"); }catch(_e){}
    }
    btn.addEventListener("click", () => {
      const isHidden = aEl.style.display === "none";
      setOpen(isHidden);
    });
    try{
      if(localStorage.getItem(storageKey) === "1") setOpen(true);
    }catch(_e){}

    return { node: wrapBlock("reveal-img", cfg, el("div", {class:"wb-reveal"}, [qEl, btn, aEl])) };
  }

  function mountBlockOne(mountEl, opts={}, idx=0){
  const type = (mountEl.getAttribute("data-wb-type") || "").trim();

  const cfgScript = qs("script.wb-config[type='application/json']", mountEl);
  if(!cfgScript){
    console.warn(`[SBBlocks] Skip: Missing wb-config JSON for data-wb-type="${type}"`, mountEl);
    // Wichtig: NICHT throwen, sonst bricht alles ab
    return null;
  }

  let cfg;
  try{
    cfg = JSON.parse(cfgScript.textContent);
  }catch(err){
    console.warn("[SBBlocks] Skip: Invalid JSON in wb-config", err, mountEl);
    return null;
  }

  mountEl.__wbConfig = cfg;
  mountEl.__wbType = type;

  if(opts.storagePrefix && cfg.storagePrefix == null) cfg.storagePrefix = opts.storagePrefix;
  if(!cfg.__wbKey){
    const elKey = mountEl.getAttribute("data-wb-id");
    cfg.__wbKey = elKey || cfg.id || `${type}_${idx}`;
  }

  let inst;
  if(type === "mcq") inst = createMCQ(cfg);
  else if(type === "verify") inst = createVerify(cfg);
  else if(type === "cloze") inst = createCloze(cfg);
  else if(type === "order") inst = createOrder(cfg);
  else if(type === "categorize") inst = createCategorize(cfg);
  else if(type === "trace") inst = createTrace(cfg);
  else if(type === "heftaufgabe") inst = createHeftaufgabe(cfg, mountEl);
  else if(type === "essay") inst = createEssay(cfg);
  else if(type === "reveal") inst = createReveal(cfg);
  else if(type === "reveal-img" || type === "revealimg") inst = createRevealImage(cfg);
  else{
    console.warn(`[SBBlocks] Skip: Unknown data-wb-type="${type}"`, mountEl);
    return null;
  }

  mountEl.innerHTML = "";
  mountEl.appendChild(inst.node);
  mountEl.__wbInstance = inst;
  if(type === "heftaufgabe") typesetMath(inst.node);
  return inst;
}



  function autoMountBlocks(opts={}){
  mountExportPrompts();
  const mounts = qsa("[data-wb-type]").filter(m => !m.hasAttribute("data-wb-mounted") && !m.hasAttribute("data-wb-rendered"));
  return mounts.map((m, idx) => {
    m.setAttribute("data-wb-mounted","1");
    const inst = mountBlockOne(m, opts, idx);
    if(inst) ensureTaskIcon(m, m.getAttribute("data-wb-type") || "");
    return inst;
  }).filter(Boolean);
}



  function downloadResultsPdf(report, filename){
    if(!resultsPdfLoader){
      resultsPdfLoader = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('wb-results-pdf.js', assetsBase).href;
        script.onload = () => global.WBResultsPDF ? resolve(global.WBResultsPDF) : reject(new Error('PDF-Modul fehlt.'));
        script.onerror = () => { script.remove(); reject(new Error('PDF-Modul konnte nicht geladen werden.')); };
        document.head.appendChild(script);
      }).catch(error => { resultsPdfLoader = null; throw error; });
    }
    return resultsPdfLoader.then(module => module.save(report, filename));
  }

  function resultIsCompleted(r){
    if(r.type === 'essay') return r.fields.some(f => String(f.value || '').trim() !== '');
    if(r.type === 'text') return String(r.value || '').trim() !== '';
    if(r.type === 'puzzle') return r.res.total > 0 && r.res.items.length === r.res.total;
    if(!r.res || !r.res.items.length) return false;
    return r.res.items.every(item => Array.isArray(item.selected) ? item.selected.length > 0 : String(item.got || '').trim() !== '');
  }

  function buildResultsReport(cfg, pages, results, studentName, submittedAt, totalCorrect, totalPossible){
    const sourceText = (value, trim=true) => {
      const text = String(value == null ? '' : value);
      return trim ? text.trim() : text;
    };
    const elementText = node => {
      if(!node) return '';
      const clone = node.cloneNode(true);
      clone.querySelectorAll('img').forEach(img => img.replaceWith(document.createTextNode(img.alt || 'Bild')));
      clone.querySelectorAll('br').forEach(br => br.replaceWith(document.createTextNode('\n')));
      return clone.textContent.trim();
    };
    const types = {mcq:'Multiple Choice', verify:'Wahr oder falsch', cloze:'Lückentext', order:'Reihenfolge', categorize:'Kategorisieren', trace:'Ablaufspur', puzzle:'Zuordnung', essay:'Freitext', text:'Freitext'};
    const ordered = results.slice().sort((a, b) => {
      if(a.page !== b.page) return a.page - b.page;
      if(!a.mount || !b.mount) return 0;
      const position = a.mount.compareDocumentPosition(b.mount);
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : position & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0;
    });
    const tasks = ordered.map(r => {
      const rawConfig = r.mount && r.mount.__wbConfig || {};
      const config = r.type === 'verify' ? verifyConfig(rawConfig) : rawConfig;
      const task = {title:r.mount && r.mount.getAttribute('data-p2-title') || r.title, type:types[r.type] || 'Aufgabe', page:r.page, completed:resultIsCompleted(r), items:[]};
      if(r.res) task.score = {correct:r.res.correctCount, total:r.res.total};
      if(r.type === 'essay'){
        task.items = r.fields.map(f => ({label:sourceText(essayFields(config).find(field => field.key === f.key)?.label || f.key || 'Deine Antwort'), answer:f.value, status:String(f.value || '').trim() ? 'open' : 'empty'}));
      }else if(r.type === 'text'){
        task.items = [{label:'Deine Antwort', answer:r.value, status:String(r.value || '').trim() ? 'open' : 'empty'}];
      }else if(r.type === 'mcq' || r.type === 'verify'){
        task.items = r.res.items.map((item, index) => {
          const question = (config.questions || [])[index] || {};
          const labels = ids => ids.map(id => sourceText((question.choices || []).find(choice => choice.id === id)?.label || id)).join('; ');
          return {label:sourceText(item.text), answer:labels(item.selected), expected:labels(item.expected), status:item.selected.length ? (item.ok ? 'correct' : 'wrong') : 'empty', explanation:sourceText(question.explain || '')};
        });
      }else if(r.type === 'puzzle'){
        const lefts = qsa('[data-side="L"][data-pair]', r.mount);
        const rights = qsa('[data-side="R"][data-pair]', r.mount);
        task.items = lefts.map(left => {
          const joined = left.closest('.p2-joined');
          const chosen = joined && qs('.p2-piece[data-side="R"]', joined);
          const expected = rights.find(right => right.getAttribute('data-pair') === left.getAttribute('data-pair'));
          return {label:elementText(left), answer:elementText(chosen), expected:elementText(expected), status:chosen ? (joined.dataset.correct === '1' ? 'correct' : 'wrong') : 'empty'};
        });
      }else{
        const category = id => sourceText((config.categories || []).find(c => c.id === id)?.title || id);
        task.items = r.res.items.map((item, index) => {
          let label = item.label || `Position ${index + 1}`;
          if(r.type === 'cloze') label = `Lücke ${index + 1}`;
          if(r.type === 'trace'){
            const column = (config.columns || [])[item.column - 1];
            label = `Zeile ${item.row} · ${sourceText(typeof column === 'object' ? column.label || column.title : column) || 'Spalte ' + item.column}`;
            const given = (config.rows || [])[item.row - 1]?.cells.filter(cell => Object.hasOwn(cell, 'given')).map(cell => cell.given).join(' · ');
            if(given) label += '\n' + given;
          }
          return {label:sourceText(label), answer:r.type === 'categorize' ? category(item.got) : item.got, expected:r.type === 'categorize' ? category(item.expected) : item.expected, status:String(item.got || '').trim() ? (item.ok ? 'correct' : 'wrong') : 'empty'};
        });
        if(r.type === 'cloze'){
          const textRuns = corrected => {
            let gap = 0;
            return (config.segments || []).map(segment => {
              if(segment.t !== 'gap') return {text:sourceText(segment.v, false), bold:false};
              const item = r.res.items[gap++];
              const entered = item && String(item.got || '').trim();
              const expected = Array.isArray(segment.a) ? segment.a[0] : segment.a;
              return {text:entered ? (corrected && !item.ok ? sourceText(expected) : item.got) : '[offen]', bold:true};
            });
          };
          task.cloze = {answer:textRuns(false), correction:textRuns(true), hasWrong:task.items.some(item => item.status === 'wrong')};
        }
      }
      return task;
    });
    const learningPages = pages.filter(p => !p.node.hasAttribute('data-wb-results'));
    const completed = results.filter(resultIsCompleted);
    return {
      title:cfg.sectionTitle || cfg.bookTitle || document.title || 'Ergebnisse',
      name:studentName, submittedAt,
      summary:{correct:totalCorrect, total:totalPossible, taskDone:completed.length, taskTotal:results.length, pageDone:new Set(completed.map(r => r.page)).size, pageTotal:learningPages.length},
      chapters:learningPages.map(p => ({number:p.page, title:p.node.getAttribute('data-wb-page-title') || elementText(qs('h1,h2', p.node)), tasks:tasks.filter(task => task.page === p.page)})).filter(p => p.tasks.length)
    };
  }

 
  const WEBHOOK_COOLDOWN_MS = 5 * 60 * 1000;
  const SUBMIT_BUTTON_LOCK_MS = 3000;
  const webhookMemoryClaims = new Map();

  function webhookHash(value){
    let hash = 2166136261;
    const text = String(value || "");
    for(let i = 0; i < text.length; i++){
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function webhookCooldownKey(url){
    const path = (global.location && global.location.pathname) ? global.location.pathname : "local";
    return "wbWebhookLast:" + webhookHash(path + "|" + String(url || ""));
  }

  function claimWebhookSlot(url, requestedCooldownMs){
    const requested = Number(requestedCooldownMs);
    const cooldownMs = Number.isFinite(requested)
      ? Math.max(WEBHOOK_COOLDOWN_MS, requested)
      : WEBHOOK_COOLDOWN_MS;
    const key = webhookCooldownKey(url);
    const now = Date.now();
    let lastAttempt = Number(webhookMemoryClaims.get(key) || 0);

    try{
      const stored = Number(global.localStorage.getItem(key) || 0);
      if(Number.isFinite(stored) && stored > lastAttempt) lastAttempt = stored;
    }catch(_e){}

    const elapsed = now - lastAttempt;
    if(lastAttempt > 0 && elapsed >= 0 && elapsed < cooldownMs){
      return {allowed:false, remainingMs:cooldownMs - elapsed, cooldownMs};
    }
    if(lastAttempt > now){
      return {allowed:false, remainingMs:cooldownMs, cooldownMs};
    }

    webhookMemoryClaims.set(key, now);
    try{ global.localStorage.setItem(key, String(now)); }catch(_e){}
    return {allowed:true, remainingMs:0, cooldownMs};
  }

  function formatCooldownTime(milliseconds){
    const totalSeconds = Math.max(1, Math.ceil(Number(milliseconds || 0) / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if(minutes <= 0) return seconds + " Sekunden";
    return minutes + " Min. " + String(seconds).padStart(2, "0") + " Sek.";
  }

  async function postWebhook(url, payload, options={}){
    if(!url) throw new Error("Keine Webhook-URL konfiguriert.");
    const slot = claimWebhookSlot(url, options.cooldownMs);
    if(!slot.allowed){
      const error = new Error("Webhook-Sperrzeit aktiv.");
      error.code = "WEBHOOK_COOLDOWN";
      error.remainingMs = slot.remainingMs;
      throw error;
    }
    const response = await fetch(url, {
      method: "POST",
      headers: {"Content-Type":"application/json;charset=utf-8"},
      body: JSON.stringify(payload || {})
    });
    if(response.ok) return true;

    let detail = "";
    try{
      const body = await response.json();
      detail = body && body.error && body.error.message ? String(body.error.message) : "";
    }catch(_e){}
    throw new Error(detail || `HTTP ${response.status}`);
  }

  function getBlockMounts(root, type){
    return qsa(`[data-wb-type="${type}"]`, root).filter(m => m.__wbConfig || qs("script.wb-config", m));
  }

  function getStudentName(root){
    const inp = qs("[data-wb-student-name]", root);
    return inp ? limitName(inp.value).trim() : "";
  }

  function getSubmissionTimestamp(){
    const date = new Date();
    let local = "";
    try{
      local = new Intl.DateTimeFormat("de-DE", {
        dateStyle: "medium",
        timeStyle: "medium"
      }).format(date);
    }catch(_e){
      local = date.toLocaleString("de-DE");
    }

    let timeZone = "";
    try{
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    }catch(_e){}

    return {
      local,
      iso: date.toISOString(),
      timeZone
    };
  }

  function buildClozePrompt(cfg){
    if(!cfg || !Array.isArray(cfg.segments)) return "";
    return cfg.segments.map(s => {
      if(s.t === "text") return String(s.v || "");
      if(s.t === "gap") return "____";
      return "";
    }).join("");
  }

  function collectMCQ(mountEl, config){
    const cfg = config || mountEl.__wbConfig || {};
    const questions = Array.isArray(cfg.questions) ? cfg.questions : [];
    const qEls = qsa(".wb-q", mountEl);
    let correctCount = 0;
    const items = [];

    qEls.forEach((qEl, qi) => {
      const q = questions[qi] || {};
      const selected = getMCQSelection(qEl).sort();
      const expected = (q.correct || []).slice().sort();
      const ok = selected.length === expected.length && selected.every((v,i) => v === expected[i]);
      qEl.classList.remove("correct","wrong");
      qEl.classList.add(ok ? "correct" : "wrong");
      const fb = qs("[data-feedback]", qEl);
      if(fb) fb.textContent = q.explain || (ok ? "Richtig." : "Nicht ganz.");
      if(ok) correctCount += 1;
      items.push({ text: q.text || "", selected, expected, ok });
    });

    return { correctCount, total: qEls.length, items };
  }

  function collectVerify(mountEl){
    return collectMCQ(mountEl, verifyConfig(mountEl.__wbConfig || {}));
  }

  function collectCloze(mountEl){
    const gaps = qsa(".wb-gap", mountEl);
    let okCount = 0;
    const items = gaps.map(g => {
      let expectedList = [];
      try{
        const raw = g.getAttribute("data-answers") || "[]";
        const parsed = JSON.parse(raw);
        if(Array.isArray(parsed)){
          expectedList = parsed.map(v => String(v == null ? "" : v).trim()).filter(v => v !== "");
        }
      }catch(_){}
      if(expectedList.length === 0){
        const expected = (g.getAttribute("data-answer") || "").trim();
        if(expected) expectedList = [expected];
      }
      const chip = qs(".wb-chip", g);
      const got = chip ? (chip.getAttribute("data-token") || "").trim() : "";
      const ok = got !== "" && expectedList.includes(got);
      g.classList.remove("ok","bad");
      g.classList.add(ok ? "ok" : "bad");
      if(ok) okCount += 1;
      return { expected: expectedList.join(" | "), got, ok };
    });
    return { correctCount: okCount, total: gaps.length, items };
  }

  function collectOrder(mountEl){
    const drops = qsa(".wb-order-drop", mountEl);
    let okCount = 0;
    const items = drops.map(d => {
      const expected = d.getAttribute("data-expected-label") || "";
      const expectedId = d.getAttribute("data-expected-id") || "";
      const chip = qs(".wb-order-chip", d);
      const got = chip ? String(chip.textContent || "").trim() : "";
      const gotId = chip ? (chip.getAttribute("data-id") || "") : "";
      const ok = gotId !== "" && gotId === expectedId;
      const slot = d.closest(".wb-order-slot");
      if(slot){
        slot.classList.remove("ok","bad");
        slot.classList.add(ok ? "ok" : "bad");
      }
      if(ok) okCount += 1;
      return { expected, got, ok };
    });
    return { correctCount: okCount, total: drops.length, items };
  }

  function collectCategorize(mountEl){
    const chips = qsa(".wb-categorize-chip", mountEl);
    const interchangeableChips = mountEl.__wbConfig?.singlePerCategory === true ? chips : [];
    let okCount = 0;
    const items = chips.map(chip => {
      const expected = String(chip.getAttribute("data-answer") || "");
      const zone = chip.closest(".wb-categorize-zone");
      const got = zone ? String(zone.getAttribute("data-category") || "") : "";
      const ok = categoryMatches(chip, got, interchangeableChips);
      chip.classList.remove("correct", "wrong");
      if(got !== "") chip.classList.add(ok ? "correct" : "wrong");
      if(ok) okCount += 1;
      return {
        label: String(chip.textContent || "").trim(),
        expected: ok ? got : expected,
        got,
        ok
      };
    });
    return { correctCount: okCount, total: chips.length, items };
  }

  function collectTrace(mountEl){
    const fields = qsa("[data-wb-trace-field]", mountEl).filter(field => {
      try{return JSON.parse(field.getAttribute("data-wb-trace-answers") || "[]").length > 0;}catch(_){return false;}
    });
    let correctCount = 0;
    const items = fields.map(field => {
      let answers = [];
      try{answers = JSON.parse(field.getAttribute("data-wb-trace-answers") || "[]");}catch(_e){}
      const normalize = value => String(value == null ? "" : value).trim().toLocaleLowerCase("de-DE").replace(/\s+/g, " ").replace(/\s*([=<>+\-*/])\s*/g, "$1").replace(/,/g, ".");
      const got = String(field.value || "").trim();
      const normalizedGot = normalize(got);
      const mode = field.getAttribute("data-wb-trace-match") || "exact";
      const ok = normalizedGot !== "" && answers.some(answer => mode === "contains" ? normalizedGot.includes(normalize(answer)) : normalizedGot === normalize(answer));
      field.classList.remove("is-correct", "is-wrong");
      field.classList.add(ok ? "is-correct" : "is-wrong");
      if(ok) correctCount += 1;
      return {
        row:Number(field.getAttribute("data-wb-trace-row") || "0") + 1,
        column:Number(field.getAttribute("data-wb-trace-column") || "0") + 1,
        got,
        expected:answers.join(" | "),
        ok
      };
    });
    const status = qs(".wb-trace-status", mountEl);
    if(status) status.textContent = `Richtig: ${correctCount} von ${items.length}`;
    return {correctCount, total:items.length, items};
  }

  function collectEssay(mountEl){
    const inputs = qsa("[data-wb-key]", mountEl);
    return inputs.filter(inp => String(inp.getAttribute("data-wb-key") || "").trim().toLowerCase() !== "name")
      .map(inp => ({ key: inp.getAttribute("data-wb-key") || "", value: inp.value || "" }));
  }

  function collectPuzzle(mountEl){
    const p2 = mountEl.__p2;
    if(p2 && typeof p2.check === "function") p2.check();
    const pairs = qsa(".p2-joined", mountEl);
    const okCount = pairs.filter(w => w.dataset.correct === "1").length;
    const totalPairs = new Set(qsa(".p2-piece", mountEl).map(p => (p.getAttribute("data-pair") || "").trim())).size;
    const items = pairs.map(w => {
      const parts = qsa(".p2-piece", w);
      const left = parts.find(p => String(p.getAttribute("data-side") || "").trim().toUpperCase() === "L") || parts[0];
      const right = parts.find(p => String(p.getAttribute("data-side") || "").trim().toUpperCase() === "R") || parts[1];
      return {
        left: left ? String(left.textContent || "").trim() : "",
        right: right ? String(right.textContent || "").trim() : "",
        ok: w.dataset.correct === "1"
      };
    });
    return { correctCount: okCount, total: totalPairs, items };
  }

  // ---------- SCORM (1.2 + 2004) ----------
  function scormFindAPI(){
    let w = window;
    for(let i = 0; i < 20; i++){
      if(w.API_1484_11) return { api: w.API_1484_11, version: "2004" };
      if(w.API) return { api: w.API, version: "1.2" };
      if(!w.parent || w.parent === w) break;
      w = w.parent;
    }
    if(window.opener && window.opener !== window){
      try{
        if(window.opener.API_1484_11) return { api: window.opener.API_1484_11, version: "2004" };
        if(window.opener.API) return { api: window.opener.API, version: "1.2" };
      }catch(_){}
    }
    return null;
  }

  function scormInit(apiInfo){
    if(!apiInfo || !apiInfo.api) return false;
    try{
      if(apiInfo.version === "2004") return apiInfo.api.Initialize("") === "true";
      return apiInfo.api.LMSInitialize("") === "true";
    }catch(_){
      return false;
    }
  }

  function scormSet(apiInfo, key, value){
    try{
      if(apiInfo.version === "2004") return apiInfo.api.SetValue(key, String(value)) === "true";
      return apiInfo.api.LMSSetValue(key, String(value)) === "true";
    }catch(_){
      return false;
    }
  }

  function scormGet(apiInfo, key){
    try{
      if(apiInfo.version === "2004") return apiInfo.api.GetValue(key) || "";
      return apiInfo.api.LMSGetValue(key) || "";
    }catch(_){
      return "";
    }
  }

  function scormGetLastError(apiInfo){
    try{
      if(apiInfo.version === "2004") return Number(apiInfo.api.GetLastError && apiInfo.api.GetLastError()) || 0;
      return Number(apiInfo.api.LMSGetLastError && apiInfo.api.LMSGetLastError()) || 0;
    }catch(_){
      return 0;
    }
  }

  function scormGetErrorString(apiInfo, code){
    try{
      if(apiInfo.version === "2004"){
        return (apiInfo.api.GetErrorString && apiInfo.api.GetErrorString(String(code))) || "";
      }
      return (apiInfo.api.LMSGetErrorString && apiInfo.api.LMSGetErrorString(String(code))) || "";
    }catch(_){
      return "";
    }
  }

  function scormCommit(apiInfo){
    try{
      if(apiInfo.version === "2004") return apiInfo.api.Commit("") === "true";
      return apiInfo.api.LMSCommit("") === "true";
    }catch(_){
      return false;
    }
  }

  function scormFinish(apiInfo){
    try{
      if(apiInfo.version === "2004") return apiInfo.api.Terminate("") === "true";
      return apiInfo.api.LMSFinish("") === "true";
    }catch(_){
      return false;
    }
  }

  function sendScormResults(summary, cfg){
    const apiInfo = scormFindAPI();
    if(!apiInfo){
      try{ console.log("[SCORM] API not found"); }catch(_){}
      return false;
    }
    try{ console.log("[SCORM] API found, version:", apiInfo.version); }catch(_){}
    if(!scormInit(apiInfo)){
      const err = scormGetLastError(apiInfo);
      const errText = scormGetErrorString(apiInfo, err);
      const allowAlreadyInit = (err === 0 || err === 101 || err === 103);
      if(allowAlreadyInit){
        try{ console.log("[SCORM] Init not needed (already initialized). Code:", err, errText); }catch(_){}
      }else{
        try{ console.log("[SCORM] Init failed. Code:", err, errText); }catch(_){}
        return false;
      }
    }else{
      try{ console.log("[SCORM] Init OK"); }catch(_){}
    }

    const totalCorrect = Number(summary.totalCorrect || 0);
    const totalPossible = Number(summary.totalPossible || 0);
    const scorePct = totalPossible ? (totalCorrect / totalPossible) * 100 : 0;
    const passThreshold = (cfg && typeof cfg.scormPassThreshold === "number") ? cfg.scormPassThreshold : 0;
    const isPassed = scorePct >= passThreshold;

    let ok = true;
    if(apiInfo.version === "2004"){
      ok = scormSet(apiInfo, "cmi.score.raw", totalCorrect) && ok;
      ok = scormSet(apiInfo, "cmi.score.min", 0) && ok;
      ok = scormSet(apiInfo, "cmi.score.max", totalPossible) && ok;
      ok = scormSet(apiInfo, "cmi.score.scaled", totalPossible ? (totalCorrect / totalPossible) : 0) && ok;
      ok = scormSet(apiInfo, "cmi.completion_status", "completed") && ok;
      ok = scormSet(apiInfo, "cmi.success_status", isPassed ? "passed" : "failed") && ok;
    }else{
      ok = scormSet(apiInfo, "cmi.core.score.raw", totalCorrect) && ok;
      ok = scormSet(apiInfo, "cmi.core.score.min", 0) && ok;
      ok = scormSet(apiInfo, "cmi.core.score.max", totalPossible) && ok;
      ok = scormSet(apiInfo, "cmi.core.lesson_status", isPassed ? "passed" : "failed") && ok;
    }

    const committed = scormCommit(apiInfo);
    const finished = scormFinish(apiInfo);
    try{
      console.log("[SCORM] Set OK:", ok, "Commit OK:", committed, "Finish OK:", finished);
    }catch(_){}
    return ok && committed && finished;
  }

  function scormGetStudentName(){
    const apiInfo = scormFindAPI();
    if(!apiInfo) return "";
    const key = (apiInfo.version === "2004") ? "cmi.learner_name" : "cmi.core.student_name";
    let name = String(scormGet(apiInfo, key) || "").trim();
    if(name) return name;
    if(scormInit(apiInfo)){
      name = String(scormGet(apiInfo, key) || "").trim();
    }
    return name;
  }

  function exportResults(root, cfg, showPage){
    const results = [];
    const textLines = [];
    let totalCorrect = 0;
    let totalPossible = 0;
    let webhookStatus = null;
    const pageTotals = new Map();
    const submittedAt = getSubmissionTimestamp();

    const studentName = getStudentName(root);
    textLines.push("Abgabezeit: " + submittedAt.local + (submittedAt.timeZone ? " (" + submittedAt.timeZone + ")" : ""));
    textLines.push("Abgabezeit ISO: " + submittedAt.iso);
    textLines.push("");
    if(studentName){
      textLines.push("Name: " + studentName);
      textLines.push("");
    }

    const pages = qsa("[data-wb-page]", root)
      .filter(n => n.closest(".wb-paper"))
      .map(n => ({node:n, page:Number(n.getAttribute("data-wb-page")||"0")}))
      .sort((a,b)=>a.page-b.page);

    pages.forEach(p => {
      const pageNum = p.page;
      const pageRoot = p.node;
      let pageCorrect = 0;
      let pagePossible = 0;

      textLines.push("=== Seite " + pageNum + " ===");

      getBlockMounts(pageRoot, "mcq").forEach((m, idx) => {
        const res = collectMCQ(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Multiple Choice " + (idx+1));
        results.push({type:"mcq", title, res, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, qi) => {
          textLines.push((qi+1) + ". " + it.text);
          textLines.push("Ausgewaehlt: " + (it.selected.join(", ") || "-"));
          textLines.push("Richtig: " + (it.expected.join(", ") || "-"));
          textLines.push("Ergebnis: " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "verify").forEach((m, idx) => {
        const res = collectVerify(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Wahr oder Falsch " + (idx+1));
        results.push({type:"verify", title, res, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, qi) => {
          textLines.push((qi+1) + ". " + it.text);
          textLines.push("Ausgewaehlt: " + (it.selected.join(", ") || "-"));
          textLines.push("Richtig: " + (it.expected.join(", ") || "-"));
          textLines.push("Ergebnis: " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "cloze").forEach((m, idx) => {
        const res = collectCloze(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Lueckentext " + (idx+1));
        const prompt = buildClozePrompt(m.__wbConfig);
        results.push({type:"cloze", title, res, prompt, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        if(prompt) textLines.push("Aufgabe: " + prompt);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, gi) => {
          textLines.push((gi+1) + ". Eingabe: " + (it.got || "-") + " | Erwartet: " + (it.expected || "-") + " | " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "order").forEach((m, idx) => {
        const res = collectOrder(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Reihenfolge " + (idx+1));
        results.push({type:"order", title, res, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, oi) => {
          textLines.push((oi+1) + ". Eingabe: " + (it.got || "-") + " | Erwartet: " + (it.expected || "-") + " | " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "categorize").forEach((m, idx) => {
        const res = collectCategorize(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Kategorisieren " + (idx+1));
        results.push({type:"categorize", title, res, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, ci) => {
          textLines.push((ci+1) + ". " + it.label + " | Eingabe: " + (it.got || "-") + " | Erwartet: " + (it.expected || "-") + " | " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "trace").forEach((m, idx) => {
        const res = collectTrace(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Ablaufspur " + (idx+1));
        const columns = (m.__wbConfig && Array.isArray(m.__wbConfig.columns)) ? m.__wbConfig.columns : [];
        results.push({type:"trace", title, res, page:pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach(item => {
          const column = columns[item.column - 1];
          const columnLabel = column && typeof column === "object" ? (column.label || column.title) : column;
          textLines.push("Zeile " + item.row + ", " + (columnLabel || ("Spalte " + item.column)) + ": " + (item.got || "-") + " | Erwartet: " + (item.expected || "-") + " | " + (item.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      getBlockMounts(pageRoot, "essay").forEach((m, idx) => {
        const fields = collectEssay(m);
        const title = (m.__wbConfig && m.__wbConfig.title) ? m.__wbConfig.title : ("Text " + (idx+1));
        results.push({type:"essay", title, fields, page: pageNum, mount:m});
        textLines.push("## Seite " + pageNum + ": " + title);
        fields.forEach(f => {
          textLines.push((f.key || "") + ":");
          textLines.push(f.value || "");
        });
        textLines.push("");
      });

      qsa('[data-p2]', pageRoot).forEach((m, idx) => {
        const res = collectPuzzle(m);
        const title = "Puzzle " + (idx+1);
        results.push({type:"puzzle", title, res, page: pageNum, mount:m});
        totalCorrect += res.correctCount;
        totalPossible += res.total;
        pageCorrect += res.correctCount;
        pagePossible += res.total;
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push("Punkte: " + res.correctCount + "/" + res.total);
        res.items.forEach((it, pi) => {
          textLines.push((pi+1) + ". " + (it.left || "-") + " | " + (it.right || "-") + " | " + (it.ok ? "richtig" : "falsch"));
        });
        textLines.push("");
      });

      qsa("[data-wb-export]", pageRoot).forEach((ta, idx) => {
        const title = (ta.getAttribute("data-wb-label") || "Text " + (idx+1)).trim();
        const value = String(ta.value || "");
        results.push({type:"text", title, page: pageNum, value, mount:ta});
        textLines.push("## Seite " + pageNum + ": " + title);
        textLines.push(value || "-");
        textLines.push("");
      });

      if(pagePossible > 0){
        textLines.push("Seitenpunkte: " + pageCorrect + "/" + pagePossible);
        textLines.push("");
        pageTotals.set(pageNum, {correct: pageCorrect, total: pagePossible});
      }else{
        textLines.push("");
      }
    });

    const report = buildResultsReport(cfg, pages, results, studentName, submittedAt, totalCorrect, totalPossible);
    const pdfStatus = el('div', {class:'wb-results-pdf-status', role:'status', 'aria-live':'polite'}, []);
    const pdfButton = el('button', {class:'wb-btn', type:'button', 'data-wb-pdf-download':'1'}, ['PDF herunterladen']);
    const fileName = String(cfg && cfg.exportName || 'ergebnisse').replace(/\.(txt|pdf)$/i, '') + '.pdf';
    const savePdf = () => {
      pdfButton.disabled = true;
      pdfStatus.textContent = 'Dein PDF wird erstellt ...';
      return downloadResultsPdf(report, fileName).then(() => {
        pdfStatus.textContent = 'Dein Ergebnis-PDF wurde zum Download bereitgestellt.';
      }).catch(error => {
        try{ console.error('[PDF] Export fehlgeschlagen:', error); }catch(_){}
        pdfStatus.textContent = 'Das PDF konnte nicht erstellt werden. Deine Ergebnisse bleiben auf dieser Seite erhalten. Versuche den PDF-Download erneut.';
      }).finally(() => { pdfButton.disabled = false; });
    };
    pdfButton.addEventListener('click', savePdf);
    const resultsPage = qs('[data-wb-results="1"]', root);
    if(resultsPage){
      resultsPage.innerHTML = "";
      const wrap = el("div", {class:"wb-results-wrap"}, []);

      const typeLabel = {
        mcq: "Multiple Choice",
        verify: "Wahr oder Falsch",
        cloze: "Lückentext",
        order: "Reihenfolge",
        categorize: "Kategorisieren",
        trace: "Ablaufspur",
        puzzle: "Zuordnung",
        essay: "Freitext",
        text: "Text"
      };

      const {taskTotal:allInteractions, taskDone:doneInteractions, pageTotal:allPages, pageDone:donePages} = report.summary;

      const scorePct = totalPossible ? Math.round((totalCorrect / totalPossible) * 100) : 0;
      const bookPct = allPages ? Math.round((donePages / allPages) * 100) : 0;
      const intPct = allInteractions ? Math.round((doneInteractions / allInteractions) * 100) : 0;

      const topGrid = el("div", {class:"wb-results-topgrid"}, [
        el("div", {class:"wb-results-card"}, [
          el("div", {class:"wb-results-card-text"}, [
            el("h3", {}, ["Gesamtpunkte"]),
            el("p", {class:"wb-results-big"}, [String(totalCorrect), " / ", String(totalPossible)]),
            el("p", {class:"wb-results-small"}, [String(doneInteractions), " von ", String(allInteractions), " Aufgaben"])
          ]),
          el("div", {class:"wb-results-ring", style:`--p:${scorePct};--ring-color:var(--wb-ok)`}, [])
        ]),
        el("div", {class:"wb-results-card"}, [
          el("div", {class:"wb-results-card-text"}, [
            el("h3", {}, ["Seiten"]),
            el("p", {class:"wb-results-big wb-results-blue"}, [String(bookPct), "%"]),
            el("p", {class:"wb-results-small"}, [String(donePages), " von ", String(allPages), " Seiten mit bearbeiteten Aufgaben"])
          ]),
          el("div", {class:"wb-results-ring", style:`--p:${bookPct};--ring-color:var(--wb-blue)`}, [])
        ]),
        el("div", {class:"wb-results-card"}, [
          el("div", {class:"wb-results-card-text"}, [
            el("h3", {}, ["Aufgaben"]),
            el("p", {class:"wb-results-big wb-results-blue"}, [String(intPct), "%"]),
            el("p", {class:"wb-results-small"}, [String(doneInteractions), " von ", String(allInteractions), " Aufgaben ausgefüllt"])
          ]),
          el("div", {class:"wb-results-ring", style:`--p:${intPct};--ring-color:var(--wb-blue)`}, [])
        ])
      ]);

      const summaryHead = el("div", {class:"wb-results-summary-head"}, [
        el("div", {class:"wb-results-heading"}, ["Deine Ergebnisse"])
      ]);

      const panelTitle = cfg.bookTitle || cfg.sectionTitle || "Ergebnisse";
      const panelTopChildren = [
        el("div", {class:"wb-results-panel-title"}, [panelTitle]),
        el("p", {class:"wb-results-panel-sub"}, [String(doneInteractions), " von ", String(allInteractions), " Aufgaben ausgefüllt"])
      ];
      if(studentName){
        panelTopChildren.push(el("p", {class:"wb-results-name"}, ["Name: " + studentName]));
      }
      panelTopChildren.push(el("p", {class:"wb-results-name"}, ["Abgabe: " + submittedAt.local]));

      const tableRows = results.map(r => {
        const scoreText = r.res
          ? `${r.res.correctCount} / ${r.res.total}`
          : "-";
        const meta = typeLabel[r.type] || "Interaktion";
        return el("div", {class:"wb-results-row"}, [
          el("div", {class:"wb-results-dot"}, []),
          el("div", {}, [
            el("div", {class:"wb-results-name-text"}, [r.title || "Ohne Titel"]),
            el("div", {class:"wb-results-muted"}, [`${meta} - Seite ${r.page}`])
          ]),
          el("div", {class:"wb-results-score"}, [scoreText])
        ]);
      });

      const panel = el("div", {class:"wb-results-panel"}, [
        el("div", {class:"wb-results-panel-top"}, panelTopChildren),
        el("div", {class:"wb-results-table"}, [
          el("div", {class:"wb-results-thead"}, [
            el("div", {}, []),
            el("div", {}, []),
            el("div", {class:"wb-results-score-head"}, ["Punkte"])
          ]),
          ...tableRows
        ])
      ]);

      const scorePctClamped = Math.max(0, Math.min(100, scorePct));
      const progressBar = el("div", {class:"wb-results-progress", style:`--p:${scorePctClamped}`}, [
        el("div", {class:"wb-results-progress-track"}, [
          el("div", {class:"wb-results-progress-fill"}, [])
        ]),
        el("div", {class:"wb-results-progress-star", "aria-hidden":"true"}, [
          el("svg", {viewBox:"0 0 24 24", class:"wb-results-progress-star-svg"}, [
            el("path", {d:"M12 2.5l2.92 5.92 6.54.95-4.73 4.61 1.12 6.53L12 17.9 6.15 20.51l1.12-6.53L2.54 9.37l6.54-.95L12 2.5z"})
          ])
        ]),
        el("div", {class:"wb-results-progress-score"}, [`${totalCorrect} / ${totalPossible}`])
      ]);

      const essayItems = results
        .filter(r => r.type === "essay")
        .map(r => {
          const values = r.fields
            .map(f => {
              const label = String(f.key || "").trim();
              const value = String(f.value || "").trim();
              return (label ? (label + ": ") : "") + (value || "-");
            })
            .join("\n");
          return el("div", {class:"wb-results-essay-item"}, [
            el("div", {class:"wb-results-essay-title"}, [r.title || "Essay"]),
            el("div", {class:"wb-results-essay-text"}, [values || "-"])
          ]);
        });

      const essaysSection = el("div", {class:"wb-results-essays"}, [
        el("div", {class:"wb-results-essays-head"}, ["Freitextantworten"]),
        essayItems.length ? el("div", {class:"wb-results-essays-list"}, essayItems)
          : el("div", {class:"wb-results-muted"}, ["Keine Freitextantworten vorhanden."])
      ]);

      if(cfg && cfg.webhookUrl){
        webhookStatus = el("div", {
          class:"wb-results-webhook-status is-pending",
          role:"status",
          "aria-live":"polite"
        }, ["Ergebnisse werden online übermittelt ..."]);
      }

      wrap.appendChild(topGrid);
      wrap.appendChild(el('div', {class:'wb-results-pdf-actions'}, [pdfButton, pdfStatus]));
      wrap.appendChild(summaryHead);
      wrap.appendChild(panel);
      wrap.appendChild(progressBar);
      if(webhookStatus) wrap.appendChild(webhookStatus);
      wrap.appendChild(essaysSection);
      resultsPage.appendChild(wrap);
    }

    textLines.push("Gesamtpunkte: " + totalCorrect + "/" + totalPossible);

    const scormSent = sendScormResults({ totalCorrect, totalPossible }, cfg);
    try{ console.log("[SCORM] Submission result:", scormSent); }catch(_){}
    if(scormSent && webhookStatus){
      webhookStatus.remove();
      webhookStatus = null;
    }
    savePdf();
    if(!scormSent && cfg && cfg.webhookUrl){
      const url = String(cfg.webhookUrl).trim();
      const email = (cfg.webhookEmail != null) ? String(cfg.webhookEmail) : "";
      if(url){
        postWebhook(
          url,
          {
            name: studentName,
            email,
            message: textLines.join("\n"),
            submittedAt: submittedAt.iso,
            submittedAtLocal: submittedAt.local,
            submittedAtTimeZone: submittedAt.timeZone
          },
          { cooldownMs: cfg.webhookCooldownMs }
        )
          .then(() => {
            if(!webhookStatus) return;
            webhookStatus.className = "wb-results-webhook-status is-success";
            webhookStatus.textContent = "Ergebnisse wurden online übermittelt.";
          })
          .catch(error => {
            if(error && error.code === "WEBHOOK_COOLDOWN"){
              if(!webhookStatus) return;
              webhookStatus.className = "wb-results-webhook-status is-cooldown";
              webhookStatus.textContent = "Diese Seite wurde bereits übermittelt. Ein weiterer Webhook ist erst in " + formatCooldownTime(error.remainingMs) + " möglich. Den PDF-Download kannst du unabhängig davon nutzen.";
              return;
            }
            try{ console.error("[Webhook] Übermittlung fehlgeschlagen:", error); }catch(_e){}
            if(!webhookStatus) return;
            webhookStatus.className = "wb-results-webhook-status is-error";
            webhookStatus.textContent = "Die Online-Übermittlung ist fehlgeschlagen. Den PDF-Download kannst du unabhängig davon nutzen. Informiere deine Lehrkraft.";
          });
      }
    }

    if(resultsPage && typeof showPage === "function"){
      const pageNum = Number(resultsPage.getAttribute("data-wb-page") || "0");
      if(pageNum) showPage(pageNum);
    }
  }


  // ---------- Book + autoNav ----------
  function pageHasSimulation(pageNode){
    if(qs('meta[name="musterloesung-source"]')) return false;
    if(pageNode.getAttribute("data-wb-simulation") === "false") return false;
    if(pageNode.hasAttribute("data-wb-simulation")) return true;
    // Existing simulation mounts plus an explicit marker for future custom labs.
    const selector = [
      "[data-wb-simulation]", "[data-field-sim]", "[data-wave-sim]", "[data-photoeffect-sim]",
      "[data-ep-lab]", "[data-system-lab]", "[data-code-sim]", "[data-analog-sim]",
      "[data-variable-sim]", "[data-pwm-sim]", "[data-array-sim]"
    ].join(",");
    return qsa(selector, pageNode).some(node => !node.closest('[data-wb-simulation="false"]'));
  }

  function buildAutoNav(bookMountEl, cfg){
    const headings = Array.isArray(cfg.autoNavHeadings) && cfg.autoNavHeadings.length ? cfg.autoNavHeadings : ["h1","h2"];
    const includeBlocks = cfg.autoNavIncludeBlocks === true;
    const groupTitle = cfg.autoNavGroupTitle || (cfg.sectionTitle || cfg.bookTitle || "Inhalt");
    const items = [];
    const pageNodes = qsa("[data-wb-page]", bookMountEl).map(n => ({node:n, page:Number(n.getAttribute("data-wb-page")||"1")})).sort((a,b)=>a.page-b.page);

    pageNodes.forEach(p => {
      qsa(headings.join(","), p.node).forEach(h => {
        const label = (h.textContent || "").trim();
        if(!label) return;
        const id = ensureId(h, `h-${p.page}-${label}`);
        items.push({label, target:`#${id}`, page:p.page});
      });

      if(includeBlocks){
        qsa("[data-wb-type]", p.node).forEach(m => {
          let label = "";
          try{
            const cfgScript = qs("script.wb-config[type='application/json']", m);
            if(cfgScript){
              const bc = JSON.parse(cfgScript.textContent);
              label = (bc.title || "").trim();
            }
          }catch(_){}
          if(!label) label = (m.getAttribute("data-wb-type") || "Block").toUpperCase();
          const id = ensureId(m, `block-${p.page}-${label}`);
          items.push({label, target:`#${id}`, page:p.page});
        });
      }
    });
    return [{title: groupTitle, open:true, items}];
  }

  function mountBook(bookEl, opts={}){
    const cfg = readJsonScript(bookEl, "script.wb-book-config[type='application/json']");
    const bookTitle = cfg.bookTitle || "Buch";
    const sectionTitle = cfg.sectionTitle || bookTitle;
    const submitLabel = cfg.submitLabel || "Summary & submit";
    const nameLabel = cfg.studentNameLabel || "Name";
    const namePlaceholder = cfg.studentNamePlaceholder || "Vorname Nachname";
    const nameStorageKey = registerResetStorageKey(cfg.studentNameStorageKey || "wbStudentName");

    const pages = qsa("[data-wb-page]", bookEl).map(n => ({node:n, page:Number(n.getAttribute("data-wb-page")||"1")})).sort((a,b)=>a.page-b.page);
    let resultsPage = qs('[data-wb-results="1"]', bookEl);
    if(!pages.length) throw new Error("SBBook: keine Seiten (data-wb-page) gefunden.");
    let maxPage = cfg.maxPage || Math.max(...pages.map(p=>p.page));
    if(!resultsPage && (cfg.onSubmit === "exportResults" || cfg.onSubmit === "alert" || cfg.enableResultsPage === true)) {
      const resultsNum = maxPage + 1;
      resultsPage = document.createElement("section");
      resultsPage.setAttribute("data-wb-page", String(resultsNum));
      resultsPage.setAttribute("data-wb-page-title", String(cfg.resultsPageTitle || "Ergebnisse"));
      resultsPage.setAttribute("data-wb-results", "1");
      resultsPage.innerHTML = "<h1>Ergebnisse</h1><p class='wb-muted'>Hier erscheinen deine Ergebnisse nach dem Absenden.</p>";
      bookEl.appendChild(resultsPage);
      pages.push({node: resultsPage, page: resultsNum});
      pages.sort((a,b)=>a.page-b.page);
      maxPage = resultsNum;
    }


    let groups = cfg.groups;
    if(cfg.autoNav) groups = buildAutoNav(bookEl, {...cfg, bookTitle, sectionTitle});
    if(!Array.isArray(groups)) groups = [];

    const initialHash = (global.location && global.location.hash) ? global.location.hash : "";

    // Build skeleton
    const root = el("div", {class:"wb-book"});
    root.__wbConfig = cfg;
    const topbar = el("header", {class:"wb-topbar"}, [
      el("div", {class:"wb-top-left"}, [
        el("button", {class:"wb-hamburger", type:"button", "aria-label":"Menü"}, [
          el("svg", {width:"26", height:"26", viewBox:"0 0 24 24", html:'<path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"></path>'})
        ]),
        el("div", {class:"wb-brand"}, [bookTitle]),
        el("div", {class:"wb-present-title", "data-wb-present-h2":"1"}, ["-"])
      ]),
      el("div", {class:"wb-top-right"}, [
        el("div", {class:"wb-page-ind"}, [
          el("span", {"data-wb-pagenow":"1"}, ["1"]), " / ",
          el("span", {"data-wb-pagemax":"1"}, [String(maxPage)])
        ]),
        el("div", {class:"wb-present-ind", "data-wb-present-ind":"1"}, [
          "Seite ",
          el("span", {"data-wb-present-pagenow":"1"}, ["1"]),
          " / ",
          el("span", {"data-wb-present-pagemax":"1"}, [String(maxPage)]),
          " · Slide ",
          el("span", {"data-wb-slide-now":"1"}, ["1"]),
          " / ",
          el("span", {"data-wb-slide-max":"1"}, ["1"])
        ]),
        el("button", {class:"wb-icon-btn", type:"button", "data-wb-prev":"1", "aria-label":"Zurück"}, [
          el("svg", {width:"20", height:"20", viewBox:"0 0 24 24", html:'<path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/>'})
        ]),
        el("button", {class:"wb-icon-btn", type:"button", "data-wb-next":"1", "aria-label":"Weiter"}, [
          el("svg", {width:"20", height:"20", viewBox:"0 0 24 24", html:'<path d="m8.6 16.6 1.4 1.4 6-6-6-6-1.4 1.4L13.2 12z"/>'})
        ]),
        el("button", {class:"wb-icon-btn wb-present-btn", type:"button", "data-wb-present":"1", "aria-label":"Präsentationsmodus", "title":"Präsentationsmodus", "aria-pressed":"false"}, [
          el("svg", {width:"20", height:"20", viewBox:"0 0 24 24", html:'<path d="M3 4h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v8h16V6H4z"/>'})
        ]),
        el("button", {class:"wb-icon-btn", type:"button", "data-wb-fs":"1", "aria-label":"Vollbild"}, [
          el("svg", {width:"20", height:"20", viewBox:"0 0 24 24", html:'<path d="M9 3H3v6h2V6.41l3.29 3.3 1.42-1.42L6.41 5H9V3zm6 0v2h2.59l-3.3 3.29 1.42 1.42L19 6.41V9h2V3h-6zM9 21v-2H6.41l3.3-3.29-1.42-1.42L5 17.59V15H3v6h6zm6 0h6v-6h-2v2.59l-3.29-3.3-1.42 1.42L17.59 19H15v2z"/>'})
        ])
      ])
    ]);

    const layout = el("div", {class:"wb-layout"});
    const backdrop = el("div", {class:"wb-backdrop"});
    const sidebar = el("aside", {class:"wb-sidebar", "aria-label":"Navigation"});
    const content = el("main", {class:"wb-content"});
    const paper = el("article", {class:"wb-paper"});
    pages.forEach(p => paper.appendChild(p.node));
    content.appendChild(paper);

    // sidebar
    sidebar.appendChild(el("div", {class:"wb-side-top"}, [sectionTitle]));
    const sideNav = el("div", {class:"wb-side-nav"});
    const navLinks = [];
    const pageLabelPrefix = cfg.pageLabelPrefix || "Seite";
    const getPageTitle = (p) => {
      const t = (p && p.node && p.node.getAttribute("data-wb-page-title")) ? p.node.getAttribute("data-wb-page-title").trim() : "";
      return t || "";
    };
    const pageLabelFor = (n) => {
      const p = pages.find(x => x.page === n);
      const t = getPageTitle(p);
      return t ? `${pageLabelPrefix} ${n} - ${t}` : `${pageLabelPrefix} ${n}`;
    };
    const pageListTitle = cfg.pageListTitle || "Seiten";
    const pageNavWrap = el("div", {class:"wb-page-list"}, [
      el("div", {class:"wb-side-section-title"}, [pageListTitle])
    ]);
    const pageNav = el("div", {class:"wb-nav-items"});
    const pageByNum = new Map(pages.map(p => [p.page, p]));
    for(let n = 1; n <= maxPage; n++){
      const p = pageByNum.get(n);
      if(!p) continue;
      const pageId = ensureId(p.node, `page-${n}`);
      const href = `#${pageId}`;
      const a = el("a", {class:"wb-nav-item", href, "data-wb-target": href, "data-wb-page": String(n), "data-wb-page-list":"1"}, [
        el("span", {class:"wb-dot"}), el("span", {class:"wb-nav-page-label"}, [pageLabelFor(n)])
      ]);
      if(pageHasSimulation(p.node)){
        a.setAttribute("aria-label", pageLabelFor(n) + ", mit Simulation");
        a.setAttribute("title", "Diese Seite enthält eine Simulation.");
        a.appendChild(el("span", {class:"wb-nav-sim-badge", "aria-hidden":"true"}, ["SIM"]));
      }
      pageNav.appendChild(a);
      navLinks.push(a);
    }
    pageNavWrap.appendChild(pageNav);
    sideNav.appendChild(pageNavWrap);

    groups.forEach((g, gi) => {
      const det = el("details", {class:"wb-group", ...(g.open ? {open:""} : {})});
      det.appendChild(el("summary", {}, [
        el("span", {"data-wb-group-title":"1"}, ["Seite 1"]),
        el("span", {class:"wb-chev"}, ["›"])
      ]));
      const itemsWrap = el("div", {class:"wb-nav-items"});
      (g.items || []).forEach((it, ii) => {
        const href = it.target || "#";
        const a = el("a", {class:"wb-nav-item", href, "data-wb-target": href, "data-wb-page": String(it.page || 1)}, [
          el("span", {class:"wb-dot"}), el("span", {}, [it.label || `Item ${ii+1}`])
        ]);
        itemsWrap.appendChild(a);
        navLinks.push(a);
      });
      det.appendChild(itemsWrap);
      sideNav.appendChild(det);
    });

    const nameInput = el("input", {class:"wb-input", type:"text", maxlength: NAME_MAX_LENGTH, placeholder: namePlaceholder, "data-wb-student-name":"1"});
    try{
      const storedName = localStorage.getItem(nameStorageKey);
      if(storedName != null) nameInput.value = limitName(storedName);
    }catch(_){}
    if(!String(nameInput.value || "").trim()){
      const scormName = scormGetStudentName();
      if(scormName) nameInput.value = limitName(scormName);
    }
    nameInput.addEventListener("input", () => {
      nameInput.value = limitName(nameInput.value);
      try{
        localStorage.setItem(nameStorageKey, nameInput.value || "");
      }catch(_){}
    });
    const nameWrap = el("div", {class:"wb-name-field"}, [
      el("label", {class:"wb-label"}, [nameLabel]),
      nameInput
    ]);

    sideNav.appendChild(el("div", {class:"wb-side-footer"}, [
      nameWrap,
      el("button", {class:"wb-submit-btn", type:"button"}, [submitLabel])
    ]));
    sidebar.appendChild(sideNav);

    layout.appendChild(backdrop);
    layout.appendChild(sidebar);
    layout.appendChild(content);

    root.appendChild(topbar);
    root.appendChild(layout);

    bookEl.innerHTML = "";
    bookEl.appendChild(root);

    if(!qs('meta[name="musterloesung-source"]') && qs('[data-wb-type], [data-p2], [data-wb-export], [data-trace], input, textarea, select', paper)){
      const firstPage = pages.find(p => p.node !== resultsPage);
      const resetButton = el("button", {class:"wb-btn wb-reset-all", type:"button", "data-wb-reset-all":"1"}, ["Alle Einträge löschen"]);
      const resetActions = el("div", {class:"wb-reset-actions"}, [resetButton]);
      const heading = qs("h1", firstPage.node);
      if(heading && heading.parentElement === firstPage.node) heading.after(resetActions);
      else firstPage.node.prepend(resetActions);
      resetButton.addEventListener("click", () => {
        if(!global.confirm("Alle Antworten, Zuordnungen, Freitexte und dein gespeicherter Name auf allen Seiten dieses Lernmaterials werden in diesem Browser gelöscht.\n\nAndere Lernmaterialien und bereits abgeschickte Ergebnisse bleiben erhalten.\n\nMöchtest du wirklich alle Einträge löschen?")) return;
        try{
          resetStorageKeys.forEach(key => global.localStorage.removeItem(key));
        }catch(_error){
          global.alert("Die gespeicherten Einträge konnten nicht vollständig gelöscht werden. Bitte prüfe, ob der Browser den Zugriff auf den lokalen Speicher erlaubt.");
          return;
        }
        // Clear live fields before reloading so browser form restoration cannot retain answers.
        qsa("input, textarea", root).forEach(input => {
          if(input.type === "checkbox" || input.type === "radio") input.checked = input.defaultChecked;
          else if(input.type !== "file") input.value = input.defaultValue;
        });
        const url = new URL(global.location.href);
        url.hash = firstPage.node.id;
        global.history.replaceState(null, "", url.href);
        global.location.reload();
      });
    }

    const nowEl = qs("[data-wb-pagenow]", root);
    const prevBtn = qs("[data-wb-prev]", root);
    const nextBtn = qs("[data-wb-next]", root);
    const presentBtn = qs("[data-wb-present]", root);
    const fsBtn = qs("[data-wb-fs]", root);
    const hamBtn = qs(".wb-hamburger", root);
    const submitBtn = qs(".wb-submit-btn", root);
    const presentPageNowEl = qs("[data-wb-present-pagenow]", root);
    const presentPageMaxEl = qs("[data-wb-present-pagemax]", root);
    const slideNowEl = qs("[data-wb-slide-now]", root);
    const slideMaxEl = qs("[data-wb-slide-max]", root);
    const presentH2El = qs("[data-wb-present-h2]", root);

    const presentationToggle = cfg.presentationToggle !== false;
    const presentationRemember = cfg.presentationRemember !== false;
    const presentationModeDefault = String(cfg.presentationModeDefault || "normal").toLowerCase() === "present" ? "present" : "normal";
    const presentationSplit = String(cfg.presentationSplit || "h2-smart").toLowerCase();
    const presentationMaxFill = Math.min(0.95, Math.max(0.4, Number(cfg.presentationMaxFill || 0.82)));
    const presentationMinFill = Math.min(0.6, Math.max(0.1, Number(cfg.presentationMinFill || 0.28)));
    const presentationStorageKey = "wb_present_mode::" + (global.location && global.location.pathname ? global.location.pathname : "default");

    const pageSections = () => qsa("[data-wb-page]", root)
      .filter(n => n.closest(".wb-paper"))
      .map(n => ({node:n, page:Number(n.getAttribute("data-wb-page")||"1")}));
    const setActiveByLink = (link) => { navLinks.forEach(x=>x.classList.remove("active")); if(link) link.classList.add("active"); };
    const firstLinkOfPage = (p) => navLinks.find(a => Number(a.getAttribute("data-wb-page")||"1")===p) || null;
    const revealObservers = new Map();
    const originalDisplay = new WeakMap();
    const presentationCache = new Map();
    const presentationSlideByPage = new Map();
    let isPresentationMode = false;
    let presentationRequestedFullscreen = false;

    if(presentPageNowEl) presentPageNowEl.textContent = "1";
    if(presentPageMaxEl) presentPageMaxEl.textContent = String(maxPage);
    if(slideNowEl) slideNowEl.textContent = "1";
    if(slideMaxEl) slideMaxEl.textContent = "1";
    if(presentH2El) presentH2El.textContent = "-";

    function rememberPresentationMode(on){
      if(!presentationRemember) return;
      try{ localStorage.setItem(presentationStorageKey, on ? "present" : "normal"); }catch(_){}
    }

    function shouldStartInPresentationMode(){
      if(!presentationToggle) return false;
      if(!presentationRemember) return presentationModeDefault === "present";
      try{
        const v = localStorage.getItem(presentationStorageKey);
        if(v === "present" || v === "normal") return v === "present";
      }catch(_){}
      return presentationModeDefault === "present";
    }

    function getPageByNumber(n){
      return pageSections().find(p => p.page === n) || null;
    }

    function getTopLevelBlocks(pageNode){
      if(!pageNode) return [];
      return Array.from(pageNode.children).filter(n => {
        if(!n || n.nodeType !== 1) return false;
        if(String(n.tagName || "").toLowerCase() === "script") return false;
        if(n.classList && n.classList.contains("wb-section-break")) return false;
        return true;
      });
    }

    function getNodeHeight(node){
      if(!node || !node.getBoundingClientRect) return 0;
      const rect = node.getBoundingClientRect();
      let mt = 0, mb = 0;
      try{
        const cs = global.getComputedStyle(node);
        mt = parseFloat(cs.marginTop || "0") || 0;
        mb = parseFloat(cs.marginBottom || "0") || 0;
      }catch(_){}
      return rect.height + mt + mb;
    }

    function splitGroupByHeight(nodes, maxPx, minPx){
      const chunks = [];
      let cur = [];
      let curH = 0;
      const softMaxPx = maxPx * 1.28;
      nodes.forEach(node => {
        const h = getNodeHeight(node);
        if(cur.length >= 3 && (curH + h) > softMaxPx){
          chunks.push(cur);
          cur = [node];
          curH = h;
        }else{
          cur.push(node);
          curH += h;
        }
      });
      if(cur.length) chunks.push(cur);
      if(chunks.length <= 1) return chunks;
      const out = [];
      for(let i = 0; i < chunks.length; i++){
        const c = chunks[i];
        const cH = c.reduce((s, n) => s + getNodeHeight(n), 0);
        if(cH < minPx && i < chunks.length - 1){
          const n = chunks[i + 1];
          const nH = n.reduce((s, x) => s + getNodeHeight(x), 0);
          if((cH + nH) <= softMaxPx){
            chunks[i + 1] = c.concat(n);
            continue;
          }
        }
        out.push(c);
      }
      return out;
    }

    function buildPresentationSlides(pageNode){
      if(!pageNode) return [];
      const pageNum = Number(pageNode.getAttribute("data-wb-page") || "1");
      const cached = presentationCache.get(pageNum);
      if(cached) return cached;

      const nodes = getTopLevelBlocks(pageNode);
      if(!nodes.length){
        const emptySlides = [];
        presentationCache.set(pageNum, emptySlides);
        return emptySlides;
      }

      const savedDisplay = nodes.map(node => node.style.display || "");
      nodes.forEach(node => { node.style.display = originalDisplay.has(node) ? (originalDisplay.get(node) || "") : ""; });

      let slides = [];
      try{
        let groups = [];
        if(presentationSplit === "h2-smart"){
          let cur = [];
          nodes.forEach(node => {
            const tn = String(node.tagName || "").toLowerCase();
            if(tn === "h2" && cur.length){
              groups.push(cur);
              cur = [node];
            }else{
              cur.push(node);
            }
          });
          if(cur.length) groups.push(cur);
        }else{
          groups = [nodes.slice()];
        }

        const available = Math.max(220, content.clientHeight - 24);
        const maxPx = available * presentationMaxFill;
        const minPx = available * presentationMinFill;
        if(presentationSplit === "h2-smart" && groups.length > 1){
          const first = groups[0];
          const second = groups[1];
          const firstBody = first.filter(n => {
            const tn = String(n.tagName || "").toLowerCase();
            return tn !== "h1" && tn !== "h2";
          });
          const firstBodyH = firstBody.reduce((s, n) => s + getNodeHeight(n), 0);
          const firstH = first.reduce((s, n) => s + getNodeHeight(n), 0);
          const secondH = second.reduce((s, n) => s + getNodeHeight(n), 0);
          const introIsShort = firstBody.length <= 2 && firstBodyH <= (minPx * 1.15);
          if(introIsShort && (firstH + secondH) <= (maxPx * 1.22)){
            groups[0] = first.concat(second);
            groups.splice(1, 1);
          }
        }
        groups.forEach(group => {
          splitGroupByHeight(group, maxPx, minPx).forEach(chunk => {
            if(chunk.length) slides.push(chunk);
          });
        });
        if(!slides.length) slides.push(nodes.slice());

        // Post-merge: vermeidet sehr kleine Folien nach dem ersten Split.
        if(slides.length > 1){
          const getSlideHeight = (slide) => slide.reduce((s, n) => s + getNodeHeight(n), 0);
          const tinyPx = minPx * 1.45;
          const mergeLimitPx = maxPx * 1.35;
          const merged = [];
          for(let i = 0; i < slides.length; i++){
            const cur = slides[i];
            const curH = getSlideHeight(cur);
            const next = i < slides.length - 1 ? slides[i + 1] : null;
            const nextH = next ? getSlideHeight(next) : 0;
            const curIsTiny = curH < tinyPx || cur.length <= 2;
            if(curIsTiny && next && (curH + nextH) <= mergeLimitPx){
              slides[i + 1] = cur.concat(next);
              continue;
            }
            merged.push(cur);
          }
          slides = merged.length ? merged : slides;
        }
      }finally{
        nodes.forEach((node, i) => { node.style.display = savedDisplay[i]; });
      }

      presentationCache.set(pageNum, slides);
      return slides;
    }

    function setNodeVisible(node, visible){
      if(!node || !node.style) return;
      if(!originalDisplay.has(node)){
        originalDisplay.set(node, node.style.display || "");
      }
      if(visible){
        node.style.display = originalDisplay.get(node) || "";
      }else{
        node.style.display = "none";
      }
    }

    function restorePageContent(pageNode){
      if(pageNode && pageNode.classList) pageNode.classList.remove("wb-present-sparse");
      getTopLevelBlocks(pageNode).forEach(node => setNodeVisible(node, true));
    }

    function restoreAllPageContent(){
      pageSections().forEach(p => restorePageContent(p.node));
    }

    function getHeadingForSlide(pageNode, slideNodes){
      if(!pageNode || !slideNodes || !slideNodes.length) return "-";
      const all = getTopLevelBlocks(pageNode);
      const first = slideNodes[0];
      const firstIdx = all.indexOf(first);
      for(let i = slideNodes.length - 1; i >= 0; i--){
        const n = slideNodes[i];
        if(String(n.tagName || "").toLowerCase() === "h2"){
          return (n.textContent || "").trim() || "-";
        }
      }
      if(firstIdx >= 0){
        for(let i = firstIdx; i >= 0; i--){
          const n = all[i];
          if(String(n.tagName || "").toLowerCase() === "h2"){
            return (n.textContent || "").trim() || "-";
          }
        }
      }
      const h1 = qs("h1", pageNode);
      return h1 ? ((h1.textContent || "").trim() || "-") : "-";
    }

    function updatePresentationIndicator(pageNum, slideNum, slideTotal, headingText){
      if(presentPageNowEl) presentPageNowEl.textContent = String(pageNum);
      if(presentPageMaxEl) presentPageMaxEl.textContent = String(maxPage);
      if(slideNowEl) slideNowEl.textContent = String(slideNum);
      if(slideMaxEl) slideMaxEl.textContent = String(slideTotal);
      if(presentH2El) presentH2El.textContent = String(headingText || "-");
    }

    function showPresentationSlide(pageNum, slideIndex){
      const pageEntry = getPageByNumber(pageNum);
      if(!pageEntry || !pageEntry.node) return;
      const slides = buildPresentationSlides(pageEntry.node);
      const totalSlides = Math.max(1, slides.length || 1);
      const idx = Math.max(0, Math.min(totalSlides - 1, Number(slideIndex) || 0));
      presentationSlideByPage.set(pageNum, idx);
      prevBtn.disabled = !(idx > 0 || pageNum > 1);
      nextBtn.disabled = !(idx < totalSlides - 1 || pageNum < maxPage);

      const visibleSet = new Set(slides[idx] || []);
      getTopLevelBlocks(pageEntry.node).forEach(node => setNodeVisible(node, visibleSet.has(node)));
      const visibleNodes = slides[idx] || [];
      const visibleHeight = visibleNodes.reduce((s, n) => s + getNodeHeight(n), 0);
      const sparseThreshold = Math.max(180, (content.clientHeight || 0) * 0.42);
      pageEntry.node.classList.toggle("wb-present-sparse", visibleHeight > 0 && visibleHeight < sparseThreshold);
      updatePresentationIndicator(pageNum, idx + 1, totalSlides, getHeadingForSlide(pageEntry.node, slides[idx] || []));
      if(content && content.scrollTo) content.scrollTo({top:0, behavior:"auto"});
    }

    function getSlideCount(pageNum){
      const pageEntry = getPageByNumber(pageNum);
      if(!pageEntry || !pageEntry.node) return 1;
      const slides = buildPresentationSlides(pageEntry.node);
      return Math.max(1, slides.length || 1);
    }

    function findSlideForTarget(pageNum, targetNode){
      if(!targetNode) return 0;
      const pageEntry = getPageByNumber(pageNum);
      if(!pageEntry || !pageEntry.node) return 0;
      const slides = buildPresentationSlides(pageEntry.node);
      for(let i = 0; i < slides.length; i++){
        const found = slides[i].some(n => n === targetNode || (n.contains && n.contains(targetNode)));
        if(found) return i;
      }
      return 0;
    }

    function invalidatePresentationCache(){
      presentationCache.clear();
    }

    function updatePresentationButtonState(){
      if(!presentBtn) return;
      presentBtn.setAttribute("aria-pressed", isPresentationMode ? "true" : "false");
      presentBtn.setAttribute("title", isPresentationMode ? "Präsentationsmodus beenden" : "Präsentationsmodus");
    }

    let pseudoFullscreenActive = false;
    let fullscreenPinned = false;

    function setPseudoFullscreen(on){
      const enable = !!on;
      pseudoFullscreenActive = enable;
      root.classList.toggle("wb-pseudo-fullscreen", enable);
      if(document && document.documentElement){
        document.documentElement.classList.toggle("wb-global-fs", enable);
      }
      if(document && document.body){
        document.body.classList.toggle("wb-global-fs", enable);
      }
    }

    function getActiveFullscreenElement(){
      return (
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement ||
        null
      );
    }

    function isIOSLike(){
      try{
        const ua = navigator.userAgent || "";
        const iOSUA = /iPad|iPhone|iPod/.test(ua);
        const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
        return iOSUA || iPadOS;
      }catch(_){
        return false;
      }
    }

    async function requestRootFullscreen(){
      const req = root.requestFullscreen || root.webkitRequestFullscreen || root.msRequestFullscreen;
      if(!req) return false;
      const result = req.call(root);
      if(result && typeof result.then === "function"){
        await result;
      }
      return true;
    }

    function wait(ms){
      return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function exitAnyFullscreen(){
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if(!exit) return false;
      const result = exit.call(document);
      if(result && typeof result.then === "function"){
        await result;
      }
      return true;
    }

    async function enterBookFullscreen(){
      fullscreenPinned = true;
      if(pseudoFullscreenActive) return true;
      if(isIOSLike()){
        // iPad/iOS: keep a stable fullscreen-like mode independent of native API quirks.
        setPseudoFullscreen(true);
        try{
          const active = getActiveFullscreenElement();
          if(active !== root){
            const entered = await requestRootFullscreen();
            if(entered){
              await wait(80);
              if(getActiveFullscreenElement() === root){
                setPseudoFullscreen(false);
              }
            }
          }
        }catch(_){}
        return true;
      }
      try{
        const active = getActiveFullscreenElement();
        if(active !== root){
          const entered = await requestRootFullscreen();
          if(!entered){
            setPseudoFullscreen(true);
            return true;
          }
          // iPad/Safari can resolve requestFullscreen without actually entering fullscreen.
          // Verify state and fall back when native fullscreen was not applied.
          await wait(80);
          if(getActiveFullscreenElement() !== root){
            setPseudoFullscreen(true);
            return true;
          }
        }
        return true;
      }catch(_){
        // iPad/Safari may reject native fullscreen depending on context/version.
        // Keep the feature usable by falling back to pseudo fullscreen.
        setPseudoFullscreen(true);
        return true;
      }
    }

    async function exitBookFullscreen(){
      fullscreenPinned = false;
      if(pseudoFullscreenActive){
        setPseudoFullscreen(false);
        return true;
      }
      try{
        const active = getActiveFullscreenElement();
        if(active){
          const exited = await exitAnyFullscreen();
          return !!exited;
        }
        return true;
      }catch(_){
        return false;
      }
    }

    function isBookFullscreenActive(){
      return pseudoFullscreenActive || getActiveFullscreenElement() === root;
    }

    function syncFullscreenStateAfterNativeExit(){
      const active = getActiveFullscreenElement();
      if(active === root){
        if(pseudoFullscreenActive) setPseudoFullscreen(false);
        return;
      }
      if(fullscreenPinned && !pseudoFullscreenActive && isIOSLike()){
        setPseudoFullscreen(true);
      }
    }

    function getRevealTargets(pageNode){
      if(!pageNode) return [];
      const selector = [
        "h1","h2","h3","h4","h5","h6",
        "p","li","blockquote","figure","figcaption","table","pre","img",
        ".wb-block",".wb-callout",".wb-soft-callout"
      ].join(",");
      return qsa(selector, pageNode).filter(node => {
        if(node.matches('[data-wb-type="heftaufgabe"] > h2')) return false;
        if(node.tagName && node.tagName.toLowerCase() === "img"){
          if(node.closest(".wb-task-icon")) return false;
        }
        const groupedParent = node.parentElement && node.parentElement.closest(".wb-block,.wb-callout,.wb-soft-callout,figure,table,pre,blockquote");
        if(groupedParent && groupedParent !== node) return false;
        return true;
      });
    }

    function markRevealDone(node){
      if(!node) return;
      node.classList.remove("wb-reveal-item-pending");
      node.classList.add("wb-reveal-item-done");
      node.setAttribute("data-wb-reveal-done", "1");
    }

    function revealVisibleTargetsNow(pageNode){
      if(!pageNode) return;
      const cRect = content.getBoundingClientRect();
      getRevealTargets(pageNode).forEach(node => {
        if(node.getAttribute("data-wb-reveal-done") === "1") return;
        const nRect = node.getBoundingClientRect();
        const visible = nRect.bottom > cRect.top + 8 && nRect.top < cRect.bottom - 8;
        if(visible) markRevealDone(node);
      });
    }

    function armRevealObserver(idx){
      const activePage = pageSections().find(p => p.page === idx);
      if(!activePage || !activePage.node) return;
      const pageNode = activePage.node;
      const oldObs = revealObservers.get(idx);
      if(oldObs) oldObs.disconnect();

      const obs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if(!entry.isIntersecting) return;
          markRevealDone(entry.target);
          obs.unobserve(entry.target);
        });
      }, {root: content, threshold: 0.2});
      revealObservers.set(idx, obs);

      getRevealTargets(pageNode).forEach(node => {
        node.removeAttribute("data-wb-reveal-done");
        node.classList.add("wb-reveal-item-pending");
        node.classList.remove("wb-reveal-item-done");
        obs.observe(node);
      });
      requestAnimationFrame(() => revealVisibleTargetsNow(pageNode));
    }

    function showPage(n, scrollToSel, presentationOpts){
      const idx = Math.max(1, Math.min(maxPage, n));
      nowEl.textContent = String(idx);
      const pageLabel = pageLabelFor(idx);
      qsa("[data-wb-group-title]", root).forEach(el => el.textContent = pageLabel);
      pageSections().forEach(p => p.node.style.display = (p.page === idx) ? "" : "none");
      navLinks.forEach(link => {
        const isPageList = link.hasAttribute("data-wb-page-list");
        const linkPage = Number(link.getAttribute("data-wb-page") || "0");
        link.style.display = (isPageList || linkPage === idx) ? "" : "none";
      });
      prevBtn.disabled = idx <= 1;
      nextBtn.disabled = idx >= maxPage;

      const active = navLinks.find(a => a.classList.contains("active"));
      if(!active || Number(active.getAttribute("data-wb-page")||"1") !== idx) setActiveByLink(firstLinkOfPage(idx));

      const activePage = pageSections().find(p => p.page === idx);
      const target = scrollToSel ? qs(scrollToSel, root) : null;
      const topbarH = (qs(".wb-topbar", root) && qs(".wb-topbar", root).offsetHeight) ? qs(".wb-topbar", root).offsetHeight : 0;
      const scrollContainer = content;
   
      const scrollToNode = (node, smooth) => {
        if(!node) return;
        if(scrollContainer && scrollContainer.scrollTo){
          const cRect = scrollContainer.getBoundingClientRect();
          const nRect = node.getBoundingClientRect();
          let y = (nRect.top - cRect.top) + scrollContainer.scrollTop;
          if (y < 0) y = 0;
          scrollContainer.scrollTo({top: y, behavior: smooth ? "smooth" : "auto"});
          return;
        }
        var y = node.getBoundingClientRect().top + global.pageYOffset - topbarH;
        if (y < 50) y = 0;
        global.scrollTo({top: y, behavior: smooth ? "smooth" : "instant"});
      };
      if(target && activePage && activePage.node.contains(target)){
        scrollToNode(target, true);
      }else if(activePage){
        scrollToNode(activePage.node, false);
      }else{
        scrollToNode(paper, false);
      }
      if(isPresentationMode){
        const requestedSlide = presentationOpts && Number.isFinite(Number(presentationOpts.slideIndex))
          ? Number(presentationOpts.slideIndex)
          : presentationSlideByPage.get(idx);
        showPresentationSlide(idx, Number.isFinite(Number(requestedSlide)) ? Number(requestedSlide) : 0);
      }else{
        armRevealObserver(idx);
      }
    }

    async function setPresentationMode(on, options = {}){
      if(!presentationToggle) return;
      const enable = !!on;
      if(enable === isPresentationMode) return;
      isPresentationMode = enable;
      root.classList.toggle("wb-present-mode", isPresentationMode);
      updatePresentationButtonState();
      rememberPresentationMode(isPresentationMode);

      if(isPresentationMode){
        closeNav();
        invalidatePresentationCache();
        const pageNum = Number(nowEl.textContent || "1");
        showPage(pageNum, null, {slideIndex: 0});
        if(options.skipFullscreen !== true){
          const entered = await enterBookFullscreen();
          if(entered){
            presentationRequestedFullscreen = true;
          }
        }
      }else{
        restoreAllPageContent();
        if(presentationRequestedFullscreen && isBookFullscreenActive()){
          await exitBookFullscreen();
        }
        presentationRequestedFullscreen = false;
        if(slideNowEl) slideNowEl.textContent = "1";
        if(slideMaxEl) slideMaxEl.textContent = "1";
        if(presentH2El) presentH2El.textContent = "-";
        const pageNum = Number(nowEl.textContent || "1");
        showPage(pageNum);
      }
    }

    function goNext(){
      const pageNum = Number(nowEl.textContent || "1");
      if(isPresentationMode){
        const slideCount = getSlideCount(pageNum);
        const currentSlide = presentationSlideByPage.has(pageNum) ? Number(presentationSlideByPage.get(pageNum)) : 0;
        if(currentSlide < slideCount - 1){
          showPresentationSlide(pageNum, currentSlide + 1);
          return;
        }
        if(pageNum < maxPage){
          showPage(pageNum + 1, null, {slideIndex: 0});
        }
        return;
      }
      showPage(pageNum + 1);
    }

    function goPrev(){
      const pageNum = Number(nowEl.textContent || "1");
      if(isPresentationMode){
        const currentSlide = presentationSlideByPage.has(pageNum) ? Number(presentationSlideByPage.get(pageNum)) : 0;
        if(currentSlide > 0){
          showPresentationSlide(pageNum, currentSlide - 1);
          return;
        }
        if(pageNum > 1){
          const prevPage = pageNum - 1;
          showPage(prevPage);
          showPresentationSlide(prevPage, getSlideCount(prevPage) - 1);
        }
        return;
      }
      showPage(pageNum - 1);
    }

    const closeNav = () => root.classList.remove("nav-open");
    const toggleNav = () => root.classList.toggle("nav-open");
    hamBtn.addEventListener("click", toggleNav);
    backdrop.addEventListener("click", closeNav);

    navLinks.forEach(a => a.addEventListener("click", (e) => {
      e.preventDefault();
      const page = Number(a.getAttribute("data-wb-page")||"1");
      const target = a.getAttribute("data-wb-target") || a.getAttribute("href");
      const isPageList = a.hasAttribute("data-wb-page-list");
      showPage(page, isPageList ? null : target);
      if(isPresentationMode && !isPageList && String(target || "").startsWith("#")){
        const targetNode = qs(target, root);
        showPresentationSlide(page, findSlideForTarget(page, targetNode));
      }
      setActiveByLink(a);
      closeNav();
      try{ history.replaceState(null, "", a.getAttribute("href")); }catch(_){}
    }));

    prevBtn.addEventListener("click", goPrev);
    nextBtn.addEventListener("click", goNext);
    root.addEventListener("keydown", (e) => {
      if(e.defaultPrevented) return;
      const target = e.target;
      if(target && (
        (typeof target.closest === "function" && target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) ||
        target.isContentEditable
      )){
        return;
      }
      if(e.key === "ArrowLeft" || e.key === "PageUp"){
        e.preventDefault();
        goPrev();
        return;
      }
      if(e.key === "ArrowRight" || e.key === "PageDown" || e.key === " "){
        e.preventDefault();
        goNext();
        return;
      }
      if(isPresentationMode && e.key === "Escape"){
        e.preventDefault();
        setPresentationMode(false, {skipFullscreen:true});
      }
    });
    root.tabIndex = -1;
    root.focus({preventScroll:true});

    fsBtn.addEventListener("click", async () => {
      if(isBookFullscreenActive()) await exitBookFullscreen();
      else await enterBookFullscreen();
    });
    document.addEventListener("fullscreenchange", syncFullscreenStateAfterNativeExit);
    document.addEventListener("webkitfullscreenchange", syncFullscreenStateAfterNativeExit);
    if(presentBtn){
      if(!presentationToggle){
        presentBtn.style.display = "none";
      }else{
        presentBtn.addEventListener("click", () => setPresentationMode(!isPresentationMode));
      }
    }

    let presentResizeTimer = 0;
    global.addEventListener("resize", () => {
      if(!isPresentationMode) return;
      clearTimeout(presentResizeTimer);
      presentResizeTimer = setTimeout(() => {
        invalidatePresentationCache();
        const pageNum = Number(nowEl.textContent || "1");
        showPresentationSlide(pageNum, presentationSlideByPage.has(pageNum) ? Number(presentationSlideByPage.get(pageNum)) : 0);
      }, 80);
    });

    let submitClickLocked = false;
    submitBtn.addEventListener("click", () => {
      if(submitClickLocked) return;
      const nameInputEl = qs("[data-wb-student-name]", root);
      if(nameInputEl && !String(nameInputEl.value || "").trim()){
        alert("Bitte gib deinen Namen ein.");
        nameInputEl.focus();
        return;
      }
      submitClickLocked = true;
      const originalSubmitLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.textContent = "Bitte kurz warten ...";
      global.setTimeout(() => {
        submitClickLocked = false;
        submitBtn.disabled = false;
        submitBtn.removeAttribute("aria-busy");
        submitBtn.textContent = originalSubmitLabel;
      }, Math.max(2000, Number(cfg.submitLockMs) || SUBMIT_BUTTON_LOCK_MS));
      if(cfg.onSubmit === "exportResults" || cfg.onSubmit === "alert") {
        exportResults(root, cfg, showPage);
      } else if(typeof opts.onSubmit === "function") {
        opts.onSubmit({root, cfg});
      }
    });

    let startPage = Number(cfg.startPage || 1);
    if(initialHash){
      const link = navLinks.find(a => a.getAttribute("href") === initialHash);
      if(link){
        startPage = Number(link.getAttribute("data-wb-page")||startPage);
        setActiveByLink(link);
        showPage(startPage, initialHash);
        if(shouldStartInPresentationMode()){
          setPresentationMode(true);
        }
        return {root, showPage};
      }
    }
    setActiveByLink(firstLinkOfPage(startPage));
    showPage(startPage);
    if(shouldStartInPresentationMode()){
      setPresentationMode(true);
    }
    return {root, showPage};
  }

  function autoMountBooks(opts={}){
    const mounts = qsa("[data-wb-book]").filter(m => !m.hasAttribute("data-wb-mounted"));
    return mounts.map(m => { m.setAttribute("data-wb-mounted","1"); return mountBook(m, opts); });
  }

  // ---------- Theme ----------
  const DEFAULT_THEMES = [
    {id: "default", label: "Standard"},
    {id: "candy", label: "Candy"},
    {id: "mint", label: "Mint"},
    {id: "sunset", label: "Sunset"},
    {id: "dark", label: "Dark"},
    {id: "dark-blue", label: "Dark Blue"}
  ];

  function normalizeThemeId(id){
    const value = String(id || "");
    return value === "grau" ? "dark" : value;
  }

  function normalizeThemes(list){
    const src = Array.isArray(list) && list.length ? list : DEFAULT_THEMES;
    return src.map(t => {
      if(typeof t === "string") return {id: normalizeThemeId(t), label: t};
      if(t && typeof t === "object") return {id: normalizeThemeId(t.id), label: String(t.label || t.id || "")};
      return null;
    }).filter(t => t && t.id);
  }

  function mountTheme(bookRoot, opts={}){
    const root = bookRoot;
    if(!root || root.hasAttribute("data-wb-theme-mounted")) return null;

    const topRight = qs(".wb-top-right", root);
    if(!topRight) return null;

    const cfg = root.__wbConfig || {};
    const themes = normalizeThemes(cfg.themes);
    const isKnown = (id) => themes.some(t => t.id === normalizeThemeId(id));
    const defaultTheme = isKnown(cfg.themeDefault) ? normalizeThemeId(cfg.themeDefault) : "default";
    const storageKey = String(cfg.themeStorageKey || "wbTheme");
    const stored = localStorage.getItem(storageKey);
    const active = isKnown(stored) ? normalizeThemeId(stored) : defaultTheme;

    const applyTheme = (id) => {
      id = normalizeThemeId(id);
      if(id === "default") root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", id);
    };
    applyTheme(active);

    const wrap = document.createElement("div");
    wrap.className = "wb-theme-wrap";

    const label = document.createElement("span");
    label.className = "wb-theme-label";
    label.textContent = "Theme";

    const select = document.createElement("select");
    select.className = "wb-theme-select";
    themes.forEach(t => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = t.label;
      select.appendChild(opt);
    });
    select.value = active;
    select.addEventListener("change", () => {
      const nextTheme = normalizeThemeId(select.value);
      applyTheme(nextTheme);
      localStorage.setItem(storageKey, nextTheme);
    });

    wrap.appendChild(label);
    wrap.appendChild(select);
    topRight.insertBefore(wrap, topRight.firstChild);

    root.setAttribute("data-wb-theme-mounted", "1");
    return {root, themes, active};
  }

  function autoMountThemes(opts={}){
    const mounts = qsa(".wb-book").filter(m => !m.hasAttribute("data-wb-theme-mounted"));
    return mounts.map(m => mountTheme(m, opts)).filter(Boolean);
  }


  // ---------- Puzzle2 (2-Teile zusammenfuehren) ----------
  // ---------- Puzzle2 (STRICT, 2 banks: left/right, NO pointer-capture) ----------
  // ---------- Puzzle2 (STRICT, 2 banks: left/right, Pointer+Touch+Mouse) ----------
function initPuzzle2(root, idx=0){
    const leftBank  = qs("[data-left-bank]", root);
    const rightBank = qs("[data-right-bank]", root);
    const solved    = qs("[data-solved]", root);
    const scoreEl   = qs("[data-score]", root);
    const btnShuffle= qs("[data-shuffle]", root);
    const btnReset  = qs("[data-reset]", root);
    const btnCheck  = qs("[data-check]", root);
    const p2Id = root.getAttribute("data-p2-id") || root.id || `p2_${idx}`;
    const requireComplete = String(root.getAttribute("data-p2-require-complete") || "").toLowerCase() !== "false";
    const pageKey = (global.location && (global.location.pathname || global.location.href || "")) || "";
    const storageKey = registerResetStorageKey("wb_p2_" + pageKey + "_" + p2Id);

    if(!leftBank || !rightBank || !solved) return;

    // Diagnose (einmal pro Puzzle)
    try { console.log("[Puzzle2] mount ok", root); } catch(_) {}

    const allPieces = () => qsa(".p2-piece", root);
    const totalPairs = () => new Set(allPieces().map(p => (p.getAttribute("data-pair")||"").trim())).size;

    function shuffleAll(){
      const leftPieces = shuffleDifferent(
        Array.from(leftBank.children),
        piece => piece.getAttribute("data-pair") || piece.textContent || ""
      );
      leftPieces.forEach(piece => leftBank.appendChild(piece));

      const rightPieces = Array.from(rightBank.children);
      const rightByPair = new Map(rightPieces.map(piece => [piece.getAttribute("data-pair") || "", piece]));
      const alignedRight = leftPieces.map(piece => rightByPair.get(piece.getAttribute("data-pair") || ""));
      const hasUniqueCompletePairs = alignedRight.every(Boolean) && new Set(alignedRight).size === alignedRight.length;

      if(hasUniqueCompletePairs && alignedRight.length > 1){
        derangeInPlace(alignedRight).forEach(piece => rightBank.appendChild(piece));
      }else{
        shuffleDifferent(
          rightPieces,
          piece => piece.getAttribute("data-pair") || piece.textContent || ""
        ).forEach(piece => rightBank.appendChild(piece));
      }
    }

    function setScore(graded){
      const pairs = qsa(".p2-joined", solved);
      const okCount = graded
        ? pairs.filter(w => w.dataset.correct === "1").length
        : 0;

      if(scoreEl){
        scoreEl.textContent = graded
          ? `Punkte: ${okCount}/${totalPairs()}`
          : `Paare: ${pairs.length}/${totalPairs()} (noch nicht überprüft)`;
      }
    }

    function updateCheckState(){
      if(!btnCheck || !requireComplete) return;
      const pairs = qsa(".p2-joined", solved);
      btnCheck.disabled = pairs.length !== totalPairs();
    }

    let isLoading = false;

    function saveState(){
      try{
        const pairs = qsa(".p2-joined", solved).map(w => {
          const left = qs(".p2-piece[data-side='L']", w);
          return left ? (left.getAttribute("data-pair") || "") : "";
        }).filter(Boolean);
        localStorage.setItem(storageKey, JSON.stringify(pairs));
      }catch(_e){}
    }

    function loadState(){
      try{
        const raw = localStorage.getItem(storageKey);
        if(!raw) return;
        const pairs = JSON.parse(raw);
        if(!Array.isArray(pairs)) return;
        isLoading = true;
        pairs.forEach(pairId => {
          const left = qs(`.p2-piece[data-side="L"][data-pair="${pairId}"]`, root);
          const right = qs(`.p2-piece[data-side="R"][data-pair="${pairId}"]`, root);
          if(left && right) join(left, right);
        });
        isLoading = false;
        saveState();
      }catch(_e){
        isLoading = false;
      }
    }

    function lockPiece(p){
      p.classList.add("p2-locked");
      p.classList.remove("p2-selected");
      p.setAttribute("aria-disabled", "true");
      p.setAttribute("aria-pressed", "false");
      p.style.pointerEvents = "none";
    }

    function canJoin(a, b){
      if(!a || !b) return false;
      if(a.classList.contains("p2-locked") || b.classList.contains("p2-locked")) return false;

      const sa = (a.getAttribute("data-side")||"").trim().toUpperCase();
      const sb = (b.getAttribute("data-side")||"").trim().toUpperCase();

      // nur L+R (egal welche Pair-ID)
      return (sa === "L" && sb === "R") || (sa === "R" && sb === "L");
    }

    function isCorrectPair(a, b){
      const pa = (a.getAttribute("data-pair")||"").trim();
      const pb = (b.getAttribute("data-pair")||"").trim();
      return pa && pa === pb;
    }

    function check(){
      qsa(".p2-joined", solved).forEach(w => {
        w.classList.remove("p2-ok","p2-bad");
        w.classList.add(w.dataset.correct === "1" ? "p2-ok" : "p2-bad");
      });
      setScore(true);
    }
    if(btnCheck) btnCheck.addEventListener("click", check);

    function join(a, b){
      const sa = (a.getAttribute("data-side")||"").trim().toUpperCase();
      const left  = (sa === "L") ? a : b;
      const right = (sa === "R") ? a : b;

      const wrap = el("div", {class:"p2-joined"}, [
        left,
        el("div", {class:"p2-seam"}, []),
        right
      ]);

      // Merken f?r sp?tere ?berpr?fung
      wrap.dataset.correct = isCorrectPair(left, right) ? "1" : "0";

      lockPiece(left);
      lockPiece(right);

      solved.appendChild(wrap);
      setScore(false); // noch nicht bewerten
      updateCheckState();
      if(!isLoading) saveState();
    }

    // Touch- und Tastaturbedienung: erst ein Teil, dann das Gegenstück wählen.
    let selectedPiece = null;
    function selectPiece(piece){
      if(selectedPiece && selectedPiece !== piece){
        selectedPiece.classList.remove("p2-selected");
        selectedPiece.setAttribute("aria-pressed", "false");
      }
      selectedPiece = selectedPiece === piece ? null : piece;
      allPieces().forEach(node => {
        const active = node === selectedPiece;
        node.classList.toggle("p2-selected", active);
        node.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function choosePiece(piece){
      if(!piece || piece.classList.contains("p2-locked")) return;
      if(!selectedPiece || selectedPiece === piece){
        selectPiece(piece);
        return;
      }
      if(canJoin(selectedPiece, piece)){
        const first = selectedPiece;
        selectPiece(null);
        join(first, piece);
        return;
      }
      selectPiece(piece);
    }

    allPieces().forEach(piece => {
      piece.setAttribute("role", "button");
      piece.setAttribute("tabindex", "0");
      piece.setAttribute("aria-pressed", "false");
      piece.addEventListener("click", () => choosePiece(piece));
      piece.addEventListener("keydown", (e) => {
        if(e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        choosePiece(piece);
      });
    });

    const banksWrap = qs(".p2-banks", root);
    if(banksWrap && !qs(".p2-touch-hint", root)){
      banksWrap.before(el("div", {class:"p2-touch-hint"}, ["Auf dem iPad: Tippe zuerst einen Begriff und danach das passende Gegenstück an. Zum Scrollen wischst du wie gewohnt nach oben oder unten."]));
    }

    // ---- Drag core ----
    let drag = null;

    function startDrag(piece, clientX, clientY){
      if(!piece || piece.classList.contains("p2-locked")) return;

      const rect = piece.getBoundingClientRect();
      const book = root.closest && root.closest(".wb-book");
      const dragLayer = document.createElement("div");
      const dragScope = document.createElement("div");
      dragLayer.className = "wb-book p2-drag-layer";
      dragLayer.setAttribute("aria-hidden", "true");
      if(book && book.getAttribute("data-theme")){
        dragLayer.setAttribute("data-theme", book.getAttribute("data-theme"));
      }
      dragScope.className = "p2";
      dragLayer.appendChild(dragScope);
      document.body.appendChild(dragLayer);

      const layerRect = dragLayer.getBoundingClientRect();
      const layerScaleX = dragLayer.offsetWidth ? layerRect.width / dragLayer.offsetWidth : 1;
      const layerScaleY = dragLayer.offsetHeight ? layerRect.height / dragLayer.offsetHeight : 1;
      const safeScaleX = Number.isFinite(layerScaleX) && layerScaleX > 0 ? layerScaleX : 1;
      const safeScaleY = Number.isFinite(layerScaleY) && layerScaleY > 0 ? layerScaleY : 1;

      // Schrift und eventuell seitenspezifisch gesetzte Puzzle-Variablen mitnehmen.
      const pieceStyle = global.getComputedStyle ? global.getComputedStyle(piece) : null;
      const rootStyle = global.getComputedStyle ? global.getComputedStyle(root) : null;
      if(pieceStyle) dragLayer.style.fontFamily = pieceStyle.fontFamily;
      if(rootStyle){
        ["--p2-card","--p2-card2","--p2-text","--p2-muted","--p2-line","--p2-line2","--p2-shadow","--p2-radius"].forEach(name => {
          const value = rootStyle.getPropertyValue(name);
          if(value) dragScope.style.setProperty(name, value);
        });
      }

      drag = {
        piece,
        offsetX: clientX - rect.left,
        offsetY: clientY - rect.top,
        placeholder: document.createElement("div"),
        originParent: piece.parentElement,
        originNext: piece.nextSibling,
        dragLayer,
        dragScope,
        layerLeft: layerRect.left,
        layerTop: layerRect.top,
        layerScaleX: safeScaleX,
        layerScaleY: safeScaleY
      };

      drag.placeholder.className = "p2-placeholder";
      drag.placeholder.style.height = rect.height + "px";
      drag.placeholder.style.width  = "100%";

      drag.originParent.insertBefore(drag.placeholder, drag.originNext);

      piece.classList.add("p2-dragging");
      // Das Originalteil liegt während des Ziehens in einer globalen Ebene.
      // So kann kein transformierter/animierter Vorfahr das Koordinatensystem
      // von position:fixed verschieben. clientX/clientY, DOMRect und fixed
      // verwenden dadurch auf allen Seiten dieselben Viewport-Koordinaten.
      piece.style.position = "fixed";
      piece.style.left = ((rect.left - layerRect.left) / safeScaleX) + "px";
      piece.style.top  = ((rect.top - layerRect.top) / safeScaleY) + "px";
      piece.style.width = (rect.width / safeScaleX) + "px";
      piece.style.zIndex = 9999;
      dragScope.appendChild(piece);
    }

    function moveDrag(clientX, clientY){
      if(!drag) return;
      drag.piece.style.left = ((clientX - drag.offsetX - drag.layerLeft) / drag.layerScaleX) + "px";
      drag.piece.style.top  = ((clientY - drag.offsetY - drag.layerTop) / drag.layerScaleY) + "px";
    }

    function restoreDrag(){
      if(!drag) return;
      const { piece, placeholder, originParent, dragLayer } = drag;

      originParent.insertBefore(piece, placeholder);

      piece.classList.remove("p2-dragging");
      piece.style.position = "";
      piece.style.left = "";
      piece.style.top = "";
      piece.style.width = "";
      piece.style.zIndex = "";

      placeholder.remove();
      if(dragLayer && dragLayer.parentNode) dragLayer.parentNode.removeChild(dragLayer);
    }

    function endDrag(clientX, clientY){
      if(!drag) return;

      const piece = drag.piece;

      piece.style.display = "none";
      const target = document.elementFromPoint(clientX, clientY);
      piece.style.display = "";

      const targetPiece = target ? target.closest(".p2-piece") : null;

      restoreDrag();

      if(targetPiece && targetPiece !== piece && canJoin(piece, targetPiece)){
        join(piece, targetPiece);
      }

      drag = null;
    }

    // ---- Pointer events (neuere Browser) ----
    const HAS_POINTER = ("PointerEvent" in window);

    if(HAS_POINTER){
      root.addEventListener("pointerdown", (e) => {
        const piece = e.target.closest(".p2-piece");
        if(!piece) return;
        if(e.pointerType === "touch") return;
        e.preventDefault();
        startDrag(piece, e.clientX, e.clientY);
      }, {passive:false});

      window.addEventListener("pointermove", (e) => {
        if(!drag) return;
        e.preventDefault();
        moveDrag(e.clientX, e.clientY);
      }, {passive:false});

      window.addEventListener("pointerup", (e) => {
        if(!drag) return;
        e.preventDefault();
        endDrag(e.clientX, e.clientY);
      }, {passive:false});

      window.addEventListener("pointercancel", () => {
        if(!drag) return;
        restoreDrag();
        drag = null;
      }, {passive:false});
    } else {
      // ---- Touch fallback (?ltere iPads) ----
      let touchCandidate = null;
      root.addEventListener("touchstart", (e) => {
        const piece = e.target.closest(".p2-piece");
        if(!piece) return;
        const t = e.touches[0];
        if(!t) return;
        touchCandidate = {piece, x:t.clientX, y:t.clientY};
      }, {passive:false});

      window.addEventListener("touchmove", (e) => {
        const t = e.touches[0];
        if(!t) return;
        if(touchCandidate){
          const dx = t.clientX - touchCandidate.x;
          const dy = t.clientY - touchCandidate.y;
          if(Math.abs(dy) >= Math.abs(dx) && Math.abs(dy) > 8){
            touchCandidate = null;
            return;
          }
          if(Math.abs(dx) > 8){
            startDrag(touchCandidate.piece, touchCandidate.x, touchCandidate.y);
            touchCandidate = null;
          }
        }
        if(!drag) return;
        e.preventDefault();
        moveDrag(t.clientX, t.clientY);
      }, {passive:false});

      window.addEventListener("touchend", (e) => {
        const t = e.changedTouches[0];
        if(!t) return;
        if(touchCandidate){
          const piece = touchCandidate.piece;
          touchCandidate = null;
          e.preventDefault();
          choosePiece(piece);
          return;
        }
        if(!drag) return;
        e.preventDefault();
        endDrag(t.clientX, t.clientY);
      }, {passive:false});

      window.addEventListener("touchcancel", () => {
        touchCandidate = null;
        if(!drag) return;
        restoreDrag();
        drag = null;
      }, {passive:false});

      // ---- Mouse fallback ----
      root.addEventListener("mousedown", (e) => {
        const piece = e.target.closest(".p2-piece");
        if(!piece) return;
        e.preventDefault();
        startDrag(piece, e.clientX, e.clientY);

        const mm = (ev) => { if(!drag) return; ev.preventDefault(); moveDrag(ev.clientX, ev.clientY); };
        const mu = (ev) => {
          window.removeEventListener("mousemove", mm);
          window.removeEventListener("mouseup", mu);
          if(!drag) return;
          ev.preventDefault();
          endDrag(ev.clientX, ev.clientY);
        };

        window.addEventListener("mousemove", mm, {passive:false});
        window.addEventListener("mouseup", mu, {passive:false});
      }, {passive:false});
    }

    function reset(){
      selectPiece(null);
      qsa(".p2-joined", solved).forEach(w => {
        qsa(".p2-piece", w).forEach(p => {
          p.classList.remove("p2-locked");
          p.removeAttribute("aria-disabled");
          p.setAttribute("aria-pressed", "false");
          p.style.pointerEvents = "";
          const side = (p.getAttribute("data-side")||"").trim().toUpperCase();
          if(side === "L") leftBank.appendChild(p);
          else rightBank.appendChild(p);
        });
        w.remove();
      });
      shuffleAll();
      setScore(false);
      updateCheckState();
      try{ localStorage.removeItem(storageKey); }catch(_e){}
    }

    root.__p2 = { check, reset };

    if(btnShuffle) btnShuffle.addEventListener("click", shuffleAll);
    if(btnReset)   btnReset.addEventListener("click", reset);

    shuffleAll();
    loadState();
    setScore(false);
    updateCheckState();
  }

function autoMountPuzzle2(){
    const mounts = qsa("[data-p2]").filter(m => !m.hasAttribute("data-p2-mounted"));
    return mounts.map((m, idx) => {
      m.setAttribute("data-p2-mounted", "1");
      initPuzzle2(m, idx);

      let block = m.closest && m.closest(".wb-block");
      if(!block){
        const hasTitleAttr = m.hasAttribute("data-p2-title");
        const title = hasTitleAttr ? m.getAttribute("data-p2-title") : "Finde Paare";
        const hint = m.getAttribute("data-p2-hint") || "";
        const parent = m.parentNode;
        const next = m.nextSibling;
        block = wrapBlock("p2", {title, hint}, m);
        if(parent) parent.insertBefore(block, next);
      }

      ensureTaskIcon(block || m, "p2");
      return block || m;
    });
  }



 
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",mountGradingFeedback,{once:true});
  else mountGradingFeedback();

  global.SBPuzzle2 = { autoMount: autoMountPuzzle2, mountOne: initPuzzle2 };
  global.SBBlocks = { createMCQ, createVerify, createCloze, createOrder, createCategorize, createTrace, createHeftaufgabe, createEssay, createReveal, createRevealImage, autoMount: autoMountBlocks, mountOne: mountBlockOne };
  global.SBBook   = { mount: mountBook, autoMount: autoMountBooks, registerResetStorageKey };
  global.SBTheme  = { mountOne: mountTheme, autoMount: autoMountThemes };
  global.SBLibrary = {
  autoMountAll: (opts={}) => ({
    books: autoMountBooks(opts),
    blocks: autoMountBlocks(opts),
    puzzle2: autoMountPuzzle2(),
    themes: autoMountThemes(opts)
  })
};

})(window);

