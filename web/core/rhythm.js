/* Rhythmus: Notenwerte, Taktarten und musikalisch sinnvolle Rhythmus-Bausteine.

   Dauern in Ticks: Ganze = 96, Halbe = 48, Viertel = 24, Achtel = 12, Sechzehntel = 6,
   Triolen-Achtel = 8. Ein Ereignis (Note oder Pause) ist
     { t: Dauer in Ticks, v: Grundwert "w" | "h" | "q" | "8" | "16", dot: 0 | 1,
       rest: bool, tie: bool (an die nächste Note gebunden), trip: bool (Teil einer Triole) }
   Ein Takt ist eine Liste von Ereignissen. */
(function (root) {
  "use strict";

  const BASE = { w: 96, h: 48, q: 24, 8: 12, 16: 6 };
  const NOTE_NAMES = { w: "Ganze", h: "Halbe", q: "Viertel", 8: "Achtel", 16: "Sechzehntel" };

  // ---------------------------------------------------------------- Taktarten

  // pulses: Zählzeiten in Ticks; groups: Zählzeiten je Gruppe (Bausteine über mehrere
  // Zählzeiten dürfen keine Gruppengrenze überschreiten, außer Synkopen)
  const METERS = {
    "2/4": { num: 2, den: 4, pulses: [24, 24], groups: [2] },
    "3/4": { num: 3, den: 4, pulses: [24, 24, 24], groups: [3] },
    "4/4": { num: 4, den: 4, pulses: [24, 24, 24, 24], groups: [2, 2] },
    "2/2": { num: 2, den: 2, pulses: [48, 48], groups: [2], label: "2/2 (alla breve)" },
    "3/8": { num: 3, den: 8, pulses: [36], groups: [1], compound: true },
    "6/8": { num: 6, den: 8, pulses: [36, 36], groups: [2], compound: true },
    "9/8": { num: 9, den: 8, pulses: [36, 36, 36], groups: [3], compound: true },
    "12/8": { num: 12, den: 8, pulses: [36, 36, 36, 36], groups: [2, 2], compound: true },
    "5/4": { num: 5, den: 4, pulses: [24, 24, 24, 24, 24], groups: [3, 2] },
    "7/8": { num: 7, den: 8, pulses: [24, 24, 36], groups: [3] },
  };
  const METER_IDS = Object.keys(METERS);

  // Taktart mit Gruppierung (5/4: "3+2" oder "2+3"; 7/8: "2+2+3", "2+3+2", "3+2+2")
  function meter(id, grouping) {
    const m = METERS[id];
    if (!m) throw new Error(`Unbekannte Taktart: ${id}`);
    const out = { id, ...m, bar: m.num * (96 / m.den), grouping: "" };
    if (id === "5/4" && grouping === "2+3") { out.groups = [2, 3]; out.grouping = "2+3"; }
    else if (id === "5/4") out.grouping = "3+2";
    if (id === "7/8") {
      const g = ["2+2+3", "2+3+2", "3+2+2"].includes(grouping) ? grouping : "2+2+3";
      out.pulses = g.split("+").map((n) => Number(n) * 12);
      out.groups = [out.pulses.length];
      out.grouping = g;
    }
    out.label = m.label || id;
    return out;
  }

  // ---------------------------------------------------------------- Ereignisse

  const ev = (code, extra) => {
    // code: "q", "8.", "h.", "16", "8r", "q.r", "8t" (Triolen-Achtel), "w"
    const m = String(code).match(/^(w|h|q|8|16)(\.)?(t)?(r)?$/);
    if (!m) throw new Error(`Unbekannter Notenwert: ${code}`);
    const [, v, dot, trip, rest] = m;
    let t = BASE[v] * (dot ? 1.5 : 1);
    if (trip) t = (BASE[v] * 2) / 3;
    return { t, v, dot: dot ? 1 : 0, rest: !!rest, tie: false, trip: !!trip, ...(extra || {}) };
  };
  const seq = (codes) => codes.split(" ").map((c) => {
    const tie = c.endsWith("~");
    return ev(tie ? c.slice(0, -1) : c, tie ? { tie: true } : null);
  });
  const ticks = (events) => events.reduce((s, e) => s + e.t, 0);

  // Name eines Notenwerts, z. B. "punktierte Viertelnote", "Achtelpause", "Halbe Note"
  function valueName(e) {
    if (e.trip) return e.rest ? "Triolen-Achtelpause" : "Triolen-Achtel";
    const long = e.v === "w" || e.v === "h";
    const name = long ? `${NOTE_NAMES[e.v]} ${e.rest ? "Pause" : "Note"}` : NOTE_NAMES[e.v] + (e.rest ? "pause" : "note");
    return e.dot ? `punktierte ${name}` : name;
  }

  // Ein einzelner Notenwert für eine Dauer (oder null, wenn es keinen gibt)
  function valueFor(t, rest) {
    for (const [v, b] of Object.entries(BASE)) {
      if (b === t) return ev(v + (rest ? "r" : ""));
      if (b * 1.5 === t && v !== "16") return ev(v + "." + (rest ? "r" : ""));
    }
    return null;
  }

  // VexFlow-Dauer, z. B. "q", "8d", "hr", "8dr"
  const vfDuration = (e) => e.v + (e.dot ? "d" : "") + (e.rest ? "r" : "");

  // ---------------------------------------------------------------- Bausteine

  // needs: nötige Elemente; span: Anzahl Zählzeiten; cross: darf Gruppengrenzen überschreiten
  // Elemente: pausen, sechzehntel, punktierungen, haltebogen, triolen, synkopen
  const SIMPLE = [
    { p: "q", w: 6 },
    { p: "8 8", w: 6 },
    { p: "qr", w: 2, needs: ["pausen"] },
    { p: "8r 8", w: 1.5, needs: ["pausen"] },
    { p: "8 8r", w: 1, needs: ["pausen"] },
    { p: "16 16 16 16", w: 3, needs: ["sechzehntel"] },
    { p: "8 16 16", w: 3, needs: ["sechzehntel"] },
    { p: "16 16 8", w: 3, needs: ["sechzehntel"] },
    { p: "16 8 16", w: 1.5, needs: ["sechzehntel", "synkopen"] },
    { p: "8. 16", w: 3, needs: ["sechzehntel", "punktierungen"] },
    { p: "8t 8t 8t", w: 4, needs: ["triolen"] },
    { p: "h", span: 2, w: 3 },
    { p: "h.", span: 3, w: 1.5, needs: ["punktierungen"] },
    { p: "w", span: 4, w: 1 },
    { p: "hr", span: 2, w: 1, needs: ["pausen"] },
    { p: "q. 8", span: 2, w: 4, needs: ["punktierungen"] },
    { p: "8 q 8", span: 2, w: 4, needs: ["synkopen"] },
    { p: "8 q.", span: 2, w: 1.5, needs: ["synkopen", "punktierungen"] },
    { p: "q h q", span: 4, w: 2, needs: ["synkopen"], cross: true },
    { p: "8 8~ 8 8", span: 2, w: 3, needs: ["haltebogen"] },
    { p: "q~ 8 8", span: 2, w: 2, needs: ["haltebogen"] },
    { p: "h~ 8 8 q", span: 4, w: 1, needs: ["haltebogen"] },
  ];
  // Zählzeit = punktierte Viertel (6/8, 9/8, 12/8, 3/8 sowie die Dreiergruppe in 7/8)
  const COMPOUND = [
    { p: "q.", w: 5 },
    { p: "q 8", w: 6 },
    { p: "8 8 8", w: 6 },
    { p: "8 q", w: 1.5 },
    { p: "q.r", w: 1.5, needs: ["pausen"] },
    { p: "q 8r", w: 1, needs: ["pausen"] },
    { p: "8 8r 8", w: 1, needs: ["pausen"] },
    { p: "8r 8 8", w: 1, needs: ["pausen"] },
    { p: "8. 16 8", w: 4, needs: ["sechzehntel", "punktierungen"] },
    { p: "16 16 8 8", w: 2, needs: ["sechzehntel"] },
    { p: "8 16 16 8", w: 2, needs: ["sechzehntel"] },
    { p: "8 8 16 16", w: 2, needs: ["sechzehntel"] },
    { p: "16 16 16 16 16 16", w: 1.5, needs: ["sechzehntel"] },
    { p: "h.", span: 2, w: 2 },
    { p: "q.~ 8 8 8", span: 2, w: 1.5, needs: ["haltebogen"] },
    { p: "8 q q 8", span: 2, w: 1.5, needs: ["synkopen"] },
  ];
  // Zählzeit = Halbe (alla breve): eigene Bausteine oder zwei Viertel-Bausteine
  const HALF = [
    { p: "h", w: 4 },
    { p: "q. 8", w: 3, needs: ["punktierungen"] },
    { p: "8 q 8", w: 3, needs: ["synkopen"] },
    { p: "hr", w: 1, needs: ["pausen"] },
    { p: "w", span: 2, w: 1 },
    { p: "q h q", span: 2, w: 2, needs: ["synkopen"] },
  ];

  const usable = (b, features) => (b.needs || []).every((n) => features.includes(n));

  // Wo darf ein Baustein über mehrere Zählzeiten beginnen? Er muss in seine Gruppe passen.
  function fits(m, start, span, cross) {
    if (start + span > m.pulses.length) return false;
    if (cross) return true;
    let pos = 0;
    for (const g of m.groups) {
      if (start >= pos && start < pos + g) return start + span <= pos + g;
      pos += g;
    }
    return false;
  }

  // Ein Takt aus Bausteinen. features: Liste der erlaubten Elemente.
  // prefer: diese Elemente stärker gewichten (damit sie auch wirklich vorkommen)
  function generateBar(rng, m, features, prefer) {
    const want = prefer || [];
    const out = [];
    let i = 0;
    while (i < m.pulses.length) {
      const pulse = m.pulses[i];
      let library;
      if (pulse === 36) library = COMPOUND;
      else if (pulse === 48) library = HALF.concat([{ p: "__2q", w: 6 }]);
      else library = SIMPLE;
      const choices = [];
      for (const b of library) {
        if (!usable(b, features)) continue;
        const span = b.span || 1;
        if (span > 1 && (m.pulses.slice(i, i + span).some((x) => x !== pulse) || !fits(m, i, span, b.cross))) continue;
        // in 7/8 keine Bausteine über mehrere Zählzeiten (die Gruppen sind ungleich lang)
        if (span > 1 && m.id === "7/8") continue;
        const bonus = (b.needs || []).some((n) => want.includes(n)) ? 2.5 : 1;
        choices.push([b, b.w * bonus]);
      }
      const b = rng.weighted(choices);
      if (b.p === "__2q") {
        // Alla breve: zwei Viertel-Bausteine (ohne mehrteilige)
        for (let k = 0; k < 2; k++) {
          const sub = SIMPLE.filter((s) => !s.span && usable(s, features))
            .map((s) => [s, s.w * ((s.needs || []).some((n) => want.includes(n)) ? 2.5 : 1)]);
          out.push(...seq(rng.weighted(sub).p));
        }
        i += 1;
      } else {
        out.push(...seq(b.p));
        i += b.span || 1;
      }
    }
    if (ticks(out) !== m.bar) throw new Error("Interner Fehler: Taktlänge stimmt nicht");
    return out;
  }

  // Welche Elemente kommen in den Takten vor? In zusammengesetzten Taktarten (und in der
  // Dreiergruppe von 7/8) sind punktierte Viertel und Halbe die Grundzählzeit, keine Punktierung.
  function featuresOf(bars, m) {
    const compoundUnit = (e) => m && (m.compound || m.id === "7/8") && (e.v === "q" || e.v === "h") && e.dot;
    const f = new Set();
    for (const bar of bars) {
      for (let k = 0; k < bar.length; k++) {
        const e = bar[k];
        if (e.rest) f.add("pausen");
        if (e.v === "16") f.add("sechzehntel");
        if (e.dot && !compoundUnit(e)) f.add("punktierungen");
        if (e.tie) f.add("haltebogen");
        if (e.trip) f.add("triolen");
      }
    }
    return f;
  }

  // Balken: Gruppen aufeinanderfolgender Achtel/Sechzehntel innerhalb einer Zählzeit.
  // Gibt Listen von Indizes zurück.
  function beamGroups(bar, m) {
    const bounds = [];
    let pos = 0;
    for (const p of m.pulses) { bounds.push([pos, pos + p]); pos += p; }
    // 2/2 und 4/4: Balken je Viertel (übersichtlich für Schülerinnen und Schüler)
    const unit = m.id === "2/2" ? m.pulses.flatMap((_, k) => [[k * 48, k * 48 + 24], [k * 48 + 24, k * 48 + 48]]) : bounds;
    const groups = [];
    let cur = [], onset = 0, curPulse = -1;
    bar.forEach((e, k) => {
      const end = onset + e.t;
      const pulse = unit.findIndex(([a, b]) => onset >= a && onset < b);
      const inside = pulse >= 0 && end <= unit[pulse][1];
      const beamable = !e.rest && (e.v === "8" || e.v === "16") && inside;
      if (beamable && pulse === curPulse) cur.push(k);
      else {
        if (cur.length > 1) groups.push(cur);
        cur = beamable ? [k] : [];
        curPulse = beamable ? pulse : -1;
      }
      onset = end;
    });
    if (cur.length > 1) groups.push(cur);
    return groups;
  }

  // Triolen-Gruppen (Indizes von je drei Triolen-Achteln)
  function tripletGroups(bar) {
    const groups = [];
    for (let k = 0; k < bar.length; k++) {
      if (bar[k].trip && bar[k + 1] && bar[k + 1].trip && bar[k + 2] && bar[k + 2].trip) {
        groups.push([k, k + 1, k + 2]);
        k += 2;
      }
    }
    return groups;
  }

  // Passt die Ereignisfolge zu den Zählzeiten der Taktart? (Jede Note bleibt in ihrer
  // Zählzeit oder beginnt und endet auf Zählzeiten.) Für „Taktart bestimmen“: Gibt es
  // mehrere passende Taktarten gleicher Länge, ist die Aufgabe mehrdeutig.
  function respectsPulses(bars, m) {
    for (const bar of bars) {
      if (ticks(bar) !== m.bar) return false;
      const starts = [0];
      for (const p of m.pulses) starts.push(starts[starts.length - 1] + p);
      let onset = 0;
      for (const e of bar) {
        const end = onset + e.t;
        const inPulse = starts.findIndex((s, k) => k < starts.length - 1 && onset >= s && end <= starts[k + 1]);
        const aligned = starts.includes(onset) && starts.includes(end);
        if (inPulse < 0 && !aligned) return false;
        onset = end;
      }
    }
    return true;
  }

  root.TW = root.TW || {};
  root.TW.rhythm = {
    BASE, NOTE_NAMES, METERS, METER_IDS, meter, ev, seq, ticks, valueName, valueFor, vfDuration,
    SIMPLE, COMPOUND, HALF, generateBar, featuresOf, beamGroups, tripletGroups, respectsPulses,
  };
})(typeof window !== "undefined" ? window : globalThis);
