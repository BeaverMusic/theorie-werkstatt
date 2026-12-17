/* Blattvorlage: setzt ein Arbeitsblatt (oder das Lösungsblatt) als A4-Seiten.

   Wird von der Vorschau (preview.js), der Druckseite (print.js) und beim Bildexport genutzt,
   damit alles gleich aussieht. Die Noten zeichnet VexFlow als SVG.

   Sheet.render(container, sheet, { group, solution, settings, code }) → Promise
   Sheet.renderBlock(container, sheet, blockIndex, { group, solution, settings, withHeading }) (für den Bildexport) */
(function (root) {
  "use strict";

  const VF = root.VexFlow;
  const M = root.TW.theory;
  const R = root.TW.rhythm;
  const K = root.TW.tasks;

  const SOL = "#b8312f"; // Farbe der Lösungen (zusätzlich fett, damit sie auch in Schwarz-Weiß auffallen)
  const PAGE_W = 210, PAGE_H = 297, MARGIN = 14; // mm
  const MM = 96 / 25.4;
  const CONTENT_W = Math.floor((PAGE_W - 2 * MARGIN) * MM); // Breite des Satzspiegels in px
  const FONTS = {
    "DM Sans": "'DM Sans', sans-serif", "Source Sans 3": "'Source Sans 3', sans-serif", "Open Sans": "'Open Sans', sans-serif",
    Lato: "Lato, sans-serif", Nunito: "Nunito, sans-serif", "Atkinson Hyperlegible": "'Atkinson Hyperlegible', sans-serif",
    Andika: "Andika, sans-serif", Merriweather: "Merriweather, serif", Lora: "Lora, serif", Helvetica: "Helvetica, Arial, sans-serif",
  };
  const DEFAULT_FONT = "Source Sans 3";

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  // ---------------------------------------------------------------- Schriften

  let fontsPromise = null;
  function fontsReady(settings) {
    const family = (settings && settings.font_body) || DEFAULT_FONT;
    const wanted = ["30px Bravura", "14px Academico", `14px "${family}"`, `bold 14px "${family}"`];
    const music = ["30px Bravura", "14px Academico", "30px Petaluma", '14px "Petaluma Script"'];
    if (!fontsPromise) fontsPromise = Promise.all(music.map((f) => document.fonts.load(f).catch(() => null)));
    return Promise.all([fontsPromise, ...wanted.slice(2).map((f) => document.fonts.load(f).catch(() => null))]);
  }

  // ---------------------------------------------------------------- Zeichnen: Hilfen

  // SVG-Fläche in einem Element anlegen. scale: Größe der Notensysteme (1 = 100 %)
  function surface(host, w, h, scale) {
    const renderer = new VF.Renderer(host, VF.Renderer.Backends.SVG);
    renderer.resize(w, h);
    const ctx = renderer.getContext();
    const svg = host.querySelector("svg");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", Math.round(w * scale));
    svg.setAttribute("height", Math.round(h * scale));
    svg.style.display = "block";
    return { ctx, svg };
  }

  function addAccidentals(note, pitches, fifths) {
    pitches.forEach((p, i) => {
      const inKey = fifths == null ? 0 : M.keyAlter(fifths, p.step);
      if (p.alter === inKey) return;
      const acc = p.alter === 0 ? "n" : M.vfAccidental(p.alter);
      note.addModifier(new VF.Accidental(acc), i);
    });
  }

  function staveNote(pitches, clef, duration, fifths) {
    const sorted = pitches.slice().sort((a, b) => M.diatonic(a) - M.diatonic(b));
    const note = new VF.StaveNote({ keys: sorted.map(M.vfKey), duration: duration || "w", clef: M.CLEFS[clef].vf, autoStem: true });
    addAccidentals(note, sorted, fifths);
    return { note, sorted };
  }

  // Note (samt Hals, Fähnchen, Hilfslinien, Vorzeichen, Punkten) in der Lösungsfarbe
  function colorize(note) {
    const s = { fillStyle: SOL, strokeStyle: SOL };
    if (note.setStyle) note.setStyle(s);
    for (const fn of ["setStemStyle", "setFlagStyle", "setLedgerLineStyle"]) if (typeof note[fn] === "function") note[fn](s);
    if (typeof note.getKeys === "function" && typeof note.setKeyStyle === "function") note.getKeys().forEach((_, i) => note.setKeyStyle(i, s));
    if (typeof note.getModifiers === "function") note.getModifiers().forEach((m) => m.setStyle && m.setStyle(s));
  }

  // ---------------------------------------------------------------- Zellen mit Notensystem

  const STAFF_TOP = 28; // Platz über dem System (Hilfslinien)
  const STAFF_H = 150;

  // Zeichnet eine Zelle: Notensystem (optional mit Schlüssel/Vorzeichen) und Noten.
  // items: [{ pitches: [...], sol: bool }]; harmonic: alle items übereinander
  function staffCell(host, spec, scale) {
    const { ctx, svg } = surface(host, spec.width, STAFF_H, scale);
    const stave = new VF.Stave(0, STAFF_TOP, spec.width, { leftBar: false, rightBar: !!spec.endBar });
    if (spec.showClef) stave.addClef(M.CLEFS[spec.clef].vf);
    if (spec.fifths != null && spec.showKey) stave.addKeySignature(M.vfKeySpec(spec.fifths));
    stave.setContext(ctx).draw();

    const items = spec.items.filter((it) => it.pitches && it.pitches.length);
    if (!items.length) return svg;
    let notes;
    if (spec.harmonic) {
      // Ein Akkord; Lösungstöne werden einzeln eingefärbt
      const all = items.flatMap((it) => it.pitches.map((p) => ({ p, sol: !!it.sol })));
      const { note, sorted } = staveNote(all.map((x) => x.p), spec.clef, "w", spec.fifths);
      sorted.forEach((p, i) => {
        const hit = all.find((x) => x.p === p);
        if (hit && hit.sol) note.setKeyStyle(i, { fillStyle: SOL, strokeStyle: SOL });
      });
      note.getModifiers().forEach((mod) => {
        const idx = typeof mod.getIndex === "function" ? mod.getIndex() : mod.index;
        const p = sorted[idx];
        const hit = all.find((x) => x.p === p);
        if (hit && hit.sol) mod.setStyle({ fillStyle: SOL, strokeStyle: SOL });
      });
      notes = [{ note, sol: false }];
    } else {
      notes = items.map((it) => ({ note: staveNote(it.pitches, spec.clef, "w", spec.fifths).note, sol: !!it.sol }));
    }
    const voice = new VF.Voice({ numBeats: 4 * notes.length, beatValue: 4 }).setMode(VF.Voice.Mode.SOFT);
    notes.forEach((n) => n.note.setStave(stave));
    voice.addTickables(notes.map((n) => n.note));
    const startX = stave.getNoteStartX();
    const endX = stave.getNoteEndX();
    const avail = endX - startX;
    new VF.Formatter().joinVoices([voice]).format([voice], 10);
    // Feste Abstände, Gruppe in der Mitte der freien Fläche (über den Takt-Kontext,
    // damit Vorzeichen mitwandern)
    const GAP = 52;
    const center = startX + avail / 2;
    notes.forEach((n, i) => {
      const tc = n.note.getTickContext();
      const x = center + (i - (notes.length - 1) / 2) * GAP;
      tc.setX(tc.getX() + x - (n.note.getAbsoluteX() + n.note.getGlyphWidth() / 2));
    });
    for (const n of notes) {
      n.note.setStave(stave);
      n.note.setContext(ctx);
      if (n.sol) colorize(n.note);
      n.note.draw();
    }
    return svg;
  }

  // ---------------------------------------------------------------- Tonleiter-Zeile

  // Eine Tonleiter in fester Rasterung von links. Versetzungszeichen stehen an jedem Ton, der von der
  // Vorzeichnung abweicht, und als Auflösung, wenn derselbe Ton vorher in der Zeile anders stand.
  function scaleRow(host, task, width, solution, scale) {
    let H = 150;
    const { ctx, svg } = surface(host, width, H, scale);
    const stave = new VF.Stave(0, STAFF_TOP, width, { leftBar: false, rightBar: false });
    stave.addClef(M.CLEFS[task.clef].vf);
    const fifths = task.keysig ? task.fifths : null;
    if (fifths != null) stave.addKeySignature(M.vfKeySpec(fifths));
    stave.setContext(ctx).draw();

    const n = task.notes.length;
    const startX = stave.getNoteStartX() + 10;
    const gap = Math.min(64, (stave.getNoteEndX() - 6 - startX) / n);
    const xs = task.notes.map((_, i) => startX + gap * (i + 0.5));
    const last = new Map();
    const notes = task.notes.map((p, i) => {
      const keyAlt = fifths == null ? 0 : M.keyAlter(fifths, p.step);
      const prev = last.get(`${p.step}/${p.octave}`);
      last.set(`${p.step}/${p.octave}`, p.alter);
      const acc = p.alter !== keyAlt || (prev !== undefined && prev !== p.alter);
      const given = task.mode === "bestimmen" || (i === 0 && task.showTonic);
      return { p, i, acc, sol: !given };
    }).filter((x) => !x.sol || solution);
    const ns = "http://www.w3.org/2000/svg";
    let lowest = stave.getYForLine(4);
    const headY = [], hasAcc = [];
    if (notes.length) {
      const vf = notes.map((x) => {
        const note = new VF.StaveNote({ keys: [M.vfKey(x.p)], duration: "w", clef: M.CLEFS[task.clef].vf });
        if (x.acc) note.addModifier(new VF.Accidental(x.p.alter === 0 ? "n" : M.vfAccidental(x.p.alter)), 0);
        note.setStave(stave);
        return note;
      });
      const voice = new VF.Voice({ numBeats: 4 * vf.length, beatValue: 4 }).setMode(VF.Voice.Mode.SOFT);
      voice.addTickables(vf);
      new VF.Formatter().joinVoices([voice]).format([voice], 10);
      vf.forEach((note, k) => {
        const tc = note.getTickContext();
        tc.setX(tc.getX() + xs[notes[k].i] - (note.getAbsoluteX() + note.getGlyphWidth() / 2));
      });
      vf.forEach((note, k) => {
        note.setContext(ctx);
        if (notes[k].sol) colorize(note);
        note.draw();
        lowest = Math.max(lowest, ...note.getYs());
        headY[notes[k].i] = note.getYs()[0];
        hasAcc[notes[k].i] = notes[k].acc;
      });
    }
    // Ganz- und Halbtonschritte (Lösung): schräge Klammer von Notenkopf zu Notenkopf –
    // Ganzton eckig, Halbton und übermäßige Sekunde als Dach; Beschriftung 1, ½, 1½
    if (solution && task.stepsMode !== "nein") {
      const below = task.stepsPos !== "oben";
      const dir = below ? 1 : -1, gapHead = 9, legs = 9;
      let edge = below ? lowest : 0;
      task.steps.forEach((st, i) => {
        const x1 = xs[i] + 5, x2 = xs[i + 1] - 5, mid = (x1 + x2) / 2;
        // über den Noten: Vorzeichen ragen nach oben, dort mehr Abstand halten
        const off = (j) => dir * (!below && hasAcc[j] ? gapHead + 9 : gapHead);
        const y1 = headY[i] + off(i), y2 = headY[i + 1] + off(i + 1);
        const t1 = y1 + dir * legs, t2 = y2 + dir * legs;
        const tm = (t1 + t2) / 2 + dir * 3;
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", st.semis === 2
          ? `M ${x1} ${y1} L ${x1} ${t1} L ${x2} ${t2} L ${x2} ${y2}`
          : `M ${x1} ${y1} L ${mid} ${tm} L ${x2} ${y2}`);
        path.setAttribute("fill", "none"); path.setAttribute("stroke", SOL); path.setAttribute("stroke-width", "1.6");
        path.setAttribute("stroke-linejoin", "miter");
        svg.appendChild(path);
        const ly = (st.semis === 2 ? (t1 + t2) / 2 : tm) + (below ? 15 : -5);
        const t = document.createElementNS(ns, "text");
        t.setAttribute("x", mid); t.setAttribute("y", ly); t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-size", "13"); t.setAttribute("font-weight", "700"); t.setAttribute("fill", SOL);
        t.style.fontFamily = "var(--sheet-font)";
        t.textContent = st.label;
        svg.appendChild(t);
        if (below) edge = Math.max(edge, ly + 4);
      });
      H = Math.max(H, below ? edge + 6 : lowest + 18);
    } else {
      H = Math.max(H, lowest + 18);
    }
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.setAttribute("height", Math.round(H * scale));
    svg.style.height = `${Math.round(H * scale)}px`; // VexFlow setzt die Höhe auch als Stil
    return svg;
  }

  // ---------------------------------------------------------------- Kadenz-Zeile

  // Eine Kadenz: jeder Akkord in einem eigenen Takt; Klavier-/Chorsatz auf zwei Systemen.
  // Vorgegebenes schwarz, Lösung rot; liegende Töne in der Lösung gestrichelt verbunden.
  function cadenceRow(host, task, width, solution, scale) {
    let H = 300;
    const { ctx, svg } = surface(host, width, H, scale);
    const ns = "http://www.w3.org/2000/svg";
    const four = task.satz === "vierstimmig";
    const grand = four || !!task.bass;
    const fifths = task.keysig ? task.fifths : null;
    const accFifths = task.keysig ? task.fifths : null;
    const n = task.fns.length;
    const probe = new VF.Stave(0, 0, 300).addClef("treble");
    if (fifths != null) probe.addKeySignature(M.vfKeySpec(fifths));
    const extra = probe.getNoteStartX() - probe.getX();
    const barW = Math.floor((width - 2 - extra) / n);
    const TOP = -12, GAP_Y = 96;
    const xs = [], yv = [];
    let lowest = 0, bottomLine = 0;
    const text = (x, y, str, opt) => {
      const t = document.createElementNS(ns, "text");
      t.setAttribute("x", x); t.setAttribute("y", y); t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", opt.size || 15); t.setAttribute("font-weight", opt.bold ? "700" : "600");
      t.setAttribute("fill", opt.color || "#222");
      t.style.fontFamily = "var(--sheet-font)";
      t.textContent = str;
      svg.appendChild(t);
    };
    for (let b = 0; b < n; b++) {
      const x = b === 0 ? 0 : extra + b * barW;
      const w = b === 0 ? extra + barW : barW;
      const st = new VF.Stave(x, TOP, w);
      const sb = grand ? new VF.Stave(x, TOP + GAP_Y, w) : null;
      if (b === 0) {
        st.addClef("treble"); if (fifths != null) st.addKeySignature(M.vfKeySpec(fifths));
        if (sb) { sb.addClef("bass"); if (fifths != null) sb.addKeySignature(M.vfKeySpec(fifths)); }
      }
      if (b === n - 1) { st.setEndBarType(VF.Barline.type.END); if (sb) sb.setEndBarType(VF.Barline.type.END); }
      st.setContext(ctx).draw();
      if (sb) {
        sb.setContext(ctx).draw();
        if (b === 0) {
          new VF.StaveConnector(st, sb).setType("brace").setContext(ctx).draw();
          new VF.StaveConnector(st, sb).setType("singleLeft").setContext(ctx).draw();
        }
        new VF.StaveConnector(st, sb).setType(b === n - 1 ? "boldDoubleRight" : "singleRight").setContext(ctx).draw();
      }
      bottomLine = (sb || st).getYForLine(4);
      const cx = (st.getNoteStartX() + st.getNoteEndX()) / 2;
      xs[b] = cx;
      // Was steht in diesem Takt? groups: [{ stave, clef, pitches, sol }]
      const groups = [];
      const upGiven = task.givenUpper[b], bassGiven = task.givenBass[b];
      const showUp = upGiven || (solution && task.solvable !== false);
      const showBass = bassGiven || (solution && task.solvable !== false);
      if (four) {
        const v = task.voices ? task.voices[b] : null;
        if (v && showUp) {
          if (task.layout === "chor") {
            groups.push({ stave: st, clef: "violin", pitches: [v[0]], sol: !upGiven, stem: 1, voice: [0] });
            groups.push({ stave: st, clef: "violin", pitches: [v[1]], sol: !upGiven, stem: -1, voice: [1] });
          } else groups.push({ stave: st, clef: "violin", pitches: v.slice(0, 3), sol: !upGiven, voice: [0, 1, 2] });
        }
        if (task.layout === "chor") {
          if (v && showUp) groups.push({ stave: sb, clef: "bass", pitches: [v[2]], sol: !upGiven, stem: 1, voice: [2] });
          if (v && showBass) groups.push({ stave: sb, clef: "bass", pitches: [v[3]], sol: !bassGiven, stem: -1 });
        } else if (v && showBass) {
          groups.push({ stave: sb, clef: "bass", pitches: [v[3]], sol: !bassGiven });
        }
        if (!v && bassGiven && task.bass) groups.push({ stave: sb, clef: "bass", pitches: [task.bass[b]], sol: false });
      } else {
        if (showUp) groups.push({ stave: st, clef: "violin", pitches: task.upper[b], sol: !upGiven });
        if (task.bass && showBass) groups.push({ stave: sb, clef: "bass", pitches: [task.bass[b]], sol: !bassGiven });
      }
      yv[b] = {};
      for (const stave of [st, sb]) {
        const gs = groups.filter((g) => g.stave === stave);
        if (!gs.length) continue;
        const made = gs.map((g) => {
          const sorted = g.pitches.slice().sort((p, q) => M.diatonic(p) - M.diatonic(q));
          const note = new VF.StaveNote({ keys: sorted.map(M.vfKey), duration: "w", clef: M.CLEFS[g.clef].vf,
            ...(g.stem ? { stemDirection: g.stem } : { autoStem: true }) });
          addAccidentals(note, sorted, accFifths);
          note.setStave(stave);
          return { g, note, sorted };
        });
        const voices = made.map((m) => new VF.Voice({ numBeats: 4, beatValue: 4 }).addTickables([m.note]));
        new VF.Formatter().joinVoices(voices).format(voices, 10);
        const first = made[0].note;
        const tc = first.getTickContext();
        tc.setX(tc.getX() + cx - (first.getAbsoluteX() + first.getGlyphWidth() / 2));
        for (const m of made) {
          if (m.note.getTickContext() !== tc) {
            const t2 = m.note.getTickContext();
            t2.setX(t2.getX() + cx - (m.note.getAbsoluteX() + m.note.getGlyphWidth() / 2));
          }
          m.note.setContext(ctx);
          if (m.g.sol) colorize(m.note);
          m.note.draw();
          const ys = m.note.getYs();
          lowest = Math.max(lowest, ...ys);
          (m.g.voice || []).forEach((vi) => {
            const p = task.voices[b][vi];
            yv[b][vi] = { y: ys[m.sorted.indexOf(p)], sol: m.g.sol };
          });
        }
      }
    }
    // Liegende Töne (gleicher Ton in derselben Stimme) in der Lösung gestrichelt verbinden
    if (solution && four && task.voices) {
      for (let b = 0; b + 1 < n; b++) for (let k = 0; k < 3; k++) {
        const a = yv[b][k], c = yv[b + 1][k];
        if (!a || !c || !(a.sol || c.sol)) continue;
        if (M.midi(task.voices[b][k]) !== M.midi(task.voices[b + 1][k])) continue;
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", `M ${xs[b] + 11} ${a.y} L ${xs[b + 1] - 11} ${c.y}`);
        path.setAttribute("stroke", SOL); path.setAttribute("stroke-width", "1.4"); path.setAttribute("stroke-dasharray", "4 3");
        path.setAttribute("fill", "none");
        svg.appendChild(path);
      }
    }
    // Beschriftung unter den Takten: Funktionen/Stufen (bei „bestimmen“ als Antwortlinie), in der Lösung Akkordnamen
    const labelY = Math.max(bottomLine + 30, lowest + 24);
    for (let b = 0; b < n; b++) {
      if (task.mode === "bestimmen") {
        const line = document.createElementNS(ns, "path");
        line.setAttribute("d", `M ${xs[b] - 24} ${labelY + 5} H ${xs[b] + 24}`);
        line.setAttribute("stroke", "#222"); line.setAttribute("stroke-width", "1");
        svg.appendChild(line);
        if (solution) text(xs[b], labelY, task.labels[b], { bold: true, color: SOL });
      } else {
        text(xs[b], labelY, task.labels[b], { bold: true });
      }
      if (solution) text(xs[b], labelY + 19, task.names[b], { size: 13, color: SOL });
    }
    H = labelY + (solution ? 26 : 12);
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.setAttribute("height", Math.round(H * scale));
    svg.style.height = `${Math.round(H * scale)}px`;
    return svg;
  }

  // ---------------------------------------------------------------- Rhythmus-Zeile

  function rhythmNotes(bar, opts) {
    // Ereignisse eines Takts → VexFlow-Noten (Lücken als unsichtbare Platzhalter)
    return bar.map((e, i) => {
      const gap = opts.gaps && opts.gaps.includes(i);
      const dur = e.v + (e.dot ? "d" : "");
      if (gap && !opts.solution) return { vf: new VF.GhostNote({ duration: dur }), gap: true, e };
      const n = new VF.StaveNote({ keys: ["b/4"], duration: dur + (e.rest ? "r" : ""), autoStem: false, stemDirection: 1 });
      if (e.dot) VF.Dot.buildAndAttach([n], { all: true });
      return { vf: n, gap, sol: gap && opts.solution, e };
    });
  }

  // task: Rhythmus-Aufgabe; width: Breite in px
  function rhythmRow(host, task, width, solution, scale) {
    const H = 104;
    const { ctx, svg } = surface(host, width, H, scale);
    const y = 18;
    const stave = new VF.Stave(0, y, width, { leftBar: true, rightBar: true });
    stave.setConfigForLines([0, 1, 2, 3, 4].map((i) => ({ visible: i === 2 })));
    const m = task.meter;
    const showTime = task.gap !== "taktart";
    if (showTime) stave.addTimeSignature(m.id === "2/2" ? "C|" : m.id);
    stave.setEndBarType(VF.BarlineType.END);
    const boxX = 6;
    if (!showTime) stave.setNoteStartX(stave.getX() + 52);
    stave.setContext(ctx).draw();

    const tickables = [];
    const all = []; // {vf, gap, sol, e, bar, idx}
    const beams = [], tuplets = [], ties = [];
    const barNotes = [];
    task.bars.forEach((bar, bi) => {
      const gaps = (task.gaps || []).filter((g) => g.bar === bi).map((g) => g.index);
      const ns = rhythmNotes(bar, { gaps, solution });
      ns.forEach((n, idx) => { tickables.push(n.vf); all.push({ ...n, bar: bi, idx }); });
      // Balken und Triolen nur über sichtbare Noten
      for (const grp of R.beamGroups(bar, m)) {
        let run = [];
        const flush = () => { if (run.length > 1) beams.push(run); run = []; };
        for (const k of grp) {
          if (ns[k].gap && !solution) flush();
          else run.push(ns[k].vf);
        }
        flush();
      }
      for (const grp of R.tripletGroups(bar)) tuplets.push(grp.map((k) => ns[k].vf));
      bar.forEach((e, k) => { if (e.tie && ns[k + 1]) ties.push([ns[k].vf, ns[k + 1].vf]); });
      if (bi < task.bars.length - 1) {
        const bn = new VF.BarNote();
        barNotes.push(bn);
        if (task.gap !== "striche" || solution) tickables.push(bn);
      }
    });
    const voice = new VF.Voice({ numBeats: 4, beatValue: 4 }).setMode(VF.Voice.Mode.SOFT);
    voice.addTickables(tickables);
    const beamObjs = beams.map((ns) => new VF.Beam(ns));
    const tupletObjs = tuplets.map((ns) => new VF.Tuplet(ns, { numNotes: 3, notesOccupied: 2, ratioed: false }));
    // Lücken bekommen ein Kästchen mit festem Abstand zu den Nachbarn: erst enger setzen,
    // dann alles hinter einer Lücke so weit aufschieben, dass nichts das Kästchen berührt.
    const GAP_W = 40, PAD = 10;
    const gapSet = new Set(all.filter((a) => a.gap && !solution).map((a) => a.vf));
    const info = new Map(all.map((a) => [a.vf, a]));
    const beamed = new Set(beams.flat());
    const limit = stave.getX() + stave.getWidth() - 16; // Abstand zum Schlussstrich
    const area = stave.getNoteEndX() - stave.getNoteStartX() - 10;
    new VF.Formatter().joinVoices([voice]).format([voice], Math.max(80, area - (GAP_W + 2 * PAD) * gapSet.size));
    const rightOf = (tk) => {
      const x = tk.getAbsoluteX();
      if (tk instanceof VF.BarNote) return x + 2;
      const a = info.get(tk);
      let w = typeof tk.getGlyphWidth === "function" ? tk.getGlyphWidth() || 12 : 12;
      if (a && a.e.dot) w += 7;
      if (a && !a.e.rest && (a.e.v === "8" || a.e.v === "16") && !beamed.has(tk)) w += 9; // Fähnchen
      return x + w;
    };
    tickables.forEach((tk) => tk.setStave(stave)); // sonst fehlt getAbsoluteX() der Anfang des Systems
    const boxes = [];
    let shift = 0, minNext = null;
    tickables.forEach((tk, i) => {
      const tc = tk.getTickContext();
      const orig = tc.getX();
      tc.setX(orig + shift);
      if (minNext != null && !gapSet.has(tk)) {
        const left = tk.getAbsoluteX() - (tk instanceof VF.BarNote ? 2 : 0);
        if (left < minNext) { const d = minNext - left; tc.setX(tc.getX() + d); shift += d; }
        minNext = null;
      }
      if (!gapSet.has(tk)) return;
      const prev = tickables[i - 1];
      const x0 = prev ? rightOf(prev) + PAD : stave.getNoteStartX() + 6;
      const next = tickables[i + 1];
      // natürlicher Platz bis zum nächsten Zeichen (vom Formatter je nach Dauer vergeben)
      const nextLeft = next ? next.getTickContext().getX() + shift + (next.getAbsoluteX() - next.getTickContext().getX()) : null;
      let w = next ? Math.max(GAP_W, nextLeft - PAD - x0) : Math.max(GAP_W, Math.min(limit, stave.getNoteEndX()) - x0);
      if (!next) w = Math.min(w, 110, limit - x0); // am Zeilenende nicht bis zum Schlussstrich ziehen
      boxes.push([x0, w]);
      minNext = x0 + w + PAD;
    });
    // Lösungen (fehlende Noten, Taktstriche) rot
    for (const t of tickables) {
      t.setStave(stave);
      t.setContext(ctx);
      const isSol = all.some((a) => a.vf === t && a.sol) || (task.gap === "striche" && solution && barNotes.includes(t));
      if (t instanceof VF.GhostNote) continue;
      if (isSol) colorize(t);
      t.draw();
    }
    beamObjs.forEach((b) => b.setContext(ctx).draw());
    tupletObjs.forEach((tp) => tp.setContext(ctx).draw());
    for (const [a, b] of ties) {
      new VF.StaveTie({ firstNote: a, lastNote: b, firstIndexes: [0], lastIndexes: [0] }).setContext(ctx).draw();
    }
    const ns = "http://www.w3.org/2000/svg";
    const rect = (x, yy, w, h) => {
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", x); r.setAttribute("y", yy); r.setAttribute("width", w); r.setAttribute("height", h);
      r.setAttribute("rx", 3); r.setAttribute("fill", "none"); r.setAttribute("stroke", "#222"); r.setAttribute("stroke-width", "1.2");
      svg.appendChild(r);
    };
    const lineY = stave.getYForLine(2);
    // Kästchen für fehlende Werte
    for (const [x0, w] of boxes) rect(x0, lineY - 30, w, 52);
    // Kästchen für die Taktart
    if (!showTime) {
      rect(boxX, lineY - 26, 34, 52);
      if (solution) {
        const [num, den] = m.id.split("/");
        for (const [txt, yy] of [[num, lineY - 3], [den, lineY + 19]]) {
          const t = document.createElementNS(ns, "text");
          t.setAttribute("x", boxX + 17); t.setAttribute("y", yy); t.setAttribute("text-anchor", "middle");
          t.setAttribute("font-size", "20"); t.setAttribute("font-weight", "700"); t.setAttribute("fill", SOL);
          t.setAttribute("font-family", "Academico, serif");
          t.textContent = txt;
          svg.appendChild(t);
        }
      }
    }
    return svg;
  }

  // Ein einzelner Notenwert als kleines Bild (für die Auswahl)
  function valueGlyph(host, e, scale) {
    const w = 46, h = 78;
    const { ctx, svg } = surface(host, w, h, scale);
    const stave = new VF.Stave(0, 4, w, { leftBar: false, rightBar: false });
    stave.setConfigForLines([0, 1, 2, 3, 4].map(() => ({ visible: false })));
    stave.setContext(ctx).draw();
    const dur = e.v + (e.dot ? "d" : "");
    const n = new VF.StaveNote({ keys: ["b/4"], duration: dur + (e.rest ? "r" : ""), autoStem: false, stemDirection: 1 });
    if (e.dot) VF.Dot.buildAndAttach([n], { all: true });
    n.setStave(stave);
    const voice = new VF.Voice({ numBeats: 4, beatValue: 4 }).setMode(VF.Voice.Mode.SOFT).addTickables([n]);
    new VF.Formatter().joinVoices([voice]).format([voice], 10);
    const tc = n.getTickContext();
    tc.setX(tc.getX() + (w - 16) / 2 - n.getAbsoluteX());
    n.setContext(ctx).draw();
    return svg;
  }

  // ---------------------------------------------------------------- Bausteine → Zeilen

  const PER_ROW = { noten: 6, intervalle: 4, akkorde: 4 };

  function cellLabel(task, solution, n) {
    // Unter der Zelle: Nummer und Antwortlinie (mit Lösung) bzw. Vorgabe
    const sol = (t) => `<span class="sol">${esc(t)}</span>`;
    const num = n ? `<span class="num">${esc(n)}</span>` : "";
    if (task.mode === "lesen" || task.mode === "bestimmen") {
      return `<div class="answer-row">${num}<div class="answer">${solution ? sol(task.answer) : "&nbsp;"}</div></div>`;
    }
    let extra = "";
    if (solution && task.anyOctave) extra = `<div class="hint-small sol-note">auch in anderer Oktave richtig</div>`;
    if (solution && task.type === "akkorde" && task.answerDetail && task.prompt !== task.answerDetail) extra = `<div class="hint-small">${sol(task.answerDetail)}</div>`;
    return `<div class="answer-row">${num}<div class="prompt">${esc(task.prompt)}</div></div>${extra}`;
  }

  function staffRows(block, tasks, opts) {
    const per = block.type === "akkorde" && tasks.some((t) => t.answer.length > 22 || t.prompt.length > 22) ? 3 : PER_ROW[block.type];
    const width = Math.floor(CONTENT_W / per);
    const rows = [];
    const withKeys = tasks.some((t) => t.keyName);
    for (let r = 0; r < tasks.length; r += per) {
      const row = el("div", "cells");
      let prevClef = null;
      tasks.slice(r, r + per).forEach((task, j) => {
        const n = r + j;
        const cell = el("div", "cell");
        cell.style.width = `${width}px`;
        cell.dataset.block = opts.blockIndex;
        cell.dataset.task = opts.ids[n]; // Nummer der Aufgabe (für Tauschen und Verschieben)
        cell.dataset.pos = n;
        if (withKeys) cell.appendChild(el("div", "cell-head", task.keyName ? `<span class="key">${esc(task.keyName)}</span>` : ""));
        const host = el("div", "staff");
        cell.appendChild(host);
        const inKey = !!task.key;
        const showClef = inKey || task.clef !== prevClef;
        prevClef = task.clef;
        const items = [];
        const show = (sol) => !sol || opts.solution;
        if (task.type === "noten") {
          if (task.mode === "lesen") items.push({ pitches: task.notes });
          else if (opts.solution) items.push({ pitches: task.notes, sol: true });
        } else if (task.type === "intervalle") {
          items.push({ pitches: [task.notes[0]] });
          if (task.mode === "bestimmen") items.push({ pitches: [task.notes[1]] });
          else if (show(true)) items.push({ pitches: [task.notes[1]], sol: true });
        } else if (task.type === "akkorde") {
          if (task.mode === "bestimmen") items.push({ pitches: task.notes });
          else if (opts.solution) items.push({ pitches: task.notes, sol: true });
        }
        const harmonic = task.type === "akkorde" || (task.type === "intervalle" && task.harmonic);
        staffCell(host, {
          width, clef: task.clef, showClef, fifths: inKey ? task.key.fifths : null, showKey: inKey,
          items, harmonic, endBar: j === Math.min(per, tasks.length - r) - 1 && false,
        }, opts.scale);
        cell.insertAdjacentHTML("beforeend", cellLabel(task, opts.solution, K.taskLabel(opts.numbering, n)));
        row.appendChild(cell);
      });
      rows.push(row);
    }
    return rows;
  }

  function rhythmRows(block, tasks, opts) {
    return tasks.map((task, n) => {
      const row = el("div", "rhythm-row");
      row.dataset.block = opts.blockIndex;
      row.dataset.task = opts.ids[n];
      row.dataset.pos = n;
      const what = { fuellen: "Ergänze", striche: "Taktstriche", taktart: "Taktart" }[task.gap];
      const grouping = task.meter.grouping && (task.meter.id === "7/8" || task.meter.id === "5/4") ? ` · Gruppierung ${task.meter.grouping}` : "";
      let note = "";
      if (task.gap === "fuellen" && task.restHint) {
        note = task.gaps.map((g) => (task.bars[g.bar][g.index].rest ? "Pause" : "Note")).join(", ");
        note = ` · gesucht: ${note}`;
      }
      const label = K.taskLabel(opts.numbering, n);
      row.appendChild(el("div", "rhythm-head", `${label ? `<span class="num">${esc(label)}</span>` : ""}<span class="what">${esc(what)}${esc(grouping)}${esc(note)}</span>`));
      const host = el("div", "staff");
      row.appendChild(host);
      rhythmRow(host, task, CONTENT_W - 4, opts.solution, opts.scale);
      if (task.choices) {
        const ch = el("div", "choices");
        task.choices.forEach((c, i) => {
          const box = el("div", "choice");
          box.appendChild(el("span", "choice-letter", String.fromCharCode(97 + i) + ")"));
          const g = el("div", "choice-glyph");
          valueGlyph(g, c, opts.scale * 0.8);
          box.appendChild(g);
          if (opts.solution && task.gaps.some((gp) => { const e = task.bars[gp.bar][gp.index]; return e.t === c.t && e.rest === c.rest; })) box.classList.add("choice-right");
          ch.appendChild(box);
        });
        row.appendChild(ch);
      }
      if (opts.solution && task.gap !== "striche") row.appendChild(el("div", "answer-inline", `<span class="sol">${esc(task.answer)}</span>`));
      return row;
    });
  }

  function scaleRows(block, tasks, opts) {
    return tasks.map((task, n) => {
      const row = el("div", "scale-row");
      row.dataset.block = opts.blockIndex;
      row.dataset.task = opts.ids[n];
      row.dataset.pos = n;
      const label = K.taskLabel(opts.numbering, n);
      row.appendChild(el("div", "scale-head", `${label ? `<span class="num">${esc(label)}</span>` : ""}`
        + (task.mode === "schreiben" ? `<span class="prompt-inline">${esc(task.prompt)}</span>` : "")));
      const host = el("div", "staff");
      row.appendChild(host);
      scaleRow(host, task, CONTENT_W - 4, opts.solution, opts.scale);
      if (task.mode === "bestimmen") {
        row.appendChild(el("div", "scale-answer", `<span>Tonleiter:</span><div class="answer">${opts.solution ? `<span class="sol">${esc(task.answer)}</span>` : "&nbsp;"}</div>`));
      }
      return row;
    });
  }

  function cadenceRows(block, tasks, opts) {
    return tasks.map((task, n) => {
      const row = el("div", "scale-row cadence-row");
      row.dataset.block = opts.blockIndex;
      row.dataset.task = opts.ids[n];
      row.dataset.pos = n;
      const label = K.taskLabel(opts.numbering, n);
      row.appendChild(el("div", "scale-head", `${label ? `<span class="num">${esc(label)}</span>` : ""}<span class="prompt-inline">${esc(task.prompt)}</span>`));
      const host = el("div", "staff");
      row.appendChild(host);
      cadenceRow(host, task, CONTENT_W - 4, opts.solution, opts.scale);
      if (opts.solution && task.solvable === false) row.appendChild(el("div", "cadence-note sol", "Lösung durch die Lehrkraft"));
      else if (opts.solution && task.hint) row.appendChild(el("div", "cadence-note hint-small sol-note", esc(task.hint)));
      return row;
    });
  }

  // ---------------------------------------------------------------- Blatt

  function blockElements(sheet, block, bi, opts) {
    const tasks = K.generateBlock(sheet, block, opts.group, { style: opts.style, chordNames: opts.chordNames });
    const num = K.numbering(sheet);
    const label = K.blockLabel(num, bi);
    const bnum = label ? `<span class="bnum ${num.blocks === "kreis" ? "" : "bnum-plain"}">${esc(label)}</span>` : "";
    const head = el("div", "block-head", `<h2>${bnum}${esc(K.blockTitle(block))}</h2><p>${esc(K.blockInstruction(block))}</p>`);
    // Reihenfolge auf dem Blatt; Nummern nach Position, data-task bleibt die Nummer der Aufgabe
    const ids = K.taskOrder(block).filter((i) => i < tasks.length);
    const shown = ids.map((i) => tasks[i]);
    const o2 = { ...opts, blockIndex: bi, ids, numbering: num };
    const jazz = K.TYPES[block.type].normalize(block.opts || {}).font === "jazz";
    const fontsBefore = VF.getFonts();
    if (jazz) VF.setFonts("Petaluma", "Petaluma Script");
    let rows;
    try {
      rows = block.type === "rhythmus" ? rhythmRows(block, shown, o2)
        : block.type === "tonleitern" ? scaleRows(block, shown, o2)
          : block.type === "kadenzen" ? cadenceRows(block, shown, o2) : staffRows(block, shown, o2);
    } finally {
      if (jazz) VF.setFonts(...fontsBefore);
    }
    // Akkordsymbole in der Jazz-Schrift
    if (jazz && block.type === "akkorde" && K.TYPES.akkorde.normalize(block.opts).naming === "symbol") rows.forEach((r) => r.classList.add("jazz-text"));
    return { head, rows, tasks };
  }

  function header(sheet, opts) {
    const h = sheet.header || {};
    const fields = [];
    if (h.name !== false) fields.push(`<span class="field f-name">Name:</span>`);
    if (h.klasse !== false) fields.push(sheet.klasse ? `<span class="field f-klasse filled">Klasse: <b>${esc(sheet.klasse)}</b></span>` : `<span class="field f-klasse">Klasse:</span>`);
    if (h.datum !== false) fields.push(`<span class="field f-datum">Datum:</span>`);
    const right = [];
    if (opts.settings && opts.settings.header_school) right.push(esc(opts.settings.header_school));
    if (opts.groups > 1) right.push(`<b>Gruppe ${esc(opts.group)}</b>`);
    if (opts.solution) right.push(`<b class="sol">Lösung</b>`);
    return el("header", "sheet-header", `
      <div class="hrow"><h1>${esc(sheet.title || "Arbeitsblatt")}</h1><div class="hright">${right.join(" · ")}</div></div>
      ${fields.length ? `<div class="fields">${fields.join("")}</div>` : ""}`);
  }

  function newPage(container, opts) {
    const page = el("div", "page");
    page.style.setProperty("--sheet-font", FONTS[(opts.settings && opts.settings.font_body) || DEFAULT_FONT] || FONTS[DEFAULT_FONT]);
    const content = el("div", "page-content");
    page.appendChild(content);
    const foot = el("footer", "page-foot");
    page.appendChild(foot);
    container.appendChild(page);
    return { page, content, foot };
  }

  // Setzt das Blatt in container (leert ihn vorher). Gibt die Anzahl der Seiten zurück.
  async function render(container, sheet, options) {
    const o = Object.assign({ group: "A", solution: false, settings: {}, code: "" }, options || {});
    await fontsReady(o.settings);
    const settings = o.settings || {};
    const opts = {
      group: o.group, solution: o.solution, settings, groups: Math.max(1, Number(sheet.groups) || 1),
      style: sheet.octaveStyle != null ? sheet.octaveStyle : settings.octave_style || "",
      chordNames: sheet.chordNames != null ? sheet.chordNames : settings.chord_names || "",
      scale: Math.min(1.5, Math.max(0.7, (Number(settings.staff_size) || 100) / 100)),
    };
    container.innerHTML = "";
    const pages = [];
    let cur = newPage(container, opts);
    pages.push(cur);
    const fits = () => cur.content.scrollHeight <= cur.content.clientHeight + 1;
    const place = (node) => {
      cur.content.appendChild(node);
      if (fits() || cur.content.children.length === 1) return;
      cur.content.removeChild(node);
      cur = newPage(container, opts);
      pages.push(cur);
      cur.content.appendChild(node);
    };
    place(header(sheet, opts));
    const errors = [];
    (sheet.blocks || []).forEach((block, bi) => {
      let parts;
      try {
        parts = blockElements(sheet, block, bi, opts);
      } catch (e) {
        errors.push(e.message);
        const err = el("div", "block-error", `<b>${bi + 1}. ${esc(K.blockTitle(block))}:</b> ${esc(e.message)}`);
        err.dataset.block = bi;
        place(err);
        return;
      }
      const block1 = el("section", "block");
      block1.dataset.block = bi;
      block1.appendChild(parts.head);
      if (parts.rows[0]) block1.appendChild(parts.rows[0]);
      place(block1); // Überschrift nie allein am Seitenende
      parts.rows.slice(1).forEach((row) => {
        const wrap = el("section", "block block-cont");
        wrap.dataset.block = bi;
        wrap.appendChild(row);
        place(wrap);
      });
    });
    pages.forEach((p, i) => {
      p.foot.innerHTML = `<span>Theorie-Werkstatt</span><span class="code">${o.code ? `Blattcode: ${esc(o.code)}` : ""}</span>`
        + `<span>${pages.length > 1 ? `Seite ${i + 1} von ${pages.length}` : ""}</span>`;
    });
    return { pages: pages.length, errors };
  }

  // Ein Baustein allein (für den Bildexport): Element mit fester Breite
  async function renderBlock(container, sheet, blockIndex, options) {
    const o = Object.assign({ group: "A", solution: false, settings: {} }, options || {});
    await fontsReady(o.settings);
    const settings = o.settings || {};
    const opts = {
      group: o.group, solution: o.solution, settings, groups: 1,
      style: sheet.octaveStyle != null ? sheet.octaveStyle : settings.octave_style || "",
      chordNames: sheet.chordNames != null ? sheet.chordNames : settings.chord_names || "",
      scale: Math.min(1.5, Math.max(0.7, (Number(settings.staff_size) || 100) / 100)),
    };
    const block = sheet.blocks[blockIndex];
    const parts = blockElements(sheet, block, blockIndex, opts);
    container.innerHTML = "";
    const wrap = el("div", "export-block page-like");
    wrap.style.setProperty("--sheet-font", FONTS[settings.font_body || DEFAULT_FONT] || FONTS[DEFAULT_FONT]);
    if (o.withHeading !== false) wrap.appendChild(parts.head);
    parts.rows.forEach((r) => wrap.appendChild(r));
    container.appendChild(wrap);
    return wrap;
  }

  root.Sheet = { render, renderBlock, fontsReady, FONTS, DEFAULT_FONT, CONTENT_W, SOL, esc, PAGE_W, PAGE_H, MARGIN };
})(window);
