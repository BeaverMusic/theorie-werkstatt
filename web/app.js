/* Theorie-Werkstatt: Editor */
(function () {
  "use strict";

  const APP_VERSION = "0.3"; // muss zu app/__init__.py passen
  const { esc } = window.Sheet;
  const K = TW.tasks, M = TW.theory, RND = TW.random;
  const $ = (sel, root = document) => root.querySelector(sel);

  const state = {
    list: [],        // Blätter
    templates: [],   // Vorlagen
    show: "blaetter",
    current: null,
    kind: "blaetter", // was gerade bearbeitet wird: "blaetter" oder "vorlagen"
    settings: {},
    search: "",
    klasse: "",       // Filter der Bibliothek ("" = alle Klassen)
    trash: [],
    saveTimer: null,
    saving: null,
    dirty: false,
    previewReady: false,
    view: { group: "A", solution: false, pick: false },
    open: {},         // aufgeklappte Bausteine (nach id)
    code: "",
  };
  const KIND_LABEL = { blaetter: "Blatt", vorlagen: "Vorlage" };
  const TYPE_COLOR = { noten: "#2f6fb0", intervalle: "#2e8a5f", akkorde: "#a0522d", rhythmus: "#7a4fb5", tonleitern: "#b0862f", kadenzen: "#3f7f8c" };

  // ------------------------------------------------------------------ Ladeanzeige

  const NOTES = `<span class="notes" aria-hidden="true"><i>♪</i><i>♫</i><i>♪</i></span>`;
  function busyHtml(text) {
    return `<span class="busy" role="status">${NOTES}<span>${esc(text)}</span></span>`;
  }
  const running = new Map();
  let runningId = 0, busyTimer = null;
  const LABELS = [
    [/^\/api\/export/, "Erstelle PDF …"], [/^\/api\/image/, "Erstelle Bild …"],
    [/^\/api\/(blaetter|vorlagen)/, "Speichere …"], [/^\/api\/chromium/, "Lade Chromium …"],
  ];
  function busyStart(path) {
    const id = ++runningId;
    running.set(id, (LABELS.find(([re]) => re.test(path)) || [null, "Arbeite …"])[1]);
    clearTimeout(busyTimer);
    busyTimer = setTimeout(renderBusy, 250);
    return id;
  }
  function busyEnd(id) {
    running.delete(id);
    if (!running.size) clearTimeout(busyTimer);
    renderBusy();
  }
  function renderBusy() {
    const el = $("#busy");
    if (!running.size) { el.hidden = true; el.innerHTML = ""; return; }
    const labels = [...new Set(running.values())];
    el.innerHTML = NOTES + `<span>${esc(labels[labels.length - 1])}</span>`;
    el.hidden = false;
  }

  // ------------------------------------------------------------------ API

  async function request(method, path, body) {
    const opts = { method, headers: Start.headers() };
    if (method === "POST") {
      opts.headers["Content-Type"] = "application/json";
      opts.headers["X-App"] = "1";
      opts.body = JSON.stringify(body || {});
    }
    let res;
    const busyId = busyStart(path);
    try {
      res = await fetch(path, opts);
    } catch (e) {
      busyEnd(busyId);
      appGone();
      const err = new Error("Die App läuft nicht mehr. Bitte „Theorie-Werkstatt“ neu starten und dieses Fenster offen lassen. Ungespeicherte Änderungen werden nachgeholt.");
      err.code = "offline";
      throw err;
    }
    appBack();
    let data = null;
    try { data = await res.json(); } catch (_) { /* leer */ }
    busyEnd(busyId);
    if (!res.ok) {
      const err = new Error((data && data.error) || `Fehler ${res.status}`);
      err.code = data && data.code;
      if (res.status === 401 && err.code === "zugang") lockedOut();
      throw err;
    }
    return data;
  }
  const get = (p) => request("GET", p);
  const post = (p, b) => request("POST", p, b);

  // Die App nimmt nur Anfragen ihres eigenen Fensters an (Zugangsschlüssel, siehe start.js).
  let locked = false;
  let ping = () => {};
  function lockedOut() {
    if (locked) return;
    locked = true;
    setTimeout(() => ping(), 3000); // nur ein kurzer Moment (Neustart der App)? Dann löst sich die Sperre wieder
    const dlg = $("#dlg");
    if (dlg.open) dlg.close();
    $("#locked-dirty").hidden = !state.dirty;
    $("#locked").hidden = false;
    setStatus("Nicht mit der App verbunden", true);
  }
  function unlock() {
    if (!locked) return;
    locked = false;
    $("#locked").hidden = true;
    setStatus("Verbindung wiederhergestellt");
    if (state.dirty) saveNow();
  }
  let offline = false;
  function appGone() {
    if (offline) return;
    offline = true;
    document.body.classList.add("app-offline");
    setStatus("Keine Verbindung zur App. Bitte „Theorie-Werkstatt“ neu starten.", true);
  }
  function appBack() {
    if (!offline) return;
    offline = false;
    document.body.classList.remove("app-offline");
    setStatus("Verbindung wiederhergestellt");
    if (state.dirty) saveNow();
  }

  // ------------------------------------------------------------------ Meldungen und Dialoge

  function setStatus(text, isError) {
    const el = $("#status");
    el.textContent = text;
    el.classList.toggle("error", !!isError);
  }

  let toastTimer;
  function toast(text, opts = {}) {
    const el = $("#toast");
    el.innerHTML = `<span>${esc(text)}</span>`;
    el.classList.toggle("error", !!opts.error);
    if (opts.action) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = opts.action.label;
      b.onclick = () => { opts.action.run(); el.hidden = true; };
      el.appendChild(b);
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), opts.error ? 8000 : 5000);
  }

  function dialog(html, bind) {
    const dlg = $("#dlg");
    dlg.className = "dialog";
    dlg.oncancel = null;
    dlg.innerHTML = html;
    return new Promise((resolve) => {
      const close = (val) => { dlg.close(); resolve(val); };
      dlg.onclose = () => resolve(undefined);
      dlg.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => close(undefined)));
      if (bind) bind(dlg, close);
      dlg.showModal();
    });
  }

  function confirmDialog(title, text, okLabel, danger) {
    return dialog(
      `<h2>${esc(title)}</h2><p>${esc(text)}</p>
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
       <button type="button" class="btn btn-primary ${danger ? "btn-danger-fill" : ""}" id="dlg-ok">${esc(okLabel)}</button></div>`,
      (dlg, close) => ($("#dlg-ok", dlg).onclick = () => close(true))
    );
  }

  // Gleichnamige Datei: nicht stillschweigend überschreiben
  function askOverwrite(name, folder) {
    return dialog(
      `<h2>Diese Datei gibt es schon</h2>
       <p>„${esc(name)}“ liegt bereits im ${esc(folder)}. Soll sie ersetzt werden?</p>
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
       <button type="button" class="btn" id="dlg-new">Beide behalten</button>
       <button type="button" class="btn btn-primary" id="dlg-ok">Ersetzen</button></div>`,
      (dlg, close) => {
        $("#dlg-new", dlg).onclick = () => close("new");
        $("#dlg-ok", dlg).onclick = () => close("replace");
      }
    );
  }

  // ------------------------------------------------------------------ Bibliothek

  function fmtDate(iso) {
    const d = new Date(iso || "");
    if (isNaN(d)) return "";
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(new Date()) - day(d)) / 86400000);
    if (diff === 0) return "heute";
    if (diff === 1) return "gestern";
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" });
  }
  const typeShort = (t) => (K.TYPES[t] ? K.TYPES[t].short : t);
  // „7b“ → 7 (Klassenstufe aus dem Namen der Klasse), sonst null
  const gradeOf = (klasse) => { const m = String(klasse || "").trim().match(/^(\d{1,2})(?!\d)/); return m ? K.levelOf(Number(m[1])) : null; };
  const levelLabel = (level) => (K.levelOf(level) ? `Klasse ${K.levelOf(level)}` : "Standard");
  const levelOptions = (cur) => [["", "Standard"], ...K.LEVELS].map(([k, l]) =>
    `<option value="${k}" ${String(K.levelOf(cur) || "") === String(k) ? "selected" : ""}>${esc(l)}</option>`).join("");
  const knownClasses = () => [...new Set([...state.list, ...state.templates].map((x) => (x.klasse || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  function applyPresets() {
    let p = {};
    try { p = JSON.parse(state.settings.level_presets || "{}"); } catch (_) { /* leer */ }
    K.setPresets(p);
  }
  const typesText = (types) => [...new Set(types || [])].map(typeShort).join(", ");

  let lastListKey = "";
  function renderList() {
    const items = (state.show === "vorlagen" ? state.templates : state.list);
    const q = state.search.toLowerCase();
    renderClassFilter();
    const shown = items.filter((s) => !q || [s.title, s.klasse, typesText(s.types)].join(" ").toLowerCase().includes(q))
      .filter((s) => !state.klasse || (s.klasse || "").trim() === state.klasse)
      .sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    $("#show-blaetter").setAttribute("aria-pressed", String(state.show === "blaetter"));
    $("#show-vorlagen").setAttribute("aria-pressed", String(state.show === "vorlagen"));
    const ul = $("#sheet-list");
    const curId = state.current && state.kind === state.show ? state.current.id : "";
    const key = JSON.stringify([state.show, shown.map((x) => [x.id, x.title, x.klasse, x.types, fmtDate(x.updated)]), curId, items.length]);
    if (key === lastListKey && ul.childElementCount) return;
    lastListKey = key;
    if (!shown.length) {
      ul.innerHTML = `<li class="none">${items.length ? "Keine Treffer." : state.show === "vorlagen"
        ? "Noch keine Vorlagen. Ein Blatt lässt sich oben mit „Als Vorlage …“ speichern."
        : "Noch keine Blätter gespeichert."}</li>`;
      return;
    }
    ul.innerHTML = shown.map((s) => {
      const first = (s.types || [])[0];
      return `<li><button type="button" data-id="${esc(s.id)}" aria-current="${s.id === curId}">
        <span class="dot" style="background:${TYPE_COLOR[first] || "#999"}"></span>
        <span class="txt"><span class="t">${esc(s.title || "Ohne Titel")}</span>
        <span class="p">${s.klasse ? `<span class="kl">${esc(s.klasse)}</span>` : ""}<span class="pn">${esc(typesText(s.types) || "leer")}</span>
          <span class="d" title="zuletzt bearbeitet">${esc(fmtDate(s.updated))}</span></span></span></button></li>`;
    }).join("");
    ul.querySelectorAll("button").forEach((b) => (b.onclick = () => openItem(state.show, b.dataset.id)));
  }

  function renderClassFilter() {
    const box = $("#class-filter");
    const classes = knownClasses();
    if (state.klasse && !classes.includes(state.klasse)) state.klasse = "";
    box.hidden = !classes.length;
    const html = `<option value="">Alle Klassen</option>${classes.map((c) => `<option value="${esc(c)}" ${sel(state.klasse, c)}>Klasse ${esc(c)}</option>`).join("")}`;
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  async function refreshList() {
    [state.list, state.templates] = await Promise.all([get("/api/blaetter"), get("/api/vorlagen")]);
    renderList();
  }

  // ------------------------------------------------------------------ Papierkorb

  async function refreshTrash() {
    try { state.trash = await get("/api/trash"); } catch (_) { return; }
    const b = $("#btn-trash");
    b.hidden = !state.trash.length;
    b.textContent = `Papierkorb (${state.trash.length})`;
  }

  async function restoreFromTrash(name) {
    const item = await post("/api/trash/restore", { name });
    await Promise.all([refreshList(), refreshTrash()]);
    return item;
  }

  async function trashFlow() {
    await refreshTrash();
    let restored = null;
    await dialog(
      `<h2>Papierkorb</h2>
       <p>Gelöschte Blätter und Vorlagen bleiben hier liegen, bis du sie endgültig löschst.</p>
       <ul class="trash-list" id="trash-list"></ul>
       <div class="buttons"><span class="hint set-status" id="trash-msg" role="status"></span>
         <button type="button" class="btn btn-ghost btn-danger" id="trash-empty">Papierkorb leeren</button>
         <button type="button" class="btn btn-primary" data-close>Fertig</button></div>`,
      (dlg) => {
        dlg.classList.add("dialog-wide");
        const ul = $("#trash-list", dlg), msg = $("#trash-msg", dlg), empty = $("#trash-empty", dlg);
        const say = (text, error) => { msg.textContent = text; msg.style.color = error ? "var(--danger)" : "var(--ok)"; };
        const twice = (btn, label) => {
          if (btn.dataset.sure === "1") return true;
          btn.dataset.sure = "1";
          btn.textContent = label;
          btn.classList.add("sure");
          return false;
        };
        const draw = () => {
          empty.hidden = !state.trash.length;
          empty.dataset.sure = "";
          empty.textContent = "Papierkorb leeren";
          empty.classList.remove("sure");
          if (!state.trash.length) { ul.innerHTML = `<li class="none">Der Papierkorb ist leer.</li>`; return; }
          ul.innerHTML = state.trash.map((t) => `<li>
            <span class="txt"><span class="t">${esc(t.title || "Ohne Titel")}</span>
              <span class="p">${esc(KIND_LABEL[t.kind])} · gelöscht ${esc(fmtDate(t.deleted))}</span></span>
            <button type="button" class="btn btn-small" data-restore="${esc(t.name)}">Wiederherstellen</button>
            <button type="button" class="btn btn-small btn-ghost btn-danger" data-purge="${esc(t.name)}">Endgültig löschen</button></li>`).join("");
          ul.querySelectorAll("[data-restore]").forEach((b) => (b.onclick = async () => {
            try {
              restored = await restoreFromTrash(b.dataset.restore);
              say(`✓ „${restored.title || "Ohne Titel"}“ ist wieder da.`);
              draw();
            } catch (e) { say(e.message, true); }
          }));
          ul.querySelectorAll("[data-purge]").forEach((b) => (b.onclick = async () => {
            if (!twice(b, "Wirklich löschen?")) return;
            try {
              await post("/api/trash/purge", { name: b.dataset.purge });
              await refreshTrash();
              say("Endgültig gelöscht.");
              draw();
            } catch (e) { say(e.message, true); }
          }));
        };
        empty.onclick = async () => {
          if (!twice(empty, `Wirklich alle ${state.trash.length} endgültig löschen?`)) return;
          try {
            const r = await post("/api/trash/purge", { name: "" });
            await refreshTrash();
            say(`${r.removed} ${r.removed === 1 ? "Eintrag" : "Einträge"} endgültig gelöscht.`);
            draw();
          } catch (e) { say(e.message, true); }
        };
        draw();
      }
    );
    if (restored && !state.current) openItem(restored.kind, restored.id);
  }

  // ------------------------------------------------------------------ Öffnen, anlegen

  function normalizeSheet(s) {
    s.title = String(s.title || "");
    s.seed = s.seed || RND.newSeed();
    s.groups = Math.min(6, Math.max(1, Number(s.groups) || 1));
    s.level = K.levelOf(s.level); // null = Standard
    s.klasse = String(s.klasse || "").trim().slice(0, 40);
    s.numbering = K.numbering(s);
    s.header = Object.assign({ name: true, klasse: true, datum: true }, s.header || {});
    if (s.octaveStyle === undefined) s.octaveStyle = null; // null = wie in den Einstellungen
    if (s.chordNames === undefined) s.chordNames = null;
    s.blocks = (Array.isArray(s.blocks) ? s.blocks : []).filter((b) => b && K.TYPES[b.type]).map((b) => ({
      id: String(b.id || RND.newSeed().slice(0, 5)), type: b.type, title: String(b.title || ""),
      instruction: String(b.instruction || ""), opts: K.TYPES[b.type].normalize(b.opts || {}),
      rerolls: b.rerolls && typeof b.rerolls === "object" ? b.rerolls : {},
      ...(Array.isArray(b.order) ? { order: b.order } : {}),
    }));
    return s;
  }

  async function openItem(kind, id) {
    await flushSave();
    try {
      state.current = normalizeSheet(await get(`/api/${kind}/${encodeURIComponent(id)}`));
      state.kind = kind;
    } catch (e) {
      toast(e.message, { error: true });
      return;
    }
    state.view.group = "A";
    state.open = {};
    try { localStorage.setItem("tw-last", JSON.stringify([kind, id])); } catch (_) { /* egal */ }
    showEditor();
  }

  async function createItem(kind, data) {
    const saved = await post(`/api/${kind}`, data);
    await refreshList();
    if (state.show !== kind) { state.show = kind; renderList(); }
    await openItem(kind, saved.id);
    return saved;
  }

  // Ein Blatt aus einer Vorlage oder aus einem anderen Blatt: alles außer Kennung und Datum
  function sheetFrom(src, overrides) {
    const copy = JSON.parse(JSON.stringify(src));
    delete copy.id; delete copy.created; delete copy.updated;
    return Object.assign(copy, overrides || {});
  }

  async function newSheetFlow() {
    await flushSave();
    const classes = knownClasses();
    const tplOptions = (klasse) => {
      // Aufgabenkanon der gewählten Klasse zuerst
      const own = state.templates.filter((t) => klasse && (t.klasse || "").trim() === klasse);
      const rest = state.templates.filter((t) => !own.includes(t));
      const opt = (t) => `<option value="${esc(t.id)}">${esc(t.title || "Ohne Titel")}${t.klasse ? ` (${esc(t.klasse)})` : ""}</option>`;
      return `<option value="">keine Vorlage</option>${own.length ? `<optgroup label="Aufgabenkanon ${esc(klasse)}">${own.map(opt).join("")}</optgroup>` : ""}
        ${rest.length ? `<optgroup label="${own.length ? "Weitere Vorlagen" : "Vorlagen"}">${rest.map(opt).join("")}</optgroup>` : ""}`;
    };
    const choice = await dialog(
      `<h2>Neues Arbeitsblatt</h2>
       <div class="row"><label for="nb-title">Titel</label>
         <input type="text" id="nb-title" placeholder="z. B. Intervalle bestimmen" autocomplete="off"></div>
       <div class="row"><label for="nb-klasse">Klasse (optional)</label>
         <input type="text" id="nb-klasse" list="nb-classes" placeholder="z. B. 7b" autocomplete="off" maxlength="40" value="${esc(state.klasse)}">
         <datalist id="nb-classes">${classes.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
         <span class="hint" id="nb-klasse-hint">Steht dann im Kopf des Blatts. Beginnt sie mit der Klassenstufe (z. B. 7b), bekommen neue Aufgaben deren Voreinstellungen.</span></div>
       <div class="row"><span class="lbl">Aufgaben</span>
         ${K.TYPE_IDS.map((t) => `<label class="check"><input type="checkbox" value="${t}" class="nb-type"> ${esc(K.TYPES[t].label)}</label>`).join("")}</div>
       ${state.templates.length ? `<div class="row"><label for="nb-tpl">… oder mit einer Vorlage beginnen</label>
         <select id="nb-tpl">${tplOptions(state.klasse)}</select></div>` : ""}
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
       <button type="button" class="btn btn-primary" id="dlg-ok">Anlegen</button></div>`,
      (dlg, close) => {
        const title = $("#nb-title", dlg), klasse = $("#nb-klasse", dlg);
        title.focus();
        const tpl = $("#nb-tpl", dlg);
        const sync = () => dlg.querySelectorAll(".nb-type").forEach((x) => (x.disabled = !!(tpl && tpl.value)));
        if (tpl) {
          tpl.onchange = sync;
          klasse.oninput = () => {
            const own = state.templates.filter((t) => (t.klasse || "").trim() === klasse.value.trim());
            const keep = tpl.value;
            tpl.innerHTML = tplOptions(klasse.value.trim());
            tpl.value = own.length === 1 && !keep ? own[0].id : keep;
            sync();
          };
        }
        $("#dlg-ok", dlg).onclick = () => close({
          title: title.value.trim(), klasse: klasse.value.trim(), tpl: tpl ? tpl.value : "",
          types: [...dlg.querySelectorAll(".nb-type:checked")].map((x) => x.value),
        });
        title.onkeydown = (e) => { if (e.key === "Enter") $("#dlg-ok", dlg).click(); };
      }
    );
    if (!choice) return;
    try {
      if (choice.tpl) {
        const tpl = await get(`/api/vorlagen/${encodeURIComponent(choice.tpl)}`);
        await createItem("blaetter", normalizeSheet(sheetFrom(tpl, { title: choice.title || tpl.title, seed: RND.newSeed(),
          klasse: choice.klasse || tpl.klasse || "" })));
      } else {
        const level = gradeOf(choice.klasse);
        const sheet = normalizeSheet({ title: choice.title || "Arbeitsblatt", klasse: choice.klasse, level, seed: RND.newSeed(),
          blocks: choice.types.map((t) => K.newBlock(t, level)) });
        await createItem("blaetter", sheet);
      }
    } catch (e) { toast(e.message, { error: true }); }
  }

  async function codeFlow() {
    await flushSave();
    const sheet = await dialog(
      `<h2>Blatt aus Code</h2>
       <p>Jedes Blatt trägt unten einen Blattcode. Damit lässt sich genau dieses Blatt wieder erzeugen,
         etwa um ein Blatt von Kolleginnen und Kollegen zu übernehmen oder eine Lösung nachzudrucken.</p>
       <div class="row"><label for="code-in">Blattcode</label>
         <textarea id="code-in" rows="3" spellcheck="false" placeholder="1.…"></textarea>
         <span class="hint" id="code-msg" role="status"></span></div>
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
       <button type="button" class="btn btn-primary" id="dlg-ok">Blatt anlegen</button></div>`,
      (dlg, close) => {
        const input = $("#code-in", dlg), msg = $("#code-msg", dlg);
        input.focus();
        $("#dlg-ok", dlg).onclick = async () => {
          try {
            close(await TW.sheetcode.decode(input.value));
          } catch (e) {
            msg.textContent = e.message;
            msg.style.color = "var(--danger)";
          }
        };
      }
    );
    if (!sheet) return;
    const old = sheet.oldGenerator;
    delete sheet.oldGenerator; delete sheet.generatorVersion;
    try {
      await createItem("blaetter", normalizeSheet(sheet));
      toast(old ? "Blatt angelegt. Der Code stammt aus einer anderen Version der App, einzelne Aufgaben können deshalb abweichen."
        : "Blatt angelegt.", old ? { error: true } : {});
    } catch (e) { toast(e.message, { error: true }); }
  }

  // ------------------------------------------------------------------ Speichern

  function changed(opts = {}) {
    state.dirty = true;
    setStatus("Ungespeicherte Änderungen …");
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveNow, 700);
    updatePreview();
    if (opts.list !== false) renderSummaryInList();
  }

  // Titel und Aufgabentypen in der Liste sofort anpassen (noch vor dem Speichern)
  function renderSummaryInList() {
    const s = state.current;
    const items = state.kind === "vorlagen" ? state.templates : state.list;
    const item = items.find((x) => x.id === s.id);
    if (item) {
      item.title = s.title;
      item.types = s.blocks.map((b) => b.type);
      renderList();
    }
  }

  async function saveNow() {
    clearTimeout(state.saveTimer);
    if (!state.current || !state.dirty) return state.saving;
    state.dirty = false;
    const kind = state.kind;
    const snapshot = JSON.parse(JSON.stringify(state.current));
    const previous = state.saving;
    state.saving = (async () => {
      if (previous) { try { await previous; } catch (_) { /* egal */ } }
      try {
        const saved = await post(`/api/${kind}`, snapshot);
        if (state.current && state.current.id === saved.id) {
          state.current.updated = saved.updated;
          state.current.created = saved.created;
        }
        setStatus("Gespeichert");
        const items = kind === "vorlagen" ? state.templates : state.list;
        const item = items.find((x) => x.id === saved.id);
        if (item) {
          item.updated = saved.updated;
          renderList();
        } else refreshList();
      } catch (e) {
        state.dirty = true;
        setStatus("Speichern fehlgeschlagen: " + e.message, true);
      }
    })();
    return state.saving;
  }

  function saveOnLeave() {
    if (!state.current || !state.dirty || locked) return;
    clearTimeout(state.saveTimer);
    const body = JSON.stringify(state.current);
    try {
      fetch(`/api/${state.kind}`, {
        method: "POST",
        keepalive: new Blob([body]).size < 60000,
        headers: Start.headers({ "Content-Type": "application/json", "X-App": "1" }),
        body,
      }).catch(() => {});
      state.dirty = false;
    } catch (_) { /* egal */ }
  }

  async function flushSave() {
    if (state.dirty) await saveNow();
    else if (state.saving) await state.saving;
  }

  // ------------------------------------------------------------------ Vorschau

  // Schreibweisen so, wie sie auf dem Blatt erscheinen (Blatt oder Einstellungen)
  function effective(s) {
    return {
      ...s,
      octaveStyle: s.octaveStyle != null ? s.octaveStyle : state.settings.octave_style || "",
      chordNames: s.chordNames != null ? s.chordNames : state.settings.chord_names || "",
    };
  }

  const SHEET_SETTINGS = ["font_body", "staff_size", "header_school", "octave_style", "chord_names"];
  function sheetSettings() {
    const out = {};
    for (const k of SHEET_SETTINGS) out[k] = state.settings[k] || "";
    return out;
  }

  let previewQueued = false, codeSeq = 0;
  function updatePreview() {
    if (previewQueued) return;
    previewQueued = true;
    requestAnimationFrame(async () => {
      previewQueued = false;
      if (!state.current) return;
      const sheet = JSON.parse(JSON.stringify(state.current));
      const seq = ++codeSeq;
      let code = "";
      try { code = await TW.sheetcode.encode(effective(sheet)); } catch (_) { /* egal */ }
      if (seq !== codeSeq) return; // inzwischen neuere Änderung
      state.code = code;
      const codeEl = $("#f-code");
      if (codeEl) codeEl.value = code;
      if (!state.previewReady) return;
      if (state.view.group > K.GROUPS[sheet.groups - 1]) state.view.group = "A";
      renderPreviewTools();
      $("#preview").contentWindow.postMessage({ type: "render", sheet, group: state.view.group, solution: state.view.solution,
        settings: sheetSettings(), code }, location.origin);
    });
  }

  function renderPreviewTools() {
    const box = $("#preview-tools");
    const s = state.current;
    if (!s) { box.innerHTML = ""; return; }
    const groups = K.GROUPS.slice(0, s.groups);
    box.innerHTML = `
      ${groups.length > 1 ? `<div class="seg" role="group" aria-label="Gruppe">${groups.map((g) =>
        `<button type="button" data-group="${g}" aria-pressed="${state.view.group === g}">Gruppe ${g}</button>`).join("")}</div>` : ""}
      <div class="seg" role="group" aria-label="Ansicht">
        <button type="button" data-sol="0" aria-pressed="${!state.view.solution}">Arbeitsblatt</button>
        <button type="button" data-sol="1" aria-pressed="${state.view.solution}">Lösung</button></div>
      <button type="button" class="btn btn-small ${state.view.pick ? "btn-primary" : ""}" id="pv-pick"
        title="Danach einzelne Aufgaben in der Vorschau anklicken, um sie durch neue zu ersetzen">${DICE} Einzelne tauschen</button>
      <span class="hint" id="pv-info"></span>`;
    box.querySelectorAll("[data-group]").forEach((b) => (b.onclick = () => { state.view.group = b.dataset.group; updatePreview(); }));
    box.querySelectorAll("[data-sol]").forEach((b) => (b.onclick = () => { state.view.solution = b.dataset.sol === "1"; updatePreview(); }));
    $("#pv-pick", box).onclick = () => {
      state.view.pick = !state.view.pick;
      $("#preview").contentWindow.postMessage({ type: "pick", value: state.view.pick }, location.origin);
      renderPreviewTools();
      if (state.view.pick) toast("Klicke in der Vorschau auf eine Aufgabe, um sie durch eine neue zu ersetzen.");
    };
    $("#pv-info", box).textContent = previewInfo;
  }
  let previewInfo = "";

  window.addEventListener("message", (e) => {
    if (e.source !== $("#preview").contentWindow || e.origin !== location.origin || !e.data) return;
    if (e.data.type === "preview-ready") {
      state.previewReady = true;
      $("#preview").contentWindow.postMessage({ type: "pick", value: state.view.pick }, location.origin);
      updatePreview();
    } else if (e.data.type === "rendered") {
      previewInfo = e.data.pages > 1 ? `${e.data.pages} Seiten` : e.data.pages === 1 ? "1 Seite" : "";
      const info = $("#pv-info");
      if (info) info.textContent = previewInfo;
      const warn = $("#preview-warning");
      warn.hidden = !e.data.errors.length;
      warn.textContent = e.data.errors.length ? e.data.errors[0] : "";
    } else if (e.data.type === "task") {
      rerollTask(e.data.block, e.data.task, e.data.pos);
    } else if (e.data.type === "move-task") {
      moveTask(Number(e.data.block), Number(e.data.from), Number(e.data.to));
    } else if (e.data.type === "move") {
      moveBlock(Number(e.data.from), Number(e.data.to));
    }
  });

  // Aufgabe (Baustein) an eine andere Stelle des Blatts setzen
  function moveBlock(from, to) {
    const s = state.current;
    if (!s || !s.blocks[from] || to < 0 || to >= s.blocks.length || from === to) return;
    const before = s.blocks.slice();
    const [b] = s.blocks.splice(from, 1);
    s.blocks.splice(to, 0, b);
    renderBlocks();
    changed();
    toast(`„${K.blockTitle(b)}“ ist jetzt Aufgabe ${s.numbering.start + to}.`, { action: { label: "Rückgängig", run: () => {
      s.blocks = before;
      renderBlocks();
      changed();
    } } });
  }

  // Teilaufgabe innerhalb ihrer Aufgabe verschieben (Positionen auf dem Blatt)
  function moveTask(bi, from, to) {
    const b = state.current && state.current.blocks[bi];
    if (!b || from === to) return;
    const before = b.order ? b.order.slice() : null;
    const order = K.moveTask(b, from, to);
    if (order) b.order = order; else delete b.order;
    changed();
    toast(`Teilaufgabe ${from + 1} steht jetzt an Stelle ${to + 1}.`, { action: { label: "Rückgängig", run: () => {
      if (before) b.order = before; else delete b.order;
      changed();
    } } });
  }

  function rerollTask(bi, ti, pos) {
    const s = state.current;
    const b = s && s.blocks[bi];
    if (!b) return;
    const before = JSON.stringify(b.rerolls);
    b.rerolls[ti] = (b.rerolls[ti] || 0) + 1;
    changed();
    toast(`Aufgabe ${(Number.isInteger(pos) ? pos : ti) + 1} in „${K.blockTitle(b)}“ wurde ersetzt.`, { action: { label: "Rückgängig", run: () => {
      b.rerolls = JSON.parse(before);
      changed();
    } } });
  }

  // ------------------------------------------------------------------ Editor

  function showEditor() {
    const has = !!state.current;
    document.body.classList.toggle("no-sheet", !has);
    $("#editor").hidden = !has;
    $("#empty").hidden = has;
    const isSheet = has && state.kind === "blaetter";
    $("#btn-pdf").disabled = !isSheet;
    $("#btn-template").disabled = !isSheet;
    $("#btn-template").hidden = has && !isSheet;
    ["#btn-duplicate", "#btn-delete"].forEach((s) => ($(s).disabled = !has));
    if (!has) { setStatus(""); renderList(); renderPreviewTools(); return; }
    buildEditor();
    renderList();
    updatePreview();
    setStatus(state.current.updated ? "Gespeichert" : "");
  }

  const sel = (a, b) => (a === b ? "selected" : "");

  function buildEditor() {
    const s = state.current;
    const ed = $("#editor");
    const isTpl = state.kind === "vorlagen";
    ed.innerHTML = `
      ${isTpl ? `<div class="warning tpl-note">Du bearbeitest eine <b>Vorlage</b>. Blätter, die schon daraus entstanden sind, ändern sich nicht.
        <button type="button" class="btn btn-small btn-primary" id="f-from-tpl">Blatt aus dieser Vorlage anlegen</button></div>` : ""}
      <section class="section">
        <h3>${isTpl ? "Vorlage" : "Blatt"}</h3>
        <div class="row"><label for="f-title">Titel</label>
          <input type="text" id="f-title" value="${esc(s.title)}" autocomplete="off"></div>
        <div class="grid2">
          <div class="row"><label for="f-groups">Gruppen</label>
            <select id="f-groups">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${sel(s.groups, n)}>${n === 1 ? "keine (ein Blatt)" : `${n} (${K.GROUPS.slice(0, n).join(", ")})`}</option>`).join("")}</select></div>
          <div class="row"><label for="f-klasse">Klasse (optional)</label>
            <input type="text" id="f-klasse" list="f-classes" value="${esc(s.klasse)}" placeholder="z. B. 7b" autocomplete="off" maxlength="40">
            <datalist id="f-classes">${knownClasses().map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
        </div>
        <div class="row"><label for="f-level">Voreinstellungen für neue Aufgaben</label>
          <select id="f-level">${levelOptions(s.level)}</select>
          <span class="hint">Eigene Werte je Klassenstufe unter Einstellungen → Klassenstufen.</span></div>
        <div class="row"><span class="lbl">Kopfzeile</span>
          <div class="inline-checks">
            ${[["name", "Name"], ["klasse", "Klasse"], ["datum", "Datum"]].map(([k, l]) =>
              `<label class="check"><input type="checkbox" data-head="${k}" ${s.header[k] !== false ? "checked" : ""}> ${l}</label>`).join("")}
          </div></div>
        <div class="row"><span class="lbl">Nummerierung</span>
          <div class="num-line">
            <label>Aufgaben <select id="f-num-blocks">${K.BLOCK_NUMBERING.map(([k, l]) => `<option value="${k}" ${sel(s.numbering.blocks, k)}>${esc(l)}</option>`).join("")}</select></label>
            <label>beginnt mit <input type="number" id="f-num-start" min="1" max="99" value="${s.numbering.start}" ${s.numbering.blocks === "keine" ? "disabled" : ""}></label>
            <label>Teilaufgaben <select id="f-num-tasks">${K.TASK_NUMBERING.map(([k, l]) => `<option value="${k}" ${sel(s.numbering.tasks, k)}>${esc(l)}</option>`).join("")}</select></label>
          </div>
          <span class="hint">„beginnt mit“ z. B. 4, wenn das Blatt an ein anderes anschließt.</span></div>
        <details class="more"><summary>Schreibweisen und Blattcode</summary>
          <div class="grid2">
            <div class="row"><label for="f-oct">Oktavbezeichnung</label>
              <select id="f-oct"><option value="" ${s.octaveStyle == null ? "selected" : ""}>wie in den Einstellungen</option>
                <option value="striche" ${sel(s.octaveStyle, "")}>Striche (c', c'')</option>
                <option value="hochzahlen" ${sel(s.octaveStyle, "hochzahlen")}>Hochzahlen (c¹, c²)</option></select></div>
            <div class="row"><label for="f-chord">Akkordsymbole</label>
              <select id="f-chord"><option value="" ${s.chordNames == null ? "selected" : ""}>wie in den Einstellungen</option>
                <option value="deutsch" ${sel(s.chordNames, "")}>deutsch (H, B)</option>
                <option value="international" ${sel(s.chordNames, "international")}>international (B, B♭)</option></select></div>
          </div>
          <div class="row"><label for="f-code">Blattcode</label>
            <div class="link-line"><input type="text" id="f-code" readonly value="${esc(state.code)}" spellcheck="false">
              <button type="button" class="btn btn-small" id="f-copy">Kopieren</button></div>
            <span class="hint">Steht auch unten auf jedem Blatt. Mit „Blatt aus Code …“ entsteht daraus genau dieses Blatt.</span></div>
        </details>
        <div class="set-actions">
          <button type="button" class="btn btn-small" id="f-reseed" title="Alle Aufgaben durch neue ersetzen (Einstellungen bleiben)">${DICE} Alle Aufgaben neu</button>
        </div>
      </section>
      <div id="blocks"></div>
      <div class="add-block">
        <span class="lbl">Aufgabe hinzufügen</span>
        <div class="add-row">${K.TYPE_IDS.map((t) =>
          `<button type="button" class="btn btn-small" data-add="${t}"><span class="tdot" style="background:${TYPE_COLOR[t]}"></span>${esc(K.TYPES[t].label)}</button>`).join("")}</div>
      </div>`;
    bindSheetFields();
    renderBlocks();
  }

  function bindSheetFields() {
    const s = state.current;
    const ed = $("#editor");
    $("#f-title", ed).oninput = (e) => { s.title = e.target.value; changed(); };
    $("#f-groups", ed).onchange = (e) => { s.groups = Number(e.target.value); changed(); };
    $("#f-level", ed).onchange = (e) => { s.level = K.levelOf(e.target.value); changed({ list: false }); };
    $("#f-klasse", ed).oninput = (e) => { s.klasse = e.target.value.trim().slice(0, 40); changed(); };
    $("#f-klasse", ed).onchange = () => {
      const g = gradeOf(s.klasse);
      if (g && g !== s.level) {
        s.level = g;
        $("#f-level", ed).value = String(g);
        changed({ list: false });
        toast(`Neue Aufgaben bekommen jetzt die Voreinstellungen für Klasse ${g}.`);
      }
    };
    const setNum = () => {
      s.numbering = K.numbering({ numbering: { blocks: $("#f-num-blocks", ed).value, start: $("#f-num-start", ed).value, tasks: $("#f-num-tasks", ed).value } });
      $("#f-num-start", ed).disabled = s.numbering.blocks === "keine";
      renderBlocks();
      changed({ list: false });
    };
    $("#f-num-blocks", ed).onchange = setNum;
    $("#f-num-tasks", ed).onchange = setNum;
    $("#f-num-start", ed).onchange = () => { setNum(); $("#f-num-start", ed).value = s.numbering.start; };
    ed.querySelectorAll("[data-head]").forEach((c) => (c.onchange = () => { s.header[c.dataset.head] = c.checked; changed(); }));
    $("#f-oct", ed).onchange = (e) => { s.octaveStyle = e.target.value === "" ? null : e.target.value === "striche" ? "" : e.target.value; changed(); };
    $("#f-chord", ed).onchange = (e) => { s.chordNames = e.target.value === "" ? null : e.target.value === "deutsch" ? "" : e.target.value; changed(); };
    $("#f-copy", ed).onclick = async () => {
      try { await navigator.clipboard.writeText(state.code); toast("Blattcode kopiert"); }
      catch (_) { $("#f-code", ed).select(); document.execCommand("copy"); toast("Blattcode kopiert"); }
    };
    $("#f-reseed", ed).onclick = () => {
      const before = { seed: s.seed, rerolls: s.blocks.map((b) => b.rerolls) };
      s.seed = RND.newSeed();
      s.blocks.forEach((b) => (b.rerolls = {}));
      changed();
      toast("Alle Aufgaben wurden ersetzt.", { action: { label: "Rückgängig", run: () => {
        s.seed = before.seed;
        s.blocks.forEach((b, i) => (b.rerolls = before.rerolls[i] || {}));
        changed();
      } } });
    };
    ed.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => {
      const block = K.newBlock(b.dataset.add, s.level);
      s.blocks.push(block);
      state.open = { [block.id]: true };
      renderBlocks();
      changed();
      const card = ed.querySelector(`[data-bid="${block.id}"]`);
      if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }));
    const fromTpl = $("#f-from-tpl", ed);
    if (fromTpl) fromTpl.onclick = async () => {
      await flushSave();
      try {
        await createItem("blaetter", normalizeSheet(sheetFrom(s, { seed: RND.newSeed() })));
        toast("Blatt aus der Vorlage angelegt.");
      } catch (e) { toast(e.message, { error: true }); }
    };
  }

  const DICE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.5"/><circle cx="15.5" cy="15.5" r="1.5"/><circle cx="12" cy="12" r="1.5"/></g></svg>';
  const PICTURE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 18l5.5-5.5 4 4 2.5-2.5 4.5 4.5"/></svg>';
  const DEL_ICON = '<svg width="11" height="11" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const GRIP = '<svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.2"/><circle cx="7" cy="3" r="1.2"/><circle cx="3" cy="7" r="1.2"/><circle cx="7" cy="7" r="1.2"/><circle cx="3" cy="11" r="1.2"/><circle cx="7" cy="11" r="1.2"/></g></svg>';

  function blockSummary(b) {
    const o = b.opts;
    const parts = [`${o.count} Aufgaben`];
    if (o.clefs && b.type !== "rhythmus") parts.push(o.clefs.map((c) => ({ violin: "Violin", bass: "Bass", alt: "Bratsche" }[c])).join("/"));
    if (b.type === "rhythmus") parts.push(o.meters.join(", "));
    if (b.type === "intervalle") parts.push(o.detail === "fein" ? "fein" : "grob");
    return parts.join(" · ");
  }

  function renderBlocks(focus) {
    const s = state.current;
    const box = $("#blocks");
    if (!s.blocks.length) {
      box.innerHTML = `<p class="hint blocks-empty">Noch keine Aufgaben. Füge unten eine hinzu.</p>`;
      return;
    }
    box.innerHTML = s.blocks.map((b, i) => {
      const open = !!state.open[b.id];
      return `<section class="section block-card ${open ? "open" : ""}" data-i="${i}" data-bid="${esc(b.id)}" style="--tc:${TYPE_COLOR[b.type]}">
        <div class="block-top">
          <button type="button" class="drag-handle" aria-label="Verschieben (auch mit Pfeiltasten)" title="Ziehen zum Verschieben">${GRIP}</button>
          <button type="button" class="block-toggle" aria-expanded="${open}">
            <span class="bnum">${s.numbering.start + i}</span>
            <span class="btxt"><span class="bt">${esc(K.blockTitle(b))}</span><span class="bs">${esc(K.TYPES[b.type].label)} · ${esc(blockSummary(b))}</span></span>
          </button>
          <button type="button" class="icon-btn" data-act="reroll" title="Alle Aufgaben dieses Blocks durch neue ersetzen" aria-label="Neue Aufgaben">${DICE}</button>
          <button type="button" class="icon-btn" data-act="image" title="Als Bild speichern (PNG/JPG, z. B. für Word)" aria-label="Als Bild speichern">${PICTURE}</button>
          <button type="button" class="icon-btn" data-act="delete" title="Aufgabe entfernen">${DEL_ICON}</button>
        </div>
        ${open ? `<div class="block-body">${blockForm(b)}</div>` : ""}
      </section>`;
    }).join("");
    box.querySelectorAll(".block-card").forEach((card) => bindBlock(card));
    if (focus) {
      const f = box.querySelector(focus);
      if (f) f.focus();
    }
  }

  function bindBlock(card) {
    const s = state.current;
    const i = Number(card.dataset.i);
    const b = s.blocks[i];
    $(".block-toggle", card).onclick = () => {
      state.open[b.id] = !state.open[b.id];
      renderBlocks(`[data-bid="${b.id}"] .block-toggle`);
      if (state.open[b.id]) $("#preview").contentWindow.postMessage({ type: "scroll-block", block: i }, location.origin);
    };
    card.querySelector('[data-act="delete"]').onclick = () => {
      const removed = s.blocks.splice(i, 1)[0];
      renderBlocks();
      changed();
      toast(`„${K.blockTitle(removed)}“ entfernt.`, { action: { label: "Rückgängig", run: () => {
        s.blocks.splice(Math.min(i, s.blocks.length), 0, removed);
        renderBlocks();
        changed();
      } } });
    };
    card.querySelector('[data-act="reroll"]').onclick = () => {
      const before = { id: b.id, rerolls: b.rerolls };
      const open = state.open[b.id];
      b.id = RND.newSeed().slice(0, 5); // neue Kennung = neue Aufgaben
      b.rerolls = {};
      state.open[b.id] = open;
      renderBlocks();
      changed();
      toast(`Neue Aufgaben für „${K.blockTitle(b)}“.`, { action: { label: "Rückgängig", run: () => {
        b.id = before.id; b.rerolls = before.rerolls; state.open[b.id] = open;
        renderBlocks();
        changed();
      } } });
    };
    card.querySelector('[data-act="image"]').onclick = () => imageFlow(i);
    const handle = $(".drag-handle", card);
    handle.onpointerdown = (e) => startDrag(e, card, $("#blocks"));
    handle.onkeydown = (e) => {
      const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!d || i + d < 0 || i + d >= s.blocks.length) return;
      e.preventDefault();
      const [x] = s.blocks.splice(i, 1);
      s.blocks.splice(i + d, 0, x);
      renderBlocks(`[data-i="${i + d}"] .drag-handle`);
      changed();
    };
    const body = $(".block-body", card);
    if (body) bindBlockForm(body, b, i);
  }

  // ------------------------------------------------------------------ Formular eines Bausteins

  // Auswahl für den Tonbereich: Stammtöne rund um das Liniensystem
  function rangeOptions(clef, current, style) {
    const c = M.CLEFS[clef];
    const lo = Math.max(7, c.bottom - 12), hi = Math.min(56, c.top + 12);
    let html = "";
    for (let d = lo; d <= hi; d++) {
      const ledger = M.ledgerLines(M.fromDiatonic(d, 0), clef);
      html += `<option value="${d}" ${d === current ? "selected" : ""}>${esc(M.name(M.fromDiatonic(d, 0), { octave: true, style }))}${ledger ? ` (${ledger} Hilfslinie${ledger > 1 ? "n" : ""})` : ""}</option>`;
    }
    return html;
  }

  function fieldHtml(f, o, bid) {
    const id = `o-${bid}-${f.key}`;
    const v = o[f.key];
    if (f.kind === "select") {
      return `<div class="row"><label for="${id}">${esc(f.label)}</label>
        <select id="${id}" data-key="${f.key}">${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
    }
    if (f.kind === "number") {
      return `<div class="row row-num"><label for="${id}">${esc(f.label)}</label>
        <input type="number" id="${id}" data-key="${f.key}" min="${f.min}" max="${f.max}" value="${esc(v)}"></div>`;
    }
    if (f.kind === "bool") {
      return `<label class="check"><input type="checkbox" data-key="${f.key}" ${v ? "checked" : ""}> ${esc(f.label)}</label>`;
    }
    if (f.kind === "checks") {
      return `<div class="row"><span class="lbl">${esc(f.label)}</span>
        <div class="check-grid" style="--cols:${f.columns || (f.options.length > 4 ? 2 : 1)}">${f.options.map(([k, l]) =>
          `<label class="check"><input type="checkbox" data-checks="${f.key}" value="${esc(k)}" ${(v || []).map(String).includes(String(k)) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div></div>`;
    }
    if (f.kind === "ranges") {
      const style = state.current ? effective(state.current).octaveStyle : state.settings.octave_style || "";
      return `<div class="row"><span class="lbl">${esc(f.label)}</span>
        ${o.clefs.map((clef) => `<div class="range-line"><span>${esc(M.CLEFS[clef].label)}</span>
          <select data-range="${clef}" data-end="0" aria-label="${esc(M.CLEFS[clef].label)}: tiefster Ton">${rangeOptions(clef, o.ranges[clef][0], style)}</select>
          <span>bis</span>
          <select data-range="${clef}" data-end="1" aria-label="${esc(M.CLEFS[clef].label)}: höchster Ton">${rangeOptions(clef, o.ranges[clef][1], style)}</select></div>`).join("")}</div>`;
    }
    return "";
  }

  function blockForm(b) {
    const t = K.TYPES[b.type];
    const o = b.opts;
    const fields = t.schema(o);
    return `
      ${fields.map((f) => fieldHtml(f, o, b.id)).join("")}
      <details class="more" ${state.open[b.id + ":more"] ? "open" : ""} data-more><summary>Überschrift, Arbeitsanweisung, Voreinstellungen</summary>
        <div class="row"><label for="bt-${b.id}">Überschrift</label>
          <input type="text" id="bt-${b.id}" data-text="title" value="${esc(b.title)}" placeholder="${esc(t.title(o))}"></div>
        <div class="row"><label for="bi-${b.id}">Arbeitsanweisung</label>
          <textarea id="bi-${b.id}" data-text="instruction" rows="2" placeholder="${esc(t.instruction(o))}">${esc(b.instruction)}</textarea>
          <span class="hint">Leer lassen für den passenden Standardtext.</span></div>
        <div class="row"><span class="lbl">Voreinstellungen laden</span>
          <div class="level-btns"><button type="button" class="btn btn-small btn-ghost" data-level="">Standard</button>
          ${K.LEVELS.map(([k]) => `<button type="button" class="btn btn-small btn-ghost" data-level="${k}" title="Klasse ${k}">${k}</button>`).join("")}</div>
          <span class="hint">Klassenstufe 5 bis 13. Ändern lassen sie sich unter Einstellungen → Klassenstufen.</span></div>
      </details>`;
  }

  function bindBlockForm(body, b, i) {
    const t = K.TYPES[b.type];
    const rerender = (focusSel) => {
      const card = body.closest(".block-card");
      const keepScroll = $("#editor").scrollTop;
      body.innerHTML = blockForm(b);
      bindBlockForm(body, b, i);
      $(".bt", card).textContent = K.blockTitle(b);
      $(".bs", card).textContent = `${K.TYPES[b.type].label} · ${blockSummary(b)}`;
      $("#editor").scrollTop = keepScroll;
      if (focusSel) { const f = body.querySelector(focusSel); if (f) f.focus(); }
    };
    bindOptFields(body, b.type, () => b.opts, (o) => (b.opts = o), (focusSel) => { rerender(focusSel); changed(); });
    body.querySelectorAll("[data-text]").forEach((x) => (x.oninput = () => {
      b[x.dataset.text] = x.value;
      const card = body.closest(".block-card");
      $(".bt", card).textContent = K.blockTitle(b);
      changed();
    }));
    const more = $("[data-more]", body);
    if (more) more.ontoggle = () => (state.open[b.id + ":more"] = more.open);
    body.querySelectorAll("[data-level]").forEach((x) => (x.onclick = () => {
      const before = b.opts;
      b.opts = K.presetOpts(b.type, x.dataset.level);
      rerender();
      changed();
      toast(`Voreinstellungen „${levelLabel(x.dataset.level)}“ geladen.`, { action: { label: "Rückgängig", run: () => {
        b.opts = before;
        rerender();
        changed();
      } } });
    }));
  }

  // Felder eines Aufgabentyps an Werte binden. getO/setO lesen und schreiben die Einstellungen,
  // after(focusSel) zeichnet neu.
  function bindOptFields(body, type, getO, setO, after) {
    const t = K.TYPES[type];
    const apply = (mutate, focusSel) => {
      const next = JSON.parse(JSON.stringify(getO()));
      mutate(next);
      setO(t.normalize(next));
      after(focusSel);
    };
    body.querySelectorAll("select[data-key]").forEach((x) => (x.onchange = () => apply((o) => {
      const num = typeof getO()[x.dataset.key] === "number";
      o[x.dataset.key] = num ? Number(x.value) : x.value;
    }, `[data-key="${x.dataset.key}"]`)));
    body.querySelectorAll("input[type=number][data-key]").forEach((x) => (x.onchange = () =>
      apply((o) => (o[x.dataset.key] = Number(x.value)), `[data-key="${x.dataset.key}"]`)));
    body.querySelectorAll("input[type=checkbox][data-key]").forEach((x) => (x.onchange = () =>
      apply((o) => (o[x.dataset.key] = x.checked), `[data-key="${x.dataset.key}"]`)));
    body.querySelectorAll("input[data-checks]").forEach((x) => (x.onchange = () => {
      const key = x.dataset.checks;
      const field = t.schema(getO()).find((f) => f.key === key);
      const vals = [...body.querySelectorAll(`input[data-checks="${key}"]:checked`)].map((c) => c.value);
      const typed = vals.map((v) => (typeof field.options[0][0] === "number" ? Number(v) : v));
      if (!typed.length && !field.allowEmpty && !(type === "akkorde" && (key === "triads" || key === "sevenths7"))) {
        x.checked = true;
        toast("Mindestens eine Möglichkeit muss ausgewählt bleiben.");
        return;
      }
      if (type === "akkorde" && !typed.length) {
        const other = key === "triads" ? "sevenths7" : "triads";
        if (!getO()[other].length) { x.checked = true; toast("Mindestens ein Akkordtyp muss ausgewählt bleiben."); return; }
      }
      apply((o) => (o[key] = typed), `input[data-checks="${key}"][value="${x.value}"]`);
    }));
    body.querySelectorAll("select[data-range]").forEach((x) => (x.onchange = () => apply((o) => {
      const clef = x.dataset.range, end = Number(x.dataset.end);
      const r = o.ranges[clef].slice();
      r[end] = Number(x.value);
      if (r[1] < r[0] + 2) { if (end === 0) r[1] = r[0] + 2; else r[0] = r[1] - 2; }
      o.ranges[clef] = r;
    }, `select[data-range="${x.dataset.range}"][data-end="${x.dataset.end}"]`)));
  }

  // Sortieren per Ziehen: Die Karte folgt dem Zeiger, die anderen rutschen weich zur Seite.
  function startDrag(e, row, box) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const pointerId = e.pointerId;
    const editor = $("#editor");
    const boxTop = () => box.getBoundingClientRect().top;
    const grab = e.clientY - boxTop() - row.offsetTop;
    row.classList.add("dragging");
    box.classList.add("sorting");
    let lastY = e.clientY;
    const others = () => [...box.querySelectorAll(".block-card")].filter((r) => r !== row);
    const place = () => {
      const y = lastY - boxTop();
      let before = null;
      for (const o of others()) {
        if (y < o.offsetTop + o.offsetHeight / 2) { before = o; break; }
      }
      const changedPos = before ? before !== row.nextElementSibling : row !== box.lastElementChild;
      if (changedPos) {
        const list = others();
        const tops = new Map(list.map((o) => [o, o.offsetTop]));
        box.insertBefore(row, before);
        for (const o of list) {
          const d = tops.get(o) - o.offsetTop;
          if (!d) continue;
          o.style.transition = "none";
          o.style.transform = `translateY(${d}px)`;
          o.getBoundingClientRect();
          o.style.transition = "transform .15s ease";
          o.style.transform = "";
        }
      }
      row.style.transform = `translateY(${y - grab - row.offsetTop}px)`;
    };
    const autoScroll = () => {
      const r = editor.getBoundingClientRect();
      const step = lastY < r.top + 50 ? -10 : lastY > r.bottom - 50 ? 10 : 0;
      if (step) { editor.scrollTop += step; place(); }
    };
    const move = (ev) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      lastY = ev.clientY;
      place();
    };
    const scrollTimer = setInterval(autoScroll, 30);
    const up = (ev) => {
      if (ev && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      clearInterval(scrollTimer);
      const order = [...box.querySelectorAll(".block-card")].map((r) => Number(r.dataset.i));
      const s = state.current;
      const before = s.blocks.slice();
      s.blocks = order.map((i) => before[i]);
      box.classList.remove("sorting");
      renderBlocks();
      if (order.some((v, k) => v !== k)) changed();
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  // ------------------------------------------------------------------ PDF

  let exporting = false;
  async function pdfFlow() {
    const s = state.current;
    if (!s || state.kind !== "blaetter") return;
    const groups = K.GROUPS.slice(0, s.groups);
    const choice = await dialog(
      `<h2>PDF erstellen</h2>
       <div class="row"><span class="lbl">Inhalt</span>
         <label class="check"><input type="checkbox" id="pdf-ws" checked> Arbeitsblatt</label>
         <label class="check"><input type="checkbox" id="pdf-sol" checked> Lösung</label></div>
       ${groups.length > 1 ? `<div class="row"><span class="lbl">Gruppen</span><div class="inline-checks">
         ${groups.map((g) => `<label class="check"><input type="checkbox" class="pdf-g" value="${g}" checked> Gruppe ${g}</label>`).join("")}</div></div>` : ""}
       <div class="row"><label for="pdf-split">Dateien</label>
         <select id="pdf-split">
           <option value="one">alles in einer PDF-Datei</option>
           <option value="sol">Arbeitsblatt und Lösung getrennt</option>
           ${groups.length > 1 ? `<option value="each">jede Gruppe und jede Lösung einzeln</option>` : ""}
         </select></div>
       <p class="hint">Die Dateien landen im PDF-Ordner (Einstellungen → Allgemein).</p>
       <div class="buttons"><button type="button" class="btn btn-ghost" id="pdf-print">Drucken …</button>
         <button type="button" class="btn" data-close>Abbrechen</button>
         <button type="button" class="btn btn-primary" id="dlg-ok">PDF erstellen</button></div>`,
      (dlg, close) => {
        const read = (how) => {
          const ws = $("#pdf-ws", dlg).checked, sol = $("#pdf-sol", dlg).checked;
          const gs = groups.length > 1 ? [...dlg.querySelectorAll(".pdf-g:checked")].map((x) => x.value) : ["A"];
          if ((!ws && !sol) || !gs.length) { toast("Bitte mindestens ein Arbeitsblatt oder eine Lösung auswählen.", { error: true }); return; }
          close({ how, ws, sol, gs, split: $("#pdf-split", dlg).value });
        };
        $("#dlg-ok", dlg).onclick = () => read("pdf");
        $("#pdf-print", dlg).onclick = () => read("print");
      }
    );
    if (!choice) return;
    const title = s.title || "Arbeitsblatt";
    const multi = s.groups > 1;
    const ws = choice.ws ? choice.gs.map((g) => g) : [];
    const sol = choice.sol ? choice.gs.map((g) => g + "-L") : [];
    if (choice.how === "print") return printDialog(ws.concat(sol));
    let files;
    if (choice.split === "each") {
      files = ws.map((g) => [[g], `${title} – Gruppe ${g}`]).concat(sol.map((p) => [[p], `${title} – Gruppe ${p[0]} – Lösung`]));
    } else if (choice.split === "sol" && ws.length && sol.length) {
      files = [[ws, title + (multi && ws.length === 1 ? ` – Gruppe ${ws[0]}` : "")], [sol, `${title} – Lösung`]];
    } else {
      files = [[ws.concat(sol), title + (!ws.length ? " – Lösung" : sol.length ? " mit Lösung" : "")]];
    }
    if (exporting) return;
    exporting = true;
    $("#btn-pdf").disabled = true;
    try {
      await flushSave();
      const done = [];
      for (const [parts, name] of files) {
        const res = await exportPdf(parts, name, "ask");
        if (res) done.push(res.name);
      }
      if (done.length) toast(done.length === 1 ? `PDF gespeichert: ${done[0]}` : `${done.length} PDF-Dateien gespeichert`,
        { action: { label: "Ordner öffnen", run: () => post("/api/open", { what: "export" }) } });
    } catch (e) {
      setStatus("PDF-Export fehlgeschlagen", true);
      toast(e.message, { error: true, action: { label: "Druckdialog öffnen", run: () => printDialog(ws.concat(sol)) } });
    } finally {
      exporting = false;
      $("#btn-pdf").disabled = !state.current || state.kind !== "blaetter";
    }
  }

  async function exportPdf(parts, name, overwrite) {
    setStatus("PDF wird erstellt …");
    const res = await post("/api/export", { id: state.current.id, parts, name, overwrite });
    setStatus("Gespeichert");
    if (!res.exists) return res;
    const choice = await askOverwrite(res.name, "PDF-Ordner");
    return choice ? exportPdf(parts, name, choice) : null;
  }

  // Druckdialog des Browsers (funktioniert mit jedem Browser, auch ohne Chromium)
  async function printDialog(parts) {
    await flushSave();
    const old = document.getElementById("print-frame");
    if (old) old.remove();
    const frame = document.createElement("iframe");
    frame.id = "print-frame";
    frame.title = "Druckansicht";
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1000px;height:1400px;border:0;";
    frame.src = `print.html?id=${encodeURIComponent(state.current.id)}&parts=${encodeURIComponent(parts.join(","))}`;
    document.body.appendChild(frame);
    setStatus("Druckansicht wird vorbereitet …");
    const started = Date.now();
    const wait = setInterval(() => {
      const w = frame.contentWindow;
      if (w && w.__printReady) {
        clearInterval(wait);
        setStatus("Gespeichert");
        if (w.__printError) return toast(w.__printError, { error: true });
        w.focus();
        w.print();
      } else if (Date.now() - started > 30000) {
        clearInterval(wait);
        setStatus("");
        toast("Die Druckansicht konnte nicht geladen werden.", { error: true });
      }
    }, 150);
  }

  // ------------------------------------------------------------------ Einzelne Aufgabe als Bild

  async function imageFlow(bi) {
    const s = state.current;
    const b = s.blocks[bi];
    if (state.kind !== "blaetter") {
      toast("Bilder lassen sich aus Blättern speichern. Lege dazu ein Blatt aus dieser Vorlage an.", { error: true });
      return;
    }
    let fmt = "png";
    try { fmt = localStorage.getItem("tw-imgfmt") || "png"; } catch (_) { /* egal */ }
    const groups = K.GROUPS.slice(0, s.groups);
    const choice = await dialog(
      `<h2>Aufgabe als Bild speichern</h2>
       <p>„${esc(K.blockTitle(b))}“ als Bild in hoher Auflösung (300 dpi), etwa zum Einfügen in eine Klassenarbeit in Word
         (Einfügen → Bilder).</p>
       <div class="row"><span class="lbl">Format</span>
         <label class="check"><input type="radio" name="img-fmt" value="png" ${fmt !== "jpg" ? "checked" : ""}> PNG (gestochen scharf, empfohlen)</label>
         <label class="check"><input type="radio" name="img-fmt" value="jpg" ${fmt === "jpg" ? "checked" : ""}> JPG (kleinere Datei)</label></div>
       ${groups.length > 1 ? `<div class="row"><label for="img-group">Gruppe</label>
         <select id="img-group">${groups.map((g) => `<option value="${g}" ${sel(state.view.group, g)}>Gruppe ${g}</option>`).join("")}</select></div>` : ""}
       <label class="check"><input type="checkbox" id="img-head" checked> mit Überschrift und Arbeitsanweisung</label>
       <label class="check"><input type="checkbox" id="img-sol"> zusätzlich die Lösung als eigenes Bild</label>
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
         <button type="button" class="btn btn-primary" id="dlg-ok">Bild speichern</button></div>`,
      (dlg, close) => ($("#dlg-ok", dlg).onclick = () => close({
        fmt: dlg.querySelector('input[name="img-fmt"]:checked').value,
        group: groups.length > 1 ? $("#img-group", dlg).value : "A",
        head: $("#img-head", dlg).checked,
        sol: $("#img-sol", dlg).checked,
      }))
    );
    if (!choice) return;
    try { localStorage.setItem("tw-imgfmt", choice.fmt); } catch (_) { /* egal */ }
    const base = `${s.title || "Arbeitsblatt"} – ${bi + 1} ${K.blockTitle(b)}${s.groups > 1 ? ` – Gruppe ${choice.group}` : ""}`;
    try {
      await flushSave();
      const done = [];
      for (const solution of choice.sol ? [false, true] : [false]) {
        const res = await saveImage({ id: s.id, block: bi, group: choice.group, solution, format: choice.fmt,
          heading: choice.head, name: base + (solution ? " – Lösung" : "") }, "ask");
        if (res) done.push(res.name);
      }
      if (done.length) toast(done.length === 1 ? `Bild gespeichert: ${done[0]}` : `${done.length} Bilder gespeichert`,
        { action: { label: "Ordner öffnen", run: () => post("/api/open", { what: "images" }) } });
    } catch (e) {
      toast(e.message, { error: true });
    }
  }

  async function saveImage(body, overwrite) {
    const res = await post("/api/image", { ...body, overwrite });
    if (!res.exists) return res;
    const choice = await askOverwrite(res.name, "Bilder-Ordner");
    return choice ? saveImage(body, choice) : null;
  }

  // ------------------------------------------------------------------ Vorlagen

  async function templateFlow() {
    const s = state.current;
    if (!s || state.kind !== "blaetter") return;
    const answer = await dialog(
      `<h2>Als Vorlage speichern</h2>
       <p>Eine Vorlage merkt sich die Zusammenstellung (Aufgaben und ihre Einstellungen). Neue Blätter daraus bekommen
         jedes Mal frische Aufgaben. Mit einer Klasse wird sie zu deren <b>Aufgabenkanon</b>: Beim Anlegen eines Blatts
         für diese Klasse steht sie dann oben.</p>
       <div class="row"><label for="tpl-name">Name der Vorlage</label>
         <input type="text" id="tpl-name" value="${esc(s.title)}" autocomplete="off"></div>
       <div class="row"><label for="tpl-klasse">Für Klasse (optional)</label>
         <input type="text" id="tpl-klasse" list="tpl-classes" value="${esc(s.klasse)}" placeholder="z. B. 7b" autocomplete="off" maxlength="40">
         <datalist id="tpl-classes">${knownClasses().map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
       <div class="buttons"><button type="button" class="btn" data-close>Abbrechen</button>
         <button type="button" class="btn btn-primary" id="dlg-ok">Speichern</button></div>`,
      (dlg, close) => {
        const input = $("#tpl-name", dlg);
        input.select();
        $("#dlg-ok", dlg).onclick = () => close({ name: input.value.trim() || "Vorlage", klasse: $("#tpl-klasse", dlg).value.trim() });
        input.onkeydown = (e) => { if (e.key === "Enter") $("#dlg-ok", dlg).click(); };
      }
    );
    if (!answer) return;
    const { name } = answer;
    await flushSave();
    const tpl = sheetFrom(s, { title: name, klasse: answer.klasse.slice(0, 40) });
    tpl.blocks.forEach((b) => { b.rerolls = {}; delete b.order; }); // Vorlage: frische Aufgaben in der ursprünglichen Reihenfolge
    try {
      await post("/api/vorlagen", tpl);
      await refreshList();
      toast(`Vorlage „${name}“ gespeichert.`, { action: { label: "Vorlagen zeigen", run: () => { state.show = "vorlagen"; renderList(); } } });
    } catch (e) { toast(e.message, { error: true }); }
  }

  // ------------------------------------------------------------------ Einstellungen

  const SETTINGS_TABS = [["allgemein", "Allgemein"], ["musik", "Musik"], ["stufen", "Klassenstufen"], ["blatt", "Blätter"], ["hilfe", "Hilfe & Updates"]];
  let lastSettingsTab = "allgemein";
  let lastPresetLevel = null;

  async function settingsFlow(tab) {
    let s;
    try { s = await get("/api/settings"); } catch (e) { return toast(e.message, { error: true }); }
    const startTab = typeof tab === "string" ? tab : lastSettingsTab;
    const resultRow = (id) => `<span class="hint test-out" id="${id}"></span>`;
    const pathRow = (id, what, label, value, effectiveDir, hint) => `
      <div class="row"><label for="${id}">${label}</label>
        <div class="link-line"><input type="text" id="${id}" value="${esc(value)}" placeholder="${esc(effectiveDir)}" spellcheck="false">
          <button type="button" class="btn btn-small" data-pick="${what}" data-target="${id}">Auswählen …</button>
          <button type="button" class="btn btn-small btn-ghost" data-open-folder="${what}" title="Ordner im Dateimanager öffnen">Öffnen</button></div>
        ${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
    const fontOpts = Object.keys(Sheet.FONTS).map((f) =>
      `<option value="${esc(f)}" ${sel(s.font_body || Sheet.DEFAULT_FONT, f)}>${esc(f)}${f === Sheet.DEFAULT_FONT ? " (Standard)" : ""}</option>`).join("");
    const sample = M.P(0, 0, 4);
    const panels = {
      allgemein: `
        <div class="row"><label for="set-theme">Erscheinungsbild der App</label>
          <select id="set-theme">
            <option value="" ${sel(s.theme || "", "")}>Wie das System (hell oder dunkel)</option>
            <option value="light" ${sel(s.theme, "light")}>Hell</option>
            <option value="dark" ${sel(s.theme, "dark")}>Dunkel</option></select>
          <span class="hint">Die Blätter selbst bleiben immer weiß.</span></div>
        ${pathRow("set-data", "data", "Ordner für Blätter und Vorlagen", s.data_dir, s.data_dir_effective, "Leer lassen für den Standardordner.")}
        ${pathRow("set-export", "export", "Ordner für PDFs", s.export_dir, s.export_dir_effective, "")}
        ${pathRow("set-images", "images", "Ordner für Bilder einzelner Aufgaben", s.image_dir, s.image_dir_effective, "")}
        <div class="row" style="margin-top:14px"><label for="set-browser">Eigener Browser-Pfad (optional)</label>
          <input type="text" id="set-browser" value="${esc(s.browser_path)}" placeholder="leer = automatisch" spellcheck="false">
          <span class="hint" id="pdf-engine">PDF und Bilder erstellt: ${s.pdf_engine_effective ? esc(s.pdf_engine_effective) : "noch kein Chromium vorhanden. Bis dahin „PDF … → Drucken …“ nutzen."}</span>
          ${!s.pdf_engine_effective
            ? `<div class="set-actions"><button type="button" class="btn btn-small" id="get-chromium">Chromium laden (ca. 100 MB)</button></div>`
            : s.chromium_version
              ? `<div class="set-actions"><button type="button" class="btn btn-small btn-ghost" id="get-chromium" data-update="1">Chromium jetzt aktualisieren</button>
                 <span class="hint" id="chromium-info">${s.chromium_shared
                   ? `Mitbenutzt von Stück der Woche: Version ${esc(s.chromium_version)}. „Aktualisieren“ lädt einen eigenen.`
                   : `Geladen: Version ${esc(s.chromium_version)}. Die App erneuert ihn alle zwei Monate von selbst.`}</span></div>`
              : ""}</div>`,
      musik: `
        <p class="hint">Gilt für alle Blätter, bei denen unter „Schreibweisen“ nichts anderes eingestellt ist.</p>
        <div class="row"><label for="set-oct">Oktavbezeichnung</label>
          <select id="set-oct">
            <option value="" ${sel(s.octave_style || "", "")}>Striche: ${esc(["C,", "C", "c", "c'", "c''"].join(" · "))} (Standard)</option>
            <option value="hochzahlen" ${sel(s.octave_style, "hochzahlen")}>Hochzahlen: ${esc([1, 2, 3, 4, 5].map((o) => M.name(M.P(0, 0, o), { octave: true, style: "hochzahlen" })).join(" · "))}</option></select>
          <span class="hint">Beim Lesen versteht die App beide Schreibweisen. Beispiel: ${esc(M.name(sample, { octave: true }))} = ${esc(M.name(sample, { octave: true, style: "hochzahlen" }))}.</span></div>
        <div class="row"><label for="set-chord">Akkordsymbole</label>
          <select id="set-chord">
            <option value="" ${sel(s.chord_names || "", "")}>deutsch: H, B, Hm, B7 (Standard)</option>
            <option value="international" ${sel(s.chord_names, "international")}>international: B, B♭, Bm, B♭7</option></select></div>`,
      stufen: `
        <p class="hint">Mit diesen Werten beginnen neue Aufgaben, je nach Klassenstufe des Blatts (oder über „Voreinstellungen laden“
          bei einer Aufgabe). Vorhandene Blätter ändern sich nicht.</p>
        <div class="row"><label for="pre-level">Klassenstufe</label>
          <select id="pre-level">${levelOptions(lastPresetLevel)}</select></div>
        <div id="pre-forms"></div>`,
      blatt: `
        <div class="row"><label for="set-font">Schrift für Überschriften, Anweisungen und Lösungen</label>
          <select id="set-font">${fontOpts}</select></div>
        <div class="row row-num"><label for="set-staff">Größe der Notensysteme</label>
          <div class="size-line"><input type="number" id="set-staff" min="70" max="150" step="5" value="${esc(s.staff_size)}" placeholder="100"><span>%</span></div>
          <span class="hint">Größer ist leichter zu lesen (z. B. für Klasse 5), kleiner bringt mehr Aufgaben auf eine Seite.</span></div>
        <div class="row"><label for="set-school">Angabe oben rechts (optional)</label>
          <input type="text" id="set-school" value="${esc(s.header_school)}" placeholder="z. B. Name der Schule oder „Musik 7b“" maxlength="80"></div>`,
      hilfe: `
        <p>Theorie-Werkstatt, Version ${esc(APP_VERSION)}.</p>
        <p class="hint">Installiert in: <code>${esc(s.app_dir_effective || "")}</code></p>
        <p class="hint">Bei Problemen hilft das Fehlerprotokoll: Dort steht jeder Fehler mit Uhrzeit. Die Datei <code>protokoll.txt</code> kannst du weitergeben.</p>
        <div class="set-actions"><button type="button" class="btn btn-small" data-open-folder="log">Fehlerprotokoll öffnen</button></div>
        <fieldset class="set-group"><legend>Updates</legend>
          <p class="hint">Neue Versionen kommen von GitHub${s.update_repo_effective ? ` (${esc(s.update_repo_effective)})` : ""}
            und lassen sich hier mit einem Klick einspielen. Blätter, Vorlagen und Einstellungen bleiben erhalten.</p>
          <label class="check"><input type="checkbox" id="set-upd-auto" ${s.update_auto !== "0" ? "checked" : ""}> Beim Start automatisch nach Updates schauen</label>
          <div class="set-actions"><button type="button" class="btn btn-small" id="upd-check">Jetzt nach Updates suchen</button></div>
          ${resultRow("upd-out")}</fieldset>
        <p class="hint" style="margin-top:14px">Anleitungen stehen in der Datei LIESMICH.md im App-Ordner.</p>`,
    };

    await dialog(
      `<h2>Einstellungen</h2>
       <div class="tabs" role="tablist" aria-label="Bereiche der Einstellungen">
         ${SETTINGS_TABS.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="panel-${k}"
           aria-selected="${k === startTab}" tabindex="${k === startTab ? 0 : -1}">${l}</button>`).join("")}
       </div>
       ${SETTINGS_TABS.map(([k]) => `<section class="tab-panel" role="tabpanel" id="panel-${k}" aria-labelledby="tab-${k}" ${k === startTab ? "" : "hidden"}>${panels[k]}</section>`).join("")}
       <div class="buttons">
         <span class="hint set-status" id="set-status" role="status" aria-live="polite"></span>
         <button type="button" class="btn" id="dlg-close">Schließen</button>
         <button type="button" class="btn btn-primary" id="dlg-ok">Speichern</button></div>`,
      (dlg, close) => {
        dlg.classList.add("dialog-wide", "dialog-settings");
        const tabs = [...dlg.querySelectorAll("[role=tab]")];
        const show = (k, focus) => {
          lastSettingsTab = k;
          tabs.forEach((b) => {
            const on = b.id === "tab-" + k;
            b.setAttribute("aria-selected", String(on));
            b.tabIndex = on ? 0 : -1;
            if (on && focus) b.focus();
          });
          dlg.querySelectorAll(".tab-panel").forEach((p) => (p.hidden = p.id !== "panel-" + k));
        };
        tabs.forEach((b, i) => {
          b.onclick = () => show(b.id.slice(4));
          b.onkeydown = (e) => {
            const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            show(tabs[(i + d + tabs.length) % tabs.length].id.slice(4), true);
          };
        });
        const values = () => ({
          theme: $("#set-theme", dlg).value,
          data_dir: $("#set-data", dlg).value,
          export_dir: $("#set-export", dlg).value,
          image_dir: $("#set-images", dlg).value,
          browser_path: $("#set-browser", dlg).value,
          octave_style: $("#set-oct", dlg).value,
          chord_names: $("#set-chord", dlg).value,
          font_body: $("#set-font", dlg).value === Sheet.DEFAULT_FONT ? "" : $("#set-font", dlg).value,
          staff_size: $("#set-staff", dlg).value,
          header_school: $("#set-school", dlg).value,
          level_presets: Object.keys(presets).length ? JSON.stringify(presets) : "",
          update_auto: $("#set-upd-auto", dlg).checked ? "1" : "0",
        });
        // Voreinstellungen je Klassenstufe: Arbeitskopie, gespeichert werden nur Abweichungen
        let presets = {};
        try { presets = JSON.parse(s.level_presets || "{}"); } catch (_) { presets = {}; }
        const openTypes = new Set();
        const drawPresets = (focusSel) => {
          const level = K.levelOf($("#pre-level", dlg).value);
          const key = String(level || "standard");
          const box = $("#pre-forms", dlg);
          box.innerHTML = K.TYPE_IDS.map((type) => {
            const t = K.TYPES[type];
            const o = K.presetOpts(type, level, presets);
            const own = presets[key] && presets[key][type];
            return `<details class="more pre-type" data-type="${type}" ${openTypes.has(type) ? "open" : ""}>
              <summary><span class="tdot" style="background:${TYPE_COLOR[type]}"></span>${esc(t.label)}${own ? ' <span class="own">angepasst</span>' : ""}</summary>
              <div class="pre-body">${t.schema(o).map((f) => fieldHtml(f, o, `pre-${type}`)).join("")}
                ${own ? `<div class="set-actions"><button type="button" class="btn btn-small btn-ghost" data-pre-reset="${type}">Eingebaute Werte wiederherstellen</button></div>` : ""}</div>
            </details>`;
          }).join("");
          box.querySelectorAll(".pre-type").forEach((d) => {
            const type = d.dataset.type;
            d.ontoggle = () => (d.open ? openTypes.add(type) : openTypes.delete(type));
            bindOptFields($(".pre-body", d), type, () => K.presetOpts(type, level, presets), (o) => {
              const diff = K.optsDiff(type, o, level);
              presets[key] = presets[key] || {};
              if (Object.keys(diff).length) presets[key][type] = diff; else delete presets[key][type];
              if (!Object.keys(presets[key]).length) delete presets[key];
            }, (f) => { drawPresets(f && `[data-type="${type}"] ${f}`); noteDirty(); });
            const reset = $("[data-pre-reset]", d);
            if (reset) reset.onclick = () => {
              delete presets[key][type];
              if (!Object.keys(presets[key]).length) delete presets[key];
              drawPresets();
              noteDirty();
            };
          });
          if (focusSel) { const f = box.querySelector(focusSel); if (f) f.focus(); }
        };
        $("#pre-level", dlg).onchange = (e) => { lastPresetLevel = K.levelOf(e.target.value); drawPresets(); };
        drawPresets();
        const fingerprint = () => JSON.stringify(Object.entries(values()).map(([k, v]) => [k, String(v).trim()]));
        let baseline = fingerprint();
        const statusEl = $("#set-status", dlg);
        const setInfo = (text, color) => { statusEl.textContent = text; statusEl.style.color = color || ""; };
        const live = new AbortController();
        dlg.addEventListener("close", () => live.abort(), { once: true });
        const noteDirty = () => { if (fingerprint() !== baseline) setInfo("Nicht gespeicherte Änderungen"); };
        dlg.addEventListener("input", noteDirty, { signal: live.signal });
        dlg.addEventListener("change", noteDirty, { signal: live.signal });
        $("#set-theme", dlg).onchange = (e) => Start.theme(e.target.value);
        dlg.addEventListener("close", () => Start.theme(state.settings.theme || "", true), { once: true });

        const save = async () => {
          await flushSave();
          const before = state.settings || {};
          state.settings = await post("/api/settings", values());
          $("#set-staff", dlg).value = state.settings.staff_size;
          baseline = fingerprint();
          await applySettings(before);
        };
        $("#dlg-ok", dlg).onclick = async () => {
          setInfo("Speichere …");
          try { await save(); setInfo("✓ Gespeichert", "var(--ok)"); } catch (e) { setInfo(e.message, "var(--danger)"); }
        };
        $("#dlg-close", dlg).onclick = async () => {
          if (fingerprint() === baseline) return close();
          const ok = window.confirm("Es gibt nicht gespeicherte Änderungen. Speichern?");
          if (ok) { try { await save(); } catch (e) { return setInfo(e.message, "var(--danger)"); } }
          close();
        };
        dlg.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = async () => {
          const input = $("#" + b.dataset.target, dlg);
          b.disabled = true;
          setInfo("Das Auswahlfenster ist offen, eventuell liegt es hinter diesem Fenster.");
          try {
            const r = await post("/api/pick-folder", { what: b.dataset.pick, start: input.value });
            if (r.path) { input.value = r.path; setInfo("Ordner gewählt. Zum Übernehmen „Speichern“ klicken."); }
            else setInfo("");
          } catch (e) { setInfo(e.message, "var(--danger)"); }
          b.disabled = false;
        }));
        dlg.querySelectorAll("[data-open-folder]").forEach((b) => (b.onclick = async () => {
          try {
            if (fingerprint() !== baseline && b.dataset.openFolder !== "log") await save();
            await post("/api/open", { what: b.dataset.openFolder });
          } catch (e) { setInfo(e.message, "var(--danger)"); }
        }));
        const getChromium = $("#get-chromium", dlg);
        if (getChromium) getChromium.onclick = async () => {
          const out = $("#pdf-engine", dlg);
          const updating = getChromium.dataset.update === "1";
          getChromium.disabled = true;
          out.style.color = "";
          out.innerHTML = busyHtml(updating ? "Suche nach einer neueren Version …" : "Lade Chromium … (kann einige Minuten dauern)");
          try {
            const r = await post("/api/chromium", {});
            out.style.color = "var(--ok)";
            out.textContent = "PDF und Bilder erstellt: " + r.engine;
            if (updating) {
              $("#chromium-info", dlg).textContent = r.changed ? `✓ Aktualisiert auf Version ${r.version}.` : `✓ Version ${r.version} ist die neueste.`;
              getChromium.disabled = false;
            } else getChromium.remove();
          } catch (e) {
            out.style.color = "var(--danger)";
            out.textContent = e.message;
            getChromium.disabled = false;
          }
        };
        $("#upd-check", dlg).onclick = async () => {
          const out = $("#upd-out", dlg);
          out.style.color = "";
          out.innerHTML = busyHtml("Frage bei GitHub nach …");
          try {
            const u = await checkUpdate(true);
            if (u.available) {
              out.style.color = "var(--ok)";
              out.innerHTML = `Version ${esc(u.latest)} ist verfügbar. <button type="button" class="btn btn-small btn-primary" id="upd-now">Ansehen …</button>`;
              $("#upd-now", dlg).onclick = () => { close(); updateFlow(); };
            } else {
              out.style.color = u.repo ? "var(--ok)" : "";
              out.textContent = u.repo ? `Du hast die neueste Version (${u.current}).` : u.message;
            }
          } catch (e) {
            out.style.color = "var(--danger)";
            out.textContent = e.message;
          }
        };
      }
    );
  }

  async function applySettings(before) {
    const after = state.settings;
    applyPresets();
    Start.theme(after.theme || "", true);
    if ((before.data_dir || "") !== (after.data_dir || "")) {
      await refreshList();
      await refreshTrash();
      const items = state.kind === "vorlagen" ? state.templates : state.list;
      if (state.current && !items.some((x) => x.id === state.current.id)) state.current = null;
      showEditor();
      return;
    }
    if (state.current && ((before.octave_style || "") !== (after.octave_style || ""))) renderBlocks();
    updatePreview();
  }

  // ------------------------------------------------------------------ Updates

  let updateInfo = null;
  async function checkUpdate(force) {
    updateInfo = await post("/api/update/check", { force: !!force });
    renderUpdateBar();
    return updateInfo;
  }

  function renderUpdateBar() {
    const bar = $("#update-bar");
    const u = updateInfo;
    bar.hidden = !(u && u.available);
    if (bar.hidden) return;
    bar.innerHTML = `<span>Version ${esc(u.latest)} ist da</span>
      <button type="button" class="btn btn-small btn-primary">Aktualisieren …</button>`;
    bar.querySelector("button").onclick = updateFlow;
  }

  async function updateFlow() {
    const u = updateInfo;
    if (!u || !u.available) return;
    const auto = u.kind === "mac" || u.kind === "linux" || u.kind === "windows";
    const how = auto
      ? "Die App lädt die neue Version von GitHub, prüft sie und startet danach neu. Blätter, Vorlagen und Einstellungen bleiben erhalten."
      : u.kind === "paket"
        ? "Diese Installation stammt aus dem pacman-Paket: neue Version herunterladen und in <code>paket/arch</code> „makepkg -si“ ausführen."
        : "Die App läuft aus dem heruntergeladenen Ordner: bitte die neue Version herunterladen und installieren.";
    await dialog(
      `<h2>Neue Version ${esc(u.latest)}</h2>
       <p class="hint">Installiert ist Version ${esc(u.current)}.</p>
       ${u.notes ? `<div class="update-notes">${esc(u.notes)}</div>` : ""}
       <p>${how}</p>
       <div class="buttons"><span class="hint set-status" id="upd-status"></span>
         ${u.page ? `<button type="button" class="btn btn-ghost" id="upd-page">Auf GitHub ansehen ↗</button>` : ""}
         <button type="button" class="btn" data-close>Später</button>
         ${auto ? `<button type="button" class="btn btn-primary" id="upd-go">Jetzt aktualisieren</button>` : ""}</div>`,
      (dlg) => {
        const page = $("#upd-page", dlg);
        if (page) page.onclick = () => post("/api/open-url", { url: u.page });
        const go = $("#upd-go", dlg);
        if (!go) return;
        go.onclick = async () => {
          const out = $("#upd-status", dlg);
          go.disabled = true;
          dlg.querySelectorAll("[data-close]").forEach((b) => (b.disabled = true));
          out.style.color = "";
          out.innerHTML = busyHtml("Lade und prüfe das Update …");
          try {
            await flushSave();
            const r = await post("/api/update/install", {});
            out.innerHTML = busyHtml(`Version ${esc(r.version)} startet …`);
            waitForVersion(r.version, out);
          } catch (e) {
            out.style.color = "var(--danger)";
            out.textContent = e.message;
            go.disabled = false;
            dlg.querySelectorAll("[data-close]").forEach((b) => (b.disabled = false));
          }
        };
      }
    );
  }

  function waitForVersion(version, out) {
    const started = Date.now();
    const tick = async () => {
      try {
        const d = await (await fetch("/api/ping", { cache: "no-store" })).json();
        if (d.version === version) { location.reload(); return; }
      } catch (_) { /* startet noch */ }
      if (Date.now() - started > 90000) {
        out.style.color = "var(--danger)";
        out.textContent = "Die neue Version startet nicht von selbst. Bitte die App schließen und neu öffnen.";
        return;
      }
      setTimeout(tick, 1000);
    };
    setTimeout(tick, 1500);
  }

  // ------------------------------------------------------------------ Start

  async function init() {
    // Zugang: Hat das Fenster statt des Schlüssels eine Einmal-Eintrittskarte bekommen, wird sie eingetauscht.
    if (!Start.key() && Start.ticket()) {
      try {
        const r = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-App": "1" },
          body: JSON.stringify({ ticket: Start.ticket() }),
        });
        if (r.ok) Start.setKey((await r.json()).key);
      } catch (_) { /* dann unten der Hinweis */ }
    }
    if (!Start.key()) { lockedOut(); return; }

    $("#btn-trash").onclick = trashFlow;
    $("#search").oninput = (e) => { state.search = e.target.value; renderList(); };
    $("#show-blaetter").onclick = () => { state.show = "blaetter"; renderList(); };
    $("#show-vorlagen").onclick = () => { state.show = "vorlagen"; renderList(); };
    $("#class-filter").onchange = (e) => { state.klasse = e.target.value; renderList(); };
    $("#btn-new").onclick = newSheetFlow;
    $("#btn-code").onclick = codeFlow;
    $("#btn-pdf").onclick = pdfFlow;
    $("#btn-template").onclick = templateFlow;
    $("#btn-settings").onclick = () => settingsFlow();
    $("#btn-duplicate").onclick = async () => {
      await flushSave();
      try {
        const copy = await post(`/api/${state.kind}/${encodeURIComponent(state.current.id)}/duplicate`, {});
        await refreshList();
        await openItem(state.kind, copy.id);
        toast("Kopie angelegt");
      } catch (e) { toast(e.message, { error: true }); }
    };
    $("#btn-delete").onclick = async () => {
      const cur = state.current, kind = state.kind;
      const name = cur.title || "Ohne Titel";
      const ok = await confirmDialog(kind === "vorlagen" ? "Vorlage löschen?" : "Blatt löschen?",
        `„${name}“ wird in den Papierkorb verschoben. Von dort (unten links) lässt es sich wiederherstellen.`, "Löschen", true);
      if (!ok) return;
      clearTimeout(state.saveTimer);
      state.dirty = false;
      if (state.saving) { try { await state.saving; } catch (_) { /* egal */ } }
      try {
        const r = await post(`/api/${kind}/${encodeURIComponent(cur.id)}/delete`, {});
        state.current = null;
        await Promise.all([refreshList(), refreshTrash()]);
        showEditor();
        toast(`„${name}“ liegt jetzt im Papierkorb.`, r.trash ? { action: { label: "Rückgängig", run: async () => {
          try {
            const item = await restoreFromTrash(r.trash);
            await openItem(item.kind, item.id);
          } catch (e) { toast(e.message, { error: true }); }
        } } } : {});
      } catch (e) { toast(e.message, { error: true }); }
    };
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "p" && state.current && state.kind === "blaetter") { e.preventDefault(); pdfFlow(); }
    });
    window.addEventListener("beforeunload", saveOnLeave);

    // Lebenszeichen an die App: wird das Fenster geschlossen, beendet sie sich.
    ping = () => fetch("/api/ping", { headers: Start.headers() })
      .then((r) => r.json())
      .then((d) => {
        appBack();
        if (d.version !== APP_VERSION) {
          if (!state.dirty) location.reload();
          else setStatus("Die App wurde aktualisiert und lädt gleich neu.", true);
        } else if (d.auth === false) {
          lockedOut();
        } else {
          unlock();
        }
      })
      .catch(() => appGone());
    ping();
    setInterval(ping, 15000);
    window.addEventListener("pageshow", ping);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) ping(); });
    window.addEventListener("pagehide", () => {
      saveOnLeave();
      try {
        fetch("/api/bye", { method: "POST", keepalive: true,
          headers: Start.headers({ "X-App": "1", "Content-Type": "application/json" }), body: "{}" });
      } catch (_) { /* egal */ }
    });

    try {
      state.settings = await get("/api/settings");
      applyPresets();
      Start.theme(state.settings.theme || "", true);
      await refreshList();
      refreshTrash();
    } catch (e) {
      setStatus("Verbindung zur App fehlgeschlagen: " + e.message, true);
      return;
    }
    let last = null;
    try { last = JSON.parse(localStorage.getItem("tw-last") || "null"); } catch (_) { /* egal */ }
    const known = last && (last[0] === "vorlagen" ? state.templates : state.list).some((x) => x.id === last[1]);
    if (known) {
      state.show = last[0];
      await openItem(last[0], last[1]);
    } else showEditor();
    if (state.settings.update_auto !== "0") setTimeout(() => checkUpdate(false).catch(() => {}), 2500);
  }

  init();
})();
