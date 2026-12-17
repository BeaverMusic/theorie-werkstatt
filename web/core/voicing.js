/* Kadenzen: Funktionen, Akkorde und vierstimmiger Satz mit Stimmführungsregeln.

   Akkorde stehen immer in Grundstellung (Bass = Grundton). Der Satz entsteht durch eine Suche
   über alle erlaubten Lagen der Akkorde: verboten sind Quint- und Oktavparallelen (auch in
   Gegenbewegung), verdeckte Quinten und Oktaven zwischen den Außenstimmen bei Sprung im Sopran,
   Stimmkreuzungen, übermäßige Schritte, ein Leitton, der nicht zum Grundton steigt, und eine
   Septime, die nicht schrittweise abwärts geht. Unter den erlaubten Sätzen gewinnt der mit den
   kürzesten Wegen; gemeinsame Töne bleiben liegen.

   Nur Funktionen mit eindeutigen Regeln werden gesetzt (T, S, D, D⁷, Sp, Tp). Für andere
   (z. B. DD) gibt realize() null zurück: Die Lösung trägt dann die Lehrkraft ein. */
(function (root) {
  "use strict";

  const M = root.TW.theory;
  const { P } = M;

  // fn: Funktion; deg: Stufe; seventh: Septakkord; dur: nur in Dur; safe: Satz mit sicheren Regeln
  const FUNCS = {
    T: { deg: 1, safe: true },
    S: { deg: 4, safe: true },
    D: { deg: 5, safe: true },
    D7: { deg: 5, seventh: true, safe: true },
    Sp: { deg: 2, dur: true, safe: true },
    Tp: { deg: 6, dur: true, safe: true },
    DD: { deg: 2, safe: false },
  };

  // Kadenzen: id → Funktionen. dur: nur in Dur; d7: D vor T darf D⁷ werden
  const PROGRESSIONS = {
    grund: { label: "T – S – D – T (Grundkadenz)", fns: ["T", "S", "D", "T"] },
    authentisch: { label: "T – D – T", fns: ["T", "D", "T"] },
    plagal: { label: "T – S – T", fns: ["T", "S", "T"] },
    erweitert: { label: "T – S – T – D – T", fns: ["T", "S", "T", "D", "T"] },
    sp: { label: "T – Sp – D – T (nur Dur)", fns: ["T", "Sp", "D", "T"], dur: true },
    trug: { label: "T – S – D – Tp (Trugschluss, nur Dur)", fns: ["T", "S", "D", "Tp"], dur: true },
    dd: { label: "T – S – DD – D – T (vierstimmig: Lösung durch die Lehrkraft)", fns: ["T", "S", "DD", "D", "T"] },
  };

  const same = (a, b) => a.step === b.step && a.alter === b.alter;

  // Akkord einer Funktion in einer Tonart: { fn, deg, root, tones: [Grundton, Terz, Quinte, (Septime)], type }
  // Moll: harmonisches Moll, also Dur-Dominante mit Leitton.
  function chordOf(key, fn) {
    const f = FUNCS[fn];
    if (!f) throw new Error(`Unbekannte Funktion: ${fn}`);
    let notes, type;
    if (fn === "DD") {
      const d = M.degreeChord(key, 5, false, "harmonisch").notes[0];
      const r = M.transpose(P(d.step, d.alter, 4), 5, "r", 1);
      notes = M.chordNotes(P(r.step, r.alter, 4), "dur", 0);
      type = "dur";
    } else {
      const c = M.degreeChord(key, f.deg, !!f.seventh, "harmonisch");
      notes = c.notes;
      type = c.type;
    }
    return { fn, deg: f.deg, root: notes[0], tones: notes.map((n) => P(n.step, n.alter, 0)), type, safe: f.safe };
  }

  // Beschriftung: Funktion (T, s, D⁷ …) oder Stufe (I, iv, V⁷ …)
  function label(chord, minor, style) {
    if (style === "stufen") {
      if (chord.fn === "DD") return "V/V";
      if (chord.fn === "D7") return "V⁷";
      return M.romanNumeral(chord.deg, chord.type, true);
    }
    const base = { D7: "D⁷" }[chord.fn] || chord.fn;
    if (minor && (chord.fn === "T" || chord.fn === "S")) return base.toLowerCase();
    return base;
  }

  // ---------------------------------------------------------------- Satz

  // Tonbereiche (MIDI) je Stimme: Sopran, Alt, Tenor, Bass
  const RANGES = {
    klavier: [[55, 81], [55, 81], [55, 81], [40, 57]], // rechte Hand g – a'', Bass E – a
    chor: [[60, 79], [55, 74], [48, 69], [40, 62]], // S c'–g'', A g–d'', T c–a', B E–d'
  };
  const CENTER = { klavier: 71, chor: 70 };

  // Welche Akkordtöne die drei Oberstimmen haben (Bass: Grundton). r Grundton, t Terz, f Quinte, s Septime
  function upperRoles(chords, i, opts) {
    const c = chords[i], prev = chords[i - 1];
    if (c.fn === "D7") return opts.d7form === "unvollstaendig" ? ["r", "t", "s"] : ["t", "f", "s"];
    if (c.fn === "Sp" && opts.spDouble === "terz") return ["t", "t", "f"];
    if (c.fn === "Tp" && prev && (prev.fn === "D" || prev.fn === "D7")) return ["t", "t", "f"]; // Trugschluss: Terz verdoppelt
    if (c.fn === "T" && prev && prev.fn === "D7" && opts.d7form !== "unvollstaendig") return ["r", "r", "t"];
    return ["r", "t", "f"];
  }
  const ROLE_IDX = { r: 0, t: 1, f: 2, s: 3 };

  // Alle Töne eines Akkordtons im Bereich
  function pitchesIn(tone, [lo, hi]) {
    const out = [];
    for (let oct = 1; oct <= 6; oct++) {
      const p = P(tone.step, tone.alter, oct);
      const m = M.midi(p);
      if (m >= lo && m <= hi) out.push(p);
    }
    return out;
  }

  // Alle erlaubten Klänge eines Akkords: [S, A, T, B] (Tonhöhen), aufsteigend sortierte Rollen geprüft
  function candidates(chords, i, opts) {
    const c = chords[i];
    const R = RANGES[opts.layout] || RANGES.klavier;
    const roles = upperRoles(chords, i, opts).slice().sort();
    const tonesFor = (k) => {
      const out = [];
      for (const role of ["r", "t", "f", "s"]) {
        const tone = c.tones[ROLE_IDX[role]];
        if (!tone || !roles.includes(role)) continue;
        for (const p of pitchesIn(tone, R[k])) out.push({ p, role });
      }
      return out.sort((a, b) => M.midi(a.p) - M.midi(b.p));
    };
    const sop = tonesFor(0), alt = tonesFor(1), ten = tonesFor(2);
    const bass = pitchesIn(c.tones[0], R[3]);
    const out = [];
    for (const s of sop) for (const a of alt) for (const t of ten) {
      const ms = M.midi(s.p), ma = M.midi(a.p), mt = M.midi(t.p);
      if (!(ms > ma && ma > mt)) continue;
      if ([s.role, a.role, t.role].sort().join() !== roles.join()) continue;
      if (!spacingOk(ms, ma, mt, opts)) continue;
      for (const b of bass) {
        if (M.midi(b) >= mt) continue;
        if (opts.layout === "chor" && mt - M.midi(b) > 19) continue;
        out.push({ v: [s.p, a.p, t.p, b], roles: [s.role, a.role, t.role, "r"] });
      }
    }
    return out;
  }

  function spacingOk(ms, ma, mt, opts) {
    if (opts.layout === "chor") {
      if (ms - ma > 12 || ma - mt > 12) return false;
      return opts.spacing === "weit" ? ms - mt > 12 : ms - mt <= 12;
    }
    return ms - mt <= 12; // Klaviersatz: rechte Hand in enger Lage
  }

  const isPerfect = (semis) => semis % 12 === 0 || semis % 12 === 7;

  // Fehler beim Übergang von Klang a (Akkord ca) zu Klang b (Akkord cb). Leere Liste = erlaubt.
  function transitionErrors(ca, a, cb, b) {
    const errs = [];
    const ma = a.v.map(M.midi), mb = b.v.map(M.midi);
    const NAMES = ["Sopran", "Alt", "Tenor", "Bass"];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const before = ma[i] - ma[j], after = mb[i] - mb[j];
      const moved = ma[i] !== mb[i] && ma[j] !== mb[j];
      if (moved && isPerfect(before) && isPerfect(after) && before % 12 === after % 12) {
        errs.push(`${before % 12 === 0 ? "Oktav" : "Quint"}parallele ${NAMES[i]}/${NAMES[j]}`);
      }
    }
    // verdeckte Quinten/Oktaven zwischen Sopran und Bass, wenn der Sopran springt
    const ds = mb[0] - ma[0], db = mb[3] - ma[3];
    if (ds && db && Math.sign(ds) === Math.sign(db) && isPerfect(mb[0] - mb[3]) && Math.abs(ds) > 2) {
      errs.push("verdeckte Parallele in den Außenstimmen");
    }
    for (let k = 0; k < 4; k++) {
      const step = M.diatonic(b.v[k]) - M.diatonic(a.v[k]);
      const semis = mb[k] - ma[k];
      if (Math.abs(step) === 1 && Math.abs(semis) === 3) errs.push(`übermäßige Sekunde im ${NAMES[k]}`);
      if (Math.abs(semis) === 6) errs.push(`Tritonus-Sprung im ${NAMES[k]}`);
      if (Math.abs(semis) > (k === 3 ? 7 : 7)) errs.push(`zu großer Sprung im ${NAMES[k]}`);
    }
    const dom = ca.fn === "D" || ca.fn === "D7";
    const toTonic = cb.fn === "T" || cb.fn === "Tp";
    for (let k = 0; k < 3; k++) {
      // Leitton (Terz der Dominante) steigt zum Grundton der Tonika
      if (dom && toTonic && a.roles[k] === "t" && mb[k] - ma[k] !== 1) errs.push(`Leitton im ${NAMES[k]} nicht aufgelöst`);
      // Septime abwärts in einem Schritt
      if (ca.fn === "D7" && a.roles[k] === "s") {
        const d = ma[k] - mb[k];
        if (d !== 1 && d !== 2) errs.push(`Septime im ${NAMES[k]} nicht abwärts aufgelöst`);
      }
    }
    return errs;
  }

  // Bewertung eines Übergangs: kurze Wege, liegende gemeinsame Töne
  function cost(ca, a, cb, b) {
    let c = 0;
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(M.midi(b.v[k]) - M.midi(a.v[k]));
      c += d;
      if (d && cb.tones.some((t) => same(t, a.v[k]))) c += 6; // gemeinsamer Ton nicht liegen gelassen
    }
    c += 0.5 * Math.abs(M.midi(b.v[3]) - M.midi(a.v[3]));
    return c;
  }

  const LAGE_ROLE = { oktav: "r", terz: "t", quint: "f" };

  // Setzt die Kadenz vierstimmig. opts: { layout: klavier|chor, spacing: eng|weit, lage: oktav|terz|quint,
  // d7form: vollstaendig|unvollstaendig, spDouble: grundton|terz }.
  // Gibt { voices: [[S, A, T, B] …], roles } zurück, oder null (keine sicheren Regeln / kein Satz möglich).
  function realize(chords, opts) {
    if (chords.some((c) => !c.safe)) return null;
    const layers = chords.map((_, i) => candidates(chords, i, opts));
    const center = CENTER[opts.layout] || 71;
    const want = LAGE_ROLE[opts.lage];
    let prev = layers[0].map((cand) => {
      if (want && cand.roles[0] !== want) return null;
      let startCost = 0.3 * Math.abs(M.midi(cand.v[0]) - center) + 0.2 * Math.abs(M.midi(cand.v[3]) - 48);
      if (opts.layout === "chor") startCost += 0.3 * Math.abs(M.midi(cand.v[2]) - 57); // Tenor um a, wenig Hilfslinien
      return { cost: startCost, path: [cand] };
    });
    for (let i = 1; i < chords.length; i++) {
      prev = layers[i].map((cand) => {
        let best = null;
        prev.forEach((p) => {
          if (!p) return;
          const last = p.path[p.path.length - 1];
          if (transitionErrors(chords[i - 1], last, chords[i], cand).length) return;
          const c = p.cost + cost(chords[i - 1], last, chords[i], cand);
          if (!best || c < best.cost - 1e-9) best = { cost: c, path: [...p.path, cand] };
        });
        return best;
      });
    }
    let best = null;
    for (const p of prev) if (p && (!best || p.cost < best.cost - 1e-9)) best = p;
    if (!best) return null;
    return { voices: best.path.map((c) => c.v), roles: best.path.map((c) => c.roles) };
  }

  // Prüft einen fertigen Satz (für Tests): Liste der Regelverstöße
  function check(chords, result, opts) {
    const errs = [];
    const R = RANGES[opts.layout] || RANGES.klavier;
    result.voices.forEach((v, i) => {
      const m = v.map(M.midi);
      if (!(m[0] > m[1] && m[1] > m[2] && m[2] > m[3])) errs.push(`Akkord ${i + 1}: Stimmen gekreuzt`);
      m.forEach((x, k) => { if (x < R[k][0] || x > R[k][1]) errs.push(`Akkord ${i + 1}: Stimme ${k + 1} außerhalb des Bereichs`); });
      if (!spacingOk(m[0], m[1], m[2], opts)) errs.push(`Akkord ${i + 1}: Abstände`);
      if (!same(v[3], chords[i].tones[0])) errs.push(`Akkord ${i + 1}: Bass ist nicht der Grundton`);
      const roles = upperRoles(chords, i, opts).slice().sort().join();
      const have = v.slice(0, 3).map((p) => {
        const idx = chords[i].tones.findIndex((t) => same(t, p));
        return idx < 0 ? "?" : "rtfs"[idx];
      }).sort().join();
      if (have !== roles) errs.push(`Akkord ${i + 1}: falsche Töne oder Verdopplung (${have} statt ${roles})`);
      if (i > 0) {
        const a = { v: result.voices[i - 1], roles: result.roles[i - 1] }, b = { v, roles: result.roles[i] };
        errs.push(...transitionErrors(chords[i - 1], a, chords[i], b).map((e) => `Akkord ${i} → ${i + 1}: ${e}`));
      }
    });
    if (opts.lage && LAGE_ROLE[opts.lage] && result.roles[0][0] !== LAGE_ROLE[opts.lage]) errs.push("falsche Lage am Anfang");
    return errs;
  }

  // Dreiklänge ohne Stimmführung: Grundton in der eingestrichenen Oktave, Terzen darübergeschichtet
  function stacked(chord) {
    const r = P(chord.root.step, chord.root.alter, 4);
    const type = chord.type || "dur";
    return M.chordNotes(r, type, 0);
  }
  // Bass (Grundtöne) mit kleinen Schritten
  function bassLine(chords) {
    let last = null;
    return chords.map((c) => {
      const opts = pitchesIn(c.tones[0], RANGES.klavier[3]);
      const target = last == null ? 47 : last;
      const p = opts.reduce((best, q) => (Math.abs(M.midi(q) - target) < Math.abs(M.midi(best) - target) ? q : best), opts[0]);
      last = M.midi(p);
      return p;
    });
  }

  root.TW = root.TW || {};
  root.TW.voicing = { FUNCS, PROGRESSIONS, chordOf, label, realize, check, stacked, bassLine, upperRoles };
})(typeof window !== "undefined" ? window : globalThis);
