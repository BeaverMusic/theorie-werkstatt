/* Vorschau eines Blatts im Editor (läuft im eingebetteten Rahmen von index.html).
   Nachrichten: { type: "render", sheet, group, solution, settings, code, tag }
   Antworten:   preview-ready, rendered { pages, errors, tag }, task { block, task } (Klick auf eine Aufgabe),
                move { from, to } (Aufgabe an ihrer Überschrift an eine andere Stelle gezogen),
                move-task { block, from, to } (Teilaufgabe innerhalb ihrer Aufgabe verschoben; Positionen) */
(function () {
  "use strict";
  const line = document.getElementById("drop-line");
  const stage = document.getElementById("stage");
  const sizer = document.getElementById("sizer");

  // Breite des Rahmens ausnutzen; die Seiten liegen untereinander und werden gescrollt.
  function fit() {
    const w = stage.offsetWidth || 794;
    const scale = Math.min(1.6, (window.innerWidth - 2) / w);
    stage.style.transform = `scale(${scale})`;
    sizer.style.height = Math.ceil(stage.offsetHeight * scale) + "px";
  }

  let queue = Promise.resolve();
  let lastKey = "";
  function draw(msg) {
    const key = JSON.stringify([msg.sheet, msg.group, msg.solution, msg.settings, msg.code]);
    if (key === lastKey) return;
    lastKey = key;
    queue = queue.then(async () => {
      if (key !== lastKey) return; // inzwischen gibt es eine neuere Fassung
      const y = window.scrollY;
      const res = await Sheet.render(stage, msg.sheet, { group: msg.group, solution: msg.solution, settings: msg.settings, code: msg.code });
      fit();
      window.scrollTo(0, y);
      parent.postMessage({ type: "rendered", pages: res.pages, errors: res.errors, tag: msg.tag }, location.origin);
    }).catch((e) => parent.postMessage({ type: "rendered", pages: 0, errors: [String(e && e.message || e)], tag: msg.tag }, location.origin));
  }

  let justDragged = false;
  stage.addEventListener("click", (e) => {
    const t = e.target.closest("[data-task]");
    if (justDragged) { justDragged = false; return; }
    if (!t || !stage.classList.contains("pick")) return;
    parent.postMessage({ type: "task", block: Number(t.dataset.block), task: Number(t.dataset.task), pos: Number(t.dataset.pos) }, location.origin);
  });

  // Teilaufgaben verschieben: eine Aufgabe greifen und innerhalb ihrer Aufgabe an eine andere Stelle ziehen
  const vline = document.getElementById("drop-vline");
  stage.addEventListener("pointerdown", (e) => {
    const cell = e.target.closest("[data-task]");
    if (!cell || e.button !== 0 || e.target.closest(".block-head")) return;
    const block = cell.dataset.block;
    const from = Number(cell.dataset.pos);
    const rows = cell.classList.contains("rhythm-row"); // Rhythmus: untereinander, sonst nebeneinander
    const sx = e.clientX, sy = e.clientY;
    let dragging = false, target = null, lx = sx, ly = sy, timer = null;
    const cells = () => [...stage.querySelectorAll(`[data-block="${block}"][data-task]`)];
    const place = () => {
      let best = null, bestD = Infinity;
      for (const c of cells()) {
        const r = c.getBoundingClientRect();
        const dx = lx < r.left ? r.left - lx : lx > r.right ? lx - r.right : 0;
        const dy = ly < r.top ? r.top - ly : ly > r.bottom ? ly - r.bottom : 0;
        const d = dx * dx + dy * dy * 4;
        if (d < bestD) { bestD = d; best = c; }
      }
      if (!best) return;
      const r = best.getBoundingClientRect();
      const before = rows ? ly < r.top + r.height / 2 : lx < r.left + r.width / 2;
      target = Number(best.dataset.pos) + (before ? 0 : 1);
      const show = target !== from && target !== from + 1;
      if (rows) {
        line.style.top = `${before ? r.top - 2 : r.bottom + 2}px`;
        line.style.display = show ? "block" : "none";
        vline.style.display = "none";
      } else {
        vline.style.left = `${before ? r.left - 1 : r.right - 1}px`;
        vline.style.top = `${r.top}px`;
        vline.style.height = `${r.height}px`;
        vline.style.display = show ? "block" : "none";
        line.style.display = "none";
      }
    };
    const move = (ev) => {
      lx = ev.clientX; ly = ev.clientY;
      if (!dragging && Math.hypot(lx - sx, ly - sy) < 6) return;
      if (!dragging) {
        dragging = true;
        document.body.classList.add("moving");
        cell.classList.add("moving-block");
        timer = setInterval(() => {
          const step = ly < 40 ? -14 : ly > window.innerHeight - 40 ? 14 : 0;
          if (step) { window.scrollBy(0, step); place(); }
        }, 30);
      }
      ev.preventDefault();
      place();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      clearInterval(timer);
      line.style.display = vline.style.display = "none";
      document.body.classList.remove("moving");
      cell.classList.remove("moving-block");
      if (!dragging) return;
      justDragged = true;
      setTimeout(() => (justDragged = false), 300);
      if (target == null || target === from || target === from + 1) return;
      parent.postMessage({ type: "move-task", block: Number(block), from, to: target > from ? target - 1 : target }, location.origin);
    };
    e.preventDefault();
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });

  // Verschieben: Überschrift einer Aufgabe greifen und zwischen zwei andere ziehen
  stage.addEventListener("pointerdown", (e) => {
    const h2 = e.target.closest(".block-head h2");
    if (!h2 || e.button !== 0) return;
    const from = Number(h2.closest("[data-block]").dataset.block);
    const startY = e.clientY;
    let dragging = false, target = null, lastY = e.clientY, timer = null;
    const firsts = () => [...stage.querySelectorAll("[data-block]")].filter((x, i, all) =>
      !x.classList.contains("block-cont") && all.findIndex((y) => y.dataset.block === x.dataset.block) === i);
    const place = () => {
      const heads = firsts();
      let idx = heads.length;
      for (let i = 0; i < heads.length; i++) {
        const r = heads[i].getBoundingClientRect();
        if (lastY < r.top + Math.min(r.height, 60) / 2) { idx = i; break; }
      }
      target = idx;
      let y;
      if (idx < heads.length) y = heads[idx].getBoundingClientRect().top - 2;
      else {
        const all = stage.querySelectorAll("[data-block]");
        y = all[all.length - 1].getBoundingClientRect().bottom + 2;
      }
      line.style.top = `${y}px`;
      line.style.display = idx === from || idx === from + 1 ? "none" : "block";
    };
    const move = (ev) => {
      lastY = ev.clientY;
      if (!dragging && Math.abs(ev.clientY - startY) < 5) return;
      if (!dragging) {
        dragging = true;
        document.body.classList.add("moving");
        stage.querySelectorAll(`[data-block="${from}"]`).forEach((x) => { if (!x.dataset.task) x.classList.add("moving-block"); });
        timer = setInterval(() => {
          const step = lastY < 40 ? -14 : lastY > window.innerHeight - 40 ? 14 : 0;
          if (step) { window.scrollBy(0, step); place(); }
        }, 30);
      }
      ev.preventDefault();
      place();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      clearInterval(timer);
      line.style.display = "none";
      document.body.classList.remove("moving");
      stage.querySelectorAll(".moving-block").forEach((x) => x.classList.remove("moving-block"));
      if (!dragging || target == null || target === from || target === from + 1) return;
      parent.postMessage({ type: "move", from, to: target > from ? target - 1 : target }, location.origin);
    };
    e.preventDefault();
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });

  window.addEventListener("message", (e) => {
    // Nur Nachrichten der eigenen App annehmen
    if (e.source !== parent || e.origin !== location.origin || !e.data) return;
    if (e.data.type === "render") draw(e.data);
    if (e.data.type === "pick") stage.classList.toggle("pick", !!e.data.value);
    if (e.data.type === "scroll-block") {
      const b = stage.querySelector(`[data-block="${Number(e.data.block)}"]`);
      if (b) b.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });
  window.addEventListener("resize", fit);
  parent.postMessage({ type: "preview-ready" }, location.origin);
})();
