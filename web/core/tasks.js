/* Aufgabentypen: Optionen, Voreinstellungen und Erzeugung der Aufgaben.

   Jeder Typ beschreibt
     label, schema(opts)   Felder für das Formular im Editor
     defaults(level)       eingebaute Voreinstellungen je Klassenstufe (5–13, null = Standard)
     normalize(opts)       ungültige oder fehlende Werte ersetzen
     instruction(opts)     Standard-Arbeitsanweisung
     generate(rng, opts, ctx)  eine Aufgabe (Daten für die Darstellung und die Lösung)
     key(task)             zum Erkennen doppelter Aufgaben

   Ein Baustein des Blatts ist { id, type, title, instruction, opts, rerolls, order }. Die Aufgaben
   entstehen mit generateBlock() immer neu aus Seed, Gruppe, Baustein und Nummer; order legt
   nur fest, in welcher Reihenfolge sie auf dem Blatt stehen (taskOrder). */
(function (root) {
  "use strict";

  const M = root.TW.theory;
  const R = root.TW.rhythm;
  const { P } = M;

  const GENERATOR_VERSION = 1; // bei Änderungen an der Erzeugung erhöhen (siehe sheetcode.js)
  // Klassenstufen für Voreinstellungen. null = Standard (wie Klasse 7)
  const LEVELS = [5, 6, 7, 8, 9, 10, 11, 12, 13].map((g) => [g, `Klasse ${g}`]);
  const STANDARD_GRADE = 7;
  const CLEF_OPTIONS = [["violin", "Violinschlüssel"], ["bass", "Bassschlüssel"], ["alt", "Bratschenschlüssel"]];
  const RARE = (p) => (p.step === 2 && p.alter === 1) || (p.step === 6 && p.alter === 1)
    || (p.step === 0 && p.alter === -1) || (p.step === 3 && p.alter === -1); // eis, his, ces, fes

  // ---------------------------------------------------------------- Hilfen

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  // Klassenstufe als Zahl 5–13 (null, "" oder Unbekanntes = Standard)
  const grade = (level) => {
    const n = Number(level);
    return level != null && level !== "" && Number.isInteger(n) && n >= 5 && n <= 13 ? n : STANDARD_GRADE;
  };
  const levelOf = (level) => {
    const n = Number(level);
    return level != null && level !== "" && Number.isInteger(n) && n >= 5 && n <= 13 ? n : null;
  };
  const asInt = (v, d) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : d);
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const subset = (v, list, d) => {
    const out = Array.isArray(v) ? list.filter((x) => v.includes(x)) : [];
    return out.length ? out : d.slice();
  };

  function normRanges(ranges) {
    const out = {};
    for (const [clef] of CLEF_OPTIONS) {
      const d = M.DEFAULT_RANGE[clef];
      const r = ranges && Array.isArray(ranges[clef]) ? ranges[clef] : d;
      let lo = asInt(r[0], d[0]), hi = asInt(r[1], d[1]);
      lo = clamp(lo, 7, 56); hi = clamp(hi, 7, 56); // Kontra-C bis c'''''
      if (hi < lo + 2) hi = lo + 2;
      out[clef] = [lo, hi];
    }
    return out;
  }

  // Zufälliger Ton im Bereich. acc: "keine" | "einfach" (gemischt) | "nur" (nur Töne mit Vorzeichen);
  // accTypes: "beide" | "kreuz" (nur ♯) | "be" (nur ♭)
  function randomNote(rng, lo, hi, acc, rare, accTypes) {
    const weights = [[0, 3], [1, 2], [-1, 2]].filter(([a]) => !(acc === "nur" && a === 0)
      && !(accTypes === "kreuz" && a < 0) && !(accTypes === "be" && a > 0));
    for (let k = 0; k < 40; k++) {
      const d = rng.int(lo, hi);
      const alter = acc === "einfach" || acc === "nur" ? rng.weighted(weights) : 0;
      const p = M.fromDiatonic(d, alter);
      if (!rare && RARE(p)) continue;
      return p;
    }
    return M.fromDiatonic(rng.int(lo, hi), 0);
  }

  const inRange = (p, [lo, hi]) => M.diatonic(p) >= lo && M.diatonic(p) <= hi;
  const accOk = (p, o) => {
    if (o.acc === "keine" && p.alter !== 0) return false;
    if (o.accTypes === "kreuz" && p.alter < 0) return false;
    if (o.accTypes === "be" && p.alter > 0) return false;
    if (Math.abs(p.alter) >= 2 && !o.doubles) return false;
    if (!o.rare && !o.doubles && RARE(p)) return false;
    return true;
  };

  // Gemeinsame Formularfelder
  const F = {
    count: (min, max) => ({ key: "count", label: "Anzahl Aufgaben", kind: "number", min, max }),
    clefs: { key: "clefs", label: "Schlüssel", kind: "checks", options: CLEF_OPTIONS },
    ranges: { key: "ranges", label: "Tonbereich", kind: "ranges" },
    acc: { key: "acc", label: "Vorzeichen", kind: "select", options: [["keine", "keine (nur Stammtöne)"], ["einfach", "Stammtöne und Töne mit Vorzeichen"], ["nur", "nur Töne mit Vorzeichen"]] },
    accTypes: { key: "accTypes", label: "Welche Vorzeichen", kind: "select", options: [["beide", "♯ und ♭"], ["kreuz", "nur ♯"], ["be", "nur ♭"]] },
    rare: { key: "rare", label: "auch eis, his, ces, fes", kind: "bool" },
    doubles: { key: "doubles", label: "Doppelvorzeichen erlauben (𝄪, 𝄫)", kind: "bool" },
  };

  // ---------------------------------------------------------------- Noten lesen und schreiben

  const noten = {
    label: "Noten lesen und schreiben",
    short: "Noten",
    schema(o) {
      return [
        { key: "mode", label: "Aufgabe", kind: "select", options: [["lesen", "Noten benennen"], ["schreiben", "Noten notieren"], ["gemischt", "gemischt"]] },
        F.count(1, 40), F.clefs, F.ranges, F.acc,
        ...(o.acc !== "keine" ? [F.accTypes, F.rare] : []),
        { key: "octave", label: "mit Oktavbezeichnung (z. B. c', a'')", kind: "bool" },
      ];
    },
    defaults(level) {
      const g = grade(level);
      const ranges = normRanges();
      if (g <= 5) ranges.violin = [28, 39]; // c' – g''
      return {
        mode: "lesen", count: g <= 6 ? 12 : 16,
        clefs: g <= 6 ? ["violin"] : g <= 10 ? ["violin", "bass"] : ["violin", "bass", "alt"],
        ranges, acc: g <= 5 ? "keine" : "einfach", rare: g >= 11, octave: g >= 7,
      };
    },
    normalize(o) {
      return {
        mode: oneOf(o.mode, ["lesen", "schreiben", "gemischt"], "lesen"),
        count: clamp(asInt(o.count, 12), 1, 40),
        clefs: subset(o.clefs, CLEF_OPTIONS.map((c) => c[0]), ["violin"]),
        ranges: normRanges(o.ranges),
        acc: oneOf(o.acc, ["keine", "einfach", "nur"], "keine"),
        accTypes: oneOf(o.accTypes, ["beide", "kreuz", "be"], "beide"),
        rare: !!o.rare, octave: !!o.octave,
      };
    },
    title: () => "Noten",
    instruction(o) {
      const oct = o.octave ? " mit Oktavbezeichnung" : "";
      if (o.mode === "lesen") return `Schreibe den Namen jeder Note${oct} darunter.`;
      if (o.mode === "schreiben") return `Notiere die angegebenen Töne${o.octave ? " in der richtigen Oktave" : ""}.`;
      return `Benenne die Noten${oct} bzw. notiere die angegebenen Töne.`;
    },
    generate(rng, o, ctx) {
      const clef = rng.pick(o.clefs);
      const [lo, hi] = o.ranges[clef];
      const note = randomNote(rng, lo, hi, o.acc, o.rare, o.accTypes);
      const mode = o.mode === "gemischt" ? rng.pick(["lesen", "schreiben"]) : o.mode;
      const answer = M.name(note, { octave: o.octave, style: ctx.style });
      return { type: "noten", mode, clef, notes: [note], prompt: mode === "schreiben" ? answer : "", answer,
        anyOctave: mode === "schreiben" && !o.octave };
    },
    key: (t) => `${t.mode}:${t.clef}:${M.diatonic(t.notes[0])}:${t.notes[0].alter}`,
  };

  // ---------------------------------------------------------------- Intervalle

  const NUMBER_OPTIONS = M.INTERVAL_NAMES.map((n, i) => [i + 1, n]);
  const intervalle = {
    label: "Intervalle",
    short: "Intervalle",
    schema(o) {
      return [
        { key: "mode", label: "Aufgabe", kind: "select", options: [["bestimmen", "Intervalle bestimmen"], ["schreiben", "Intervalle notieren"], ["gemischt", "gemischt"]] },
        { key: "detail", label: "Bestimmung", kind: "select", options: [["grob", "Grobbestimmung (z. B. Terz, Sexte)"], ["fein", "Feinbestimmung (groß, klein, rein, vermindert, übermäßig)"]] },
        F.count(1, 30),
        { key: "numbers", label: "Intervalle", kind: "checks", options: NUMBER_OPTIONS, columns: 3 },
        ...(o.detail === "fein" ? [{ key: "qualities", label: "Qualitäten", kind: "checks", options: [["r", "rein"], ["g", "groß"], ["k", "klein"], ["v", "vermindert"], ["ü", "übermäßig"]] }] : []),
        { key: "direction", label: "Richtung", kind: "select", options: [["auf", "aufwärts"], ["ab", "abwärts"], ["beide", "auf- und abwärts"]] },
        { key: "layout", label: "Darstellung", kind: "select", options: [["melodisch", "melodisch (nacheinander)"], ["harmonisch", "harmonisch (übereinander)"], ["gemischt", "gemischt"]] },
        F.clefs, F.ranges, F.acc, ...(o.acc !== "keine" ? [F.accTypes, F.rare] : []), F.doubles,
        { key: "short", label: "Lösung abgekürzt (g3, k6, r5)", kind: "bool" },
      ];
    },
    defaults(level) {
      const g = grade(level);
      const base = { mode: "bestimmen", count: 12, clefs: ["violin"], ranges: normRanges(), direction: "auf", layout: "melodisch", doubles: false, rare: false, short: false };
      const to8 = [1, 2, 3, 4, 5, 6, 7, 8];
      if (g <= 5) return { ...base, detail: "grob", numbers: to8, qualities: ["r", "g", "k"], acc: "keine" };
      if (g === 6) return { ...base, detail: "grob", numbers: to8, qualities: ["r", "g", "k"], acc: "keine", layout: "gemischt" };
      if (g === 7) return { ...base, detail: "fein", numbers: to8, qualities: ["r", "g", "k"], acc: "keine", layout: "gemischt" };
      if (g === 8) return { ...base, detail: "fein", numbers: to8.slice(1), qualities: ["r", "g", "k"], acc: "einfach", layout: "gemischt" };
      const all = ["r", "g", "k", "v", "ü"];
      if (g <= 10) return { ...base, detail: "fein", numbers: to8.slice(1), qualities: all, acc: "einfach", layout: "gemischt", direction: "beide",
        clefs: g === 10 ? ["violin", "bass"] : ["violin"] };
      return { ...base, detail: "fein", numbers: g >= 12 ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [2, 3, 4, 5, 6, 7, 8, 9, 10], qualities: all,
        acc: "einfach", direction: "beide", layout: "gemischt", clefs: ["violin", "bass"] };
    },
    normalize(o) {
      return {
        mode: oneOf(o.mode, ["bestimmen", "schreiben", "gemischt"], "bestimmen"),
        detail: oneOf(o.detail, ["grob", "fein"], "grob"),
        count: clamp(asInt(o.count, 12), 1, 30),
        numbers: subset((o.numbers || []).map(Number), NUMBER_OPTIONS.map((x) => x[0]), [2, 3, 4, 5, 6, 7, 8]),
        qualities: subset(o.qualities, ["r", "g", "k", "v", "ü"], ["r", "g", "k"]),
        direction: oneOf(o.direction, ["auf", "ab", "beide"], "auf"),
        layout: oneOf(o.layout, ["melodisch", "harmonisch", "gemischt"], "melodisch"),
        clefs: subset(o.clefs, CLEF_OPTIONS.map((c) => c[0]), ["violin"]),
        ranges: normRanges(o.ranges),
        acc: oneOf(o.acc, ["keine", "einfach", "nur"], "keine"),
        accTypes: oneOf(o.accTypes, ["beide", "kreuz", "be"], "beide"),
        rare: !!o.rare, doubles: !!o.doubles, short: !!o.short,
      };
    },
    title: () => "Intervalle",
    instruction(o) {
      const what = o.detail === "fein" ? "genau (z. B. große Terz, reine Quinte)" : "(z. B. Terz, Quinte)";
      if (o.mode === "bestimmen") return `Bestimme die Intervalle ${what}.`;
      if (o.mode === "schreiben") return "Notiere vom gegebenen Ton aus das angegebene Intervall.";
      return `Bestimme die Intervalle ${what} bzw. notiere das angegebene Intervall.`;
    },
    generate(rng, o, ctx) {
      const mode = o.mode === "gemischt" ? rng.pick(["bestimmen", "schreiben"]) : o.mode;
      for (let k = 0; k < 200; k++) {
        const clef = rng.pick(o.clefs);
        const range = o.ranges[clef];
        const n = rng.pick(o.numbers);
        let q;
        if (o.detail === "fein") {
          const qs = M.qualitiesFor(n).filter((x) => o.qualities.includes(x));
          if (!qs.length) continue;
          q = rng.pick(qs);
        } else {
          q = rng.pick(M.qualitiesFor(n).filter((x) => x !== "v" && x !== "ü" || n === 4 || n === 5));
        }
        const dir = o.direction === "beide" ? rng.pick([1, -1]) : o.direction === "ab" ? -1 : 1;
        const harmonic = n > 1 && (o.layout === "harmonisch" || (o.layout === "gemischt" && rng.chance(0.5)));
        if (n === 1 && dir === -1) continue;
        const a = randomNote(rng, range[0], range[1], o.acc, o.rare, o.accTypes);
        const b = M.transpose(a, n, q, dir);
        if (!inRange(b, range) || !accOk(a, o) || !accOk(b, o)) continue;
        const name = o.detail === "fein" ? M.intervalName(n, q, { short: o.short }) : M.INTERVAL_NAMES[n - 1];
        return {
          type: "intervalle", mode, clef, notes: [a, b], harmonic, n, q: o.detail === "fein" ? q : null, dir,
          prompt: mode === "schreiben" ? `${name}${n > 1 ? ` ${dir > 0 ? "aufwärts" : "abwärts"}` : ""}` : "",
          answer: mode === "schreiben" ? M.name(b, { style: ctx.style }) : name,
          answerDetail: "",
        };
      }
      throw new Error("Mit diesen Einstellungen lassen sich keine Intervalle bilden. Bitte den Tonbereich vergrößern oder mehr Intervalle wählen.");
    },
    key: (t) => `${t.mode}:${t.clef}:${t.notes.map((p) => `${M.diatonic(p)}${p.alter}`).join("-")}:${t.harmonic}`,
  };

  // ---------------------------------------------------------------- Drei- und Vierklänge

  // Funktionen (deutsche Funktionstheorie). Dur: Stufen 1–7; Moll: harmonisches Moll für D.
  const FUNCTIONS = {
    dur: { 1: "T", 2: "Sp", 3: "Dp", 4: "S", 5: "D", 6: "Tp", 7: "D̸⁷" },
    dur_g: { 3: "Tg", 6: "Sg" },
    moll: { 1: "t", 3: "tP", 4: "s", 5: "D", 6: "sP", 7: "dP", "7h": "D̸⁷" },
    moll_g: { 6: "tG" },
  };

  const akkorde = {
    label: "Drei- und Vierklänge",
    short: "Akkorde",
    schema(o) {
      const fields = [
        { key: "mode", label: "Aufgabe", kind: "select", options: [["bestimmen", "Akkorde bestimmen"], ["schreiben", "Akkorde notieren"], ["gemischt", "gemischt"]] },
        { key: "naming", label: "Benennung", kind: "select", options: [["art", "Grundton und Akkordart (z. B. C-Dur, verminderter Dreiklang auf h)"], ["symbol", "Akkordsymbol (z. B. C, Am, G7)"], ["stufe", "Stufe in einer Tonart (I–VII)"], ["funktion", "Funktion in einer Tonart (T, S, D …)"]] },
        F.count(1, 24),
      ];
      if (o.naming === "stufe" || o.naming === "funktion") {
        fields.push(
          { key: "modes", label: "Tonarten", kind: "checks", options: [["dur", "Dur"], ["moll", "Moll"]] },
          { key: "maxAcc", label: "höchstens Vorzeichen", kind: "number", min: 0, max: 7 },
          { key: "sevenths", label: "auch Septakkorde (z. B. V7 bzw. D⁷)", kind: "bool" },
        );
        if (o.naming === "stufe") fields.push({ key: "caseByQuality", label: "Moll-Stufen klein schreiben (ii, vi, vii°)", kind: "bool" });
        if (o.naming === "funktion") fields.push({ key: "gegen", label: "III und VI in Dur als Gegenklänge (Tg, Sg)", kind: "bool" });
        if (o.modes && o.modes.includes("moll") && o.naming === "stufe") fields.push({ key: "minor", label: "Moll", kind: "select", options: [["harmonisch", "harmonisches Moll"], ["natuerlich", "natürliches Moll"]] });
      } else {
        fields.push(
          { key: "triads", label: "Dreiklänge", kind: "checks", options: M.TRIADS.map((t) => [t, M.CHORDS[t].label]) },
          { key: "sevenths7", label: "Vierklänge", kind: "checks", options: M.SEVENTHS.map((t) => [t, M.CHORDS[t].label]), allowEmpty: true },
        );
      }
      fields.push(
        { key: "inversions", label: "Umkehrungen", kind: "select", options: [["nein", "nur Grundstellung"], ["ja", "mit Umkehrungen"], ["benennen", "mit Umkehrungen, Umkehrung benennen"]] },
        F.clefs, F.ranges, F.acc, ...(o.acc !== "keine" ? [F.accTypes, F.rare] : []), F.doubles,
      );
      return fields;
    },
    defaults(level) {
      const g = grade(level);
      const base = { mode: "bestimmen", count: 8, clefs: ["violin"], ranges: normRanges(), doubles: false, rare: false, naming: "art",
        modes: ["dur"], maxAcc: 2, sevenths: false, caseByQuality: true, gegen: false, minor: "harmonisch", sevenths7: [], acc: "einfach" };
      const four = ["dur", "moll", "verm", "uebm"];
      if (g <= 5) return { ...base, triads: ["dur", "moll"], inversions: "nein", acc: "keine" };
      if (g === 6) return { ...base, triads: ["dur", "moll"], inversions: "nein" };
      if (g === 7) return { ...base, triads: four, inversions: "nein" };
      if (g === 8) return { ...base, triads: four, inversions: "ja" };
      if (g === 9) return { ...base, triads: four, sevenths7: ["dom7"], inversions: "ja" };
      if (g === 10) return { ...base, triads: four, sevenths7: ["dom7"], inversions: "benennen", clefs: ["violin", "bass"] };
      return { ...base, triads: four, sevenths7: M.SEVENTHS.slice(), inversions: "benennen", clefs: ["violin", "bass"], maxAcc: 4, modes: ["dur", "moll"], sevenths: true };
    },
    normalize(o) {
      const triads = Array.isArray(o.triads) ? M.TRIADS.filter((t) => o.triads.includes(t)) : ["dur", "moll"];
      const sevenths7 = Array.isArray(o.sevenths7) ? M.SEVENTHS.filter((t) => o.sevenths7.includes(t)) : [];
      return {
        mode: oneOf(o.mode, ["bestimmen", "schreiben", "gemischt"], "bestimmen"),
        naming: oneOf(o.naming, ["art", "symbol", "stufe", "funktion"], "art"),
        count: clamp(asInt(o.count, 8), 1, 24),
        triads: triads.length || sevenths7.length ? triads : ["dur", "moll"],
        sevenths7,
        modes: subset(o.modes, ["dur", "moll"], ["dur"]),
        maxAcc: clamp(asInt(o.maxAcc, 2), 0, 7),
        sevenths: !!o.sevenths, caseByQuality: o.caseByQuality === undefined ? true : !!o.caseByQuality, gegen: !!o.gegen,
        minor: oneOf(o.minor, ["harmonisch", "natuerlich"], "harmonisch"),
        inversions: oneOf(o.inversions, ["nein", "ja", "benennen"], "nein"),
        clefs: subset(o.clefs, CLEF_OPTIONS.map((c) => c[0]), ["violin"]),
        ranges: normRanges(o.ranges),
        acc: oneOf(o.acc, ["keine", "einfach", "nur"], "keine"),
        accTypes: oneOf(o.accTypes, ["beide", "kreuz", "be"], "beide"),
        rare: !!o.rare, doubles: !!o.doubles,
      };
    },
    title: (o) => (o.naming === "funktion" ? "Funktionen" : o.naming === "stufe" ? "Stufenakkorde" : "Drei- und Vierklänge"),
    instruction(o) {
      const inv = o.inversions === "benennen" && o.naming !== "symbol" ? " und gib die Umkehrung an" : "";
      const what = { art: "Grundton und Akkordart", symbol: "das Akkordsymbol", stufe: "die Stufe", funktion: "die Funktion" }[o.naming];
      if (o.mode === "bestimmen") return `Bestimme ${what}${inv}.`;
      if (o.mode === "schreiben") return o.naming === "stufe" || o.naming === "funktion"
        ? "Notiere den angegebenen Akkord in der angegebenen Tonart (enge Lage)."
        : "Notiere den angegebenen Akkord in enger Lage.";
      return `Bestimme ${what}${inv} bzw. notiere den angegebenen Akkord.`;
    },
    generate(rng, o, ctx) {
      const mode = o.mode === "gemischt" ? rng.pick(["bestimmen", "schreiben"]) : o.mode;
      const inKey = o.naming === "stufe" || o.naming === "funktion";
      for (let k = 0; k < 300; k++) {
        const clef = rng.pick(o.clefs);
        const range = o.ranges[clef];
        let rootNote, type, key = null, degree = 0, label = "", chordNotes;
        if (inKey) {
          const kmode = rng.pick(o.modes);
          key = { fifths: rng.int(-o.maxAcc, o.maxAcc), mode: kmode };
          const minor = o.naming === "funktion" ? "harmonisch" : o.minor;
          const seventh = o.sevenths && rng.chance(0.35);
          if (o.naming === "funktion") {
            const table = kmode === "dur" ? { ...FUNCTIONS.dur, ...(o.gegen ? FUNCTIONS.dur_g : {}) } : { ...FUNCTIONS.moll, ...(o.gegen ? FUNCTIONS.moll_g : {}) };
            const choices = Object.keys(table).filter((d) => !(seventh && d !== "5")); // als Vierklang nur D⁷
            const pickD = rng.pick(choices);
            const harmonicVII = pickD === "7h";
            degree = harmonicVII ? 7 : Number(pickD);
            // Moll: t, s, tP, sP, dP aus dem natürlichen Moll; D, D⁷ und D̸⁷ aus dem harmonischen
            const form = kmode === "moll" && !(pickD === "5" || harmonicVII || seventh) ? "natuerlich" : minor;
            const chord = M.degreeChord(key, degree, seventh, form);
            if (degree === 7 && kmode === "dur" && seventh) continue;
            rootNote = chord.root; type = chord.type; chordNotes = chord.notes;
            label = seventh ? "D⁷" : table[pickD];
          } else {
            degree = rng.int(1, 7);
            const chord = M.degreeChord(key, degree, seventh, minor);
            rootNote = chord.root; type = chord.type; chordNotes = chord.notes;
            label = M.romanNumeral(degree, type, o.caseByQuality);
          }
          if (!type) continue;
        } else {
          const types = o.triads.concat(o.sevenths7);
          type = rng.pick(types);
          rootNote = randomNote(rng, range[0], range[1], o.acc, o.rare, o.accTypes);
          chordNotes = M.chordNotes(rootNote, type, 0);
        }
        const size = M.CHORDS[type].size;
        const inversion = o.inversions === "nein" ? 0 : rng.int(0, size - 1);
        // Lage: Oktave so wählen, dass der Akkord in den Tonbereich passt
        let notes = M.chordNotes(P(rootNote.step, rootNote.alter, 4), type, inversion);
        const options = [];
        for (let shift = -4; shift <= 4; shift++) {
          const moved = notes.map((n) => P(n.step, n.alter, n.octave + shift));
          if (moved.every((n) => inRange(n, range))) options.push(moved);
        }
        if (!options.length) continue;
        notes = rng.pick(options);
        if (!notes.every((n) => accOk(n, { ...o, acc: inKey ? "einfach" : o.acc })) && !inKey) continue;
        if (inKey && !o.doubles && notes.some((n) => Math.abs(n.alter) >= 2)) continue;
        const invLabel = M.INVERSIONS[size][inversion].label;
        let answer;
        if (inKey) answer = label;
        else if (o.naming === "symbol") answer = M.chordSymbol(rootNote, type, inversion, ctx.chordNames, notes[0]);
        else answer = chordArtName(rootNote, type);
        if (o.inversions === "benennen" && inversion > 0 && o.naming !== "symbol") answer += `, ${invLabel}`;
        else if (o.inversions === "benennen" && o.naming !== "symbol" && mode === "bestimmen") answer += ", Grundstellung";
        let prompt = "";
        if (mode === "schreiben") {
          prompt = inKey ? `${label} in ${M.keyName(key)}` : (o.naming === "symbol" ? M.chordSymbol(rootNote, type, inversion, ctx.chordNames, notes[0]) : chordArtName(rootNote, type));
          if (inversion > 0 && (o.naming !== "symbol")) prompt += ` (${invLabel})`;
        }
        return {
          type: "akkorde", mode, clef, notes, key, keyName: key ? M.keyName(key) : "", degree, chordType: type, inversion,
          root: rootNote, prompt, answer: mode === "schreiben" ? notes.map((n) => M.name(n, { style: ctx.style })).join(" – ") : answer,
          answerDetail: mode === "schreiben" ? answer : "",
        };
      }
      throw new Error("Mit diesen Einstellungen lassen sich keine Akkorde bilden. Bitte den Tonbereich vergrößern oder Doppelvorzeichen erlauben.");
    },
    key: (t) => `${t.mode}:${t.clef}:${t.notes.map((p) => `${M.diatonic(p)}${p.alter}`).join("-")}:${t.keyName}`,
  };

  // „C-Dur“, „c-Moll“, „verminderter Dreiklang auf h“, „Dominantseptakkord auf G“
  function chordArtName(rootNote, type) {
    const n = M.baseName(rootNote.step, rootNote.alter);
    const up = n[0].toUpperCase() + n.slice(1);
    switch (type) {
      case "dur": return `${up}-Dur`;
      case "moll": return `${n}-Moll`;
      case "verm": return `verminderter Dreiklang auf ${n}`;
      case "uebm": return `übermäßiger Dreiklang auf ${n}`;
      default: return `${M.CHORDS[type].label} auf ${n}`;
    }
  }

  // ---------------------------------------------------------------- Rhythmus

  const FEATURE_OPTIONS = [["pausen", "Pausen"], ["sechzehntel", "Sechzehntel"], ["punktierungen", "Punktierungen"],
    ["haltebogen", "Haltebögen"], ["triolen", "Triolen"], ["synkopen", "Synkopen"]];
  const GAP_OPTIONS = [["fuellen", "Takt auffüllen"], ["striche", "Taktstriche setzen"], ["taktart", "Taktart bestimmen"]];

  const rhythmus = {
    label: "Rhythmus",
    short: "Rhythmus",
    schema(o) {
      return [
        { key: "gaps", label: "Aufgabe", kind: "checks", options: GAP_OPTIONS },
        F.count(1, 16),
        { key: "meters", label: "Taktarten", kind: "checks", options: R.METER_IDS.map((id) => [id, R.METERS[id].label || id]), columns: 4 },
        ...(o.meters.includes("5/4") ? [{ key: "g54", label: "Gruppierung 5/4", kind: "select", options: [["3+2", "3 + 2"], ["2+3", "2 + 3"]] }] : []),
        ...(o.meters.includes("7/8") ? [{ key: "g78", label: "Gruppierung 7/8", kind: "select", options: [["2+2+3", "2 + 2 + 3"], ["2+3+2", "2 + 3 + 2"], ["3+2+2", "3 + 2 + 2"]] }] : []),
        { key: "features", label: "Elemente (Ganze bis Achtel sind immer dabei)", kind: "checks", options: FEATURE_OPTIONS, allowEmpty: true },
        { key: "bars", label: "Takte je Aufgabe", kind: "number", min: 1, max: 4 },
        ...(o.gaps.includes("fuellen") ? [
          { key: "missing", label: "Fehlende Werte je Aufgabe", kind: "number", min: 1, max: 3 },
          { key: "choices", label: "Auswahl vorgeben (leichter)", kind: "bool" },
          { key: "restHint", label: "angeben, ob Note oder Pause fehlt", kind: "bool" },
        ] : []),
      ];
    },
    defaults(level) {
      const g = grade(level);
      const base = { count: 6, bars: 2, missing: 1, choices: false, restHint: true, g54: "3+2", g78: "2+2+3" };
      const simple = ["2/4", "3/4", "4/4"];
      if (g <= 5) return { ...base, gaps: ["fuellen"], meters: simple, features: ["pausen"], choices: true };
      if (g === 6) return { ...base, gaps: ["fuellen"], meters: simple, features: ["pausen", "punktierungen"], choices: true };
      if (g === 7) return { ...base, gaps: ["fuellen", "striche"], meters: simple, features: ["pausen", "punktierungen", "sechzehntel"] };
      if (g === 8) return { ...base, gaps: ["fuellen", "striche"], meters: [...simple, "6/8"], features: ["pausen", "punktierungen", "sechzehntel"] };
      if (g === 9) return { ...base, gaps: ["fuellen", "striche", "taktart"], meters: [...simple, "2/2", "6/8"], features: ["pausen", "punktierungen", "sechzehntel", "haltebogen"], restHint: false };
      if (g === 10) return { ...base, gaps: ["fuellen", "striche", "taktart"], meters: [...simple, "2/2", "6/8", "9/8"], features: FEATURE_OPTIONS.map((f) => f[0]), restHint: false, missing: 2 };
      return { ...base, gaps: ["fuellen", "striche", "taktart"], meters: [...simple, "2/2", "6/8", "9/8", "12/8"], features: FEATURE_OPTIONS.map((f) => f[0]), bars: 3, missing: 2, restHint: false };
    },
    normalize(o) {
      return {
        gaps: subset(o.gaps, GAP_OPTIONS.map((g) => g[0]), ["fuellen"]),
        count: clamp(asInt(o.count, 6), 1, 16),
        meters: subset(o.meters, R.METER_IDS, ["4/4"]),
        features: Array.isArray(o.features) ? FEATURE_OPTIONS.map((f) => f[0]).filter((f) => o.features.includes(f)) : [],
        bars: clamp(asInt(o.bars, 2), 1, 4),
        missing: clamp(asInt(o.missing, 1), 1, 3),
        choices: !!o.choices, restHint: !!o.restHint,
        g54: oneOf(o.g54, ["3+2", "2+3"], "3+2"),
        g78: oneOf(o.g78, ["2+2+3", "2+3+2", "3+2+2"], "2+2+3"),
      };
    },
    title: () => "Rhythmus",
    instruction(o) {
      const parts = o.gaps.map((g) => ({ fuellen: "Ergänze die fehlenden Notenwerte", striche: "setze die Taktstriche", taktart: "bestimme die Taktart" }[g]));
      const text = parts.join(", ").replace(/, ([^,]*)$/, " bzw. $1");
      return text[0].toUpperCase() + text.slice(1) + ".";
    },
    generate(rng, o) {
      const gap = rng.pick(o.gaps);
      for (let k = 0; k < 60; k++) {
        const id = rng.pick(o.meters);
        const m = R.meter(id, id === "5/4" ? o.g54 : id === "7/8" ? o.g78 : "");
        const nbars = gap === "striche" ? Math.max(3, o.bars) : o.bars;
        const prefer = o.features.slice();
        const bars = [];
        for (let b = 0; b < nbars; b++) bars.push(R.generateBar(rng, m, o.features, prefer));
        if (gap === "taktart") {
          // Eindeutig? Keine andere Taktart gleicher Länge darf ebenso gut passen.
          // 2/2 und 4/4 lassen sich am Rhythmus allein nicht unterscheiden: beide gelten.
          const twin = { "2/2": "4/4", "4/4": "2/2" }[id];
          const others = R.METER_IDS.filter((x) => x !== id && x !== twin).map((x) => R.meter(x)).filter((x) => x.bar === m.bar);
          if (others.some((x) => R.respectsPulses(bars, x))) continue;
          return { type: "rhythmus", gap, meter: m, bars, prompt: "", answer: twin ? `${id} (auch ${twin} ist richtig)` : m.label };
        }
        if (gap === "striche") {
          // Haltebögen über die Taktgrenze gibt es nicht; die Takte stehen ohne Striche nebeneinander
          return { type: "rhythmus", gap, meter: m, bars, prompt: "", answer: `${nbars} Takte à ${m.id}` };
        }
        // Takt auffüllen: einzelne Werte entfernen (keine Triolen, keine Haltebögen). Eine Lücke in
        // einer Balkengruppe darf keine einzelne Note übrig lassen (sonst stünde sie ohne Balken da).
        const groups = bars.map((bar) => R.beamGroups(bar, m));
        const candidates = [];
        bars.forEach((bar, bi) => bar.forEach((e, ei) => {
          const tiedFrom = ei > 0 && bar[ei - 1].tie;
          if (!e.trip && !e.tie && !tiedFrom && beamOk(groups[bi], [ei])) candidates.push([bi, ei]);
        }));
        if (candidates.length < o.missing) continue;
        const chosen = rng.shuffle(candidates).slice(0, o.missing)
          .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        // nicht zwei Lücken direkt nebeneinander (sonst ist die Aufteilung nicht eindeutig)
        if (chosen.some((c, i) => i > 0 && c[0] === chosen[i - 1][0] && c[1] === chosen[i - 1][1] + 1)) continue;
        if (!bars.every((_, bi) => beamOk(groups[bi], chosen.filter((c) => c[0] === bi).map((c) => c[1])))) continue;
        const gaps = chosen.map(([bi, ei]) => ({ bar: bi, index: ei }));
        const answer = gaps.map((g) => R.valueName(bars[g.bar][g.index])).join(", ");
        let choices = null;
        if (o.choices) choices = makeChoices(rng, gaps.map((g) => bars[g.bar][g.index]), o.features);
        return { type: "rhythmus", gap, meter: m, bars, gaps, choices, restHint: o.restHint, prompt: "", answer };
      }
      throw new Error("Mit diesen Einstellungen lassen sich keine Rhythmus-Aufgaben bilden.");
    },
    key: (t) => `${t.gap}:${t.meter.id}:${JSON.stringify(t.bars.map((b) => b.map((e) => R.vfDuration(e) + (e.trip ? "t" : "") + (e.tie ? "~" : ""))))}`,
  };

  // Bleiben nach dem Entfernen der Lücken in jeder Balkengruppe nur Stücke aus mindestens zwei Noten?
  function beamOk(groups, gapIdx) {
    for (const grp of groups) {
      let run = 0;
      for (const k of grp) {
        if (gapIdx.includes(k)) { if (run === 1) return false; run = 0; } else run++;
      }
      if (run === 1 && grp.some((k) => gapIdx.includes(k))) return false;
    }
    return true;
  }

  // Auswahl: richtige Werte und ein paar andere, nach Dauer sortiert
  function makeChoices(rng, right, features) {
    const pool = ["w", "h", "q", "8"];
    if (features.includes("sechzehntel")) pool.push("16");
    if (features.includes("punktierungen")) pool.push("h.", "q.", "8.");
    const make = (c, rest) => R.ev(c + (rest ? "r" : ""));
    const out = right.map((e) => ({ ...e }));
    const sameAs = (a, b) => a.t === b.t && a.rest === b.rest;
    for (const c of rng.shuffle(pool)) {
      if (out.length >= Math.max(4, right.length + 2)) break;
      const e = make(c, right.some((r) => r.rest) && rng.chance(0.3));
      if (!out.some((x) => sameAs(x, e))) out.push(e);
    }
    return rng.shuffle(out);
  }

  // ---------------------------------------------------------------- Tonleitern

  const SCALE_FORMS = [["dur", "Dur"], ["natuerlich", "Moll (natürlich)"], ["harmonisch", "Moll (harmonisch)"], ["melodisch", "Moll (melodisch)"]];
  // Intervalle vom Grundton aus (aufwärts)
  const SCALE_STEPS = {
    dur: [[2, "g"], [3, "g"], [4, "r"], [5, "r"], [6, "g"], [7, "g"]],
    natuerlich: [[2, "g"], [3, "k"], [4, "r"], [5, "r"], [6, "k"], [7, "k"]],
    harmonisch: [[2, "g"], [3, "k"], [4, "r"], [5, "r"], [6, "k"], [7, "g"]],
    melodisch: [[2, "g"], [3, "k"], [4, "r"], [5, "r"], [6, "g"], [7, "g"]], // abwärts wie natürlich
  };
  const STEP_LABEL = { 1: "½", 2: "1", 3: "1½" }; // Halbtöne → Ganz-/Halbtonschritt
  function scaleUp(t, form) {
    return [t, ...SCALE_STEPS[form].map(([n, q]) => M.transpose(t, n, q, 1)), M.transpose(t, 8, "r", 1)];
  }
  function scaleName(key, form) {
    return form === "dur" ? M.keyName(key) : `${M.keyName(key)} (${{ natuerlich: "natürlich", harmonisch: "harmonisch", melodisch: "melodisch" }[form]})`;
  }

  const tonleitern = {
    label: "Tonleitern",
    short: "Tonleitern",
    schema(o) {
      return [
        { key: "mode", label: "Aufgabe", kind: "select", options: [["schreiben", "Tonleitern notieren"], ["bestimmen", "Tonleitern bestimmen"], ["gemischt", "gemischt"]] },
        F.count(1, 12),
        { key: "forms", label: "Tonleitern", kind: "checks", options: SCALE_FORMS },
        { key: "maxAcc", label: "Tonarten bis zu wie vielen Vorzeichen", kind: "number", min: 0, max: 7 },
        { key: "direction", label: "Richtung", kind: "select", options: [["auf", "aufwärts"], ["aufab", "auf- und abwärts"]] },
        ...(o.mode !== "bestimmen" ? [{ key: "tonic", label: "Grundton vorgeben", kind: "bool" }] : []),
        { key: "keysig", label: "Vorzeichen", kind: "select", options: [["nein", "als Versetzungszeichen an den Noten"], ["ja", "als Generalvorzeichen (am Anfang der Zeile)"]] },
        { key: "steps", label: "Ganz- und Halbtonschritte", kind: "select", options: [["loesung", "in der Lösung zeigen"], ["aufgabe", "kennzeichnen lassen (und in der Lösung zeigen)"], ["nein", "nicht zeigen"]] },
        ...(o.steps !== "nein" ? [{ key: "stepsPos", label: "Schritt-Klammern", kind: "select", options: [["unten", "unter den Noten"], ["oben", "über den Noten"]] }] : []),
        F.clefs, F.ranges, F.doubles,
      ];
    },
    defaults(level) {
      const g = grade(level);
      const base = { mode: "schreiben", count: 4, clefs: ["violin"], ranges: normRanges(), direction: "auf", tonic: true, keysig: "nein", steps: "loesung", stepsPos: "unten", doubles: false };
      if (g <= 6) return { ...base, forms: ["dur"], maxAcc: 2, count: 3 };
      if (g <= 8) return { ...base, forms: ["dur", "natuerlich"], maxAcc: 3 };
      if (g <= 10) return { ...base, forms: ["dur", "natuerlich", "harmonisch"], maxAcc: 4, clefs: g === 10 ? ["violin", "bass"] : ["violin"] };
      return { ...base, forms: SCALE_FORMS.map((f) => f[0]), maxAcc: 5, clefs: ["violin", "bass"], direction: "aufab" };
    },
    normalize(o) {
      return {
        mode: oneOf(o.mode, ["schreiben", "bestimmen", "gemischt"], "schreiben"),
        count: clamp(asInt(o.count, 4), 1, 12),
        forms: subset(o.forms, SCALE_FORMS.map((f) => f[0]), ["dur"]),
        maxAcc: clamp(asInt(o.maxAcc, 2), 0, 7),
        direction: oneOf(o.direction, ["auf", "aufab"], "auf"),
        tonic: o.tonic === undefined ? true : !!o.tonic,
        keysig: oneOf(o.keysig, ["nein", "ja"], "nein"),
        steps: oneOf(o.steps, ["loesung", "aufgabe", "nein"], "loesung"),
        stepsPos: oneOf(o.stepsPos, ["unten", "oben"], "unten"),
        clefs: subset(o.clefs, CLEF_OPTIONS.map((c) => c[0]), ["violin"]),
        ranges: normRanges(o.ranges),
        doubles: !!o.doubles,
      };
    },
    title: () => "Tonleitern",
    instruction(o) {
      const mark = o.steps === "aufgabe" ? " Kennzeichne die Halbtonschritte." : "";
      const dir = o.direction === "aufab" ? " auf- und abwärts" : "";
      if (o.mode === "bestimmen") return `Bestimme die Tonleitern.${mark}`;
      if (o.mode === "schreiben") return `Notiere die angegebenen Tonleitern${dir}${o.keysig === "ja" ? "" : " mit Versetzungszeichen"}.${mark}`;
      return `Notiere bzw. bestimme die Tonleitern${dir}.${mark}`;
    },
    generate(rng, o) {
      const mode = o.mode === "gemischt" ? rng.pick(["schreiben", "bestimmen"]) : o.mode;
      for (let k = 0; k < 200; k++) {
        const clef = rng.pick(o.clefs);
        const range = o.ranges[clef];
        const form = rng.pick(o.forms);
        const key = { fifths: rng.int(-o.maxAcc, o.maxAcc), mode: form === "dur" ? "dur" : "moll" };
        const t = M.tonic(key);
        let notes = scaleUp(t, form);
        if (o.direction === "aufab") {
          const down = form === "melodisch" ? scaleUp(t, "natuerlich") : notes;
          notes = notes.concat(down.slice(0, -1).reverse());
        }
        if (!o.doubles && notes.some((n) => Math.abs(n.alter) >= 2)) continue;
        // Oktavlage so wählen, dass die Tonleiter in den Tonbereich passt
        const fits = [];
        for (let sh = -4; sh <= 4; sh++) {
          const moved = notes.map((n) => P(n.step, n.alter, n.octave + sh));
          if (moved.every((n) => inRange(n, range))) fits.push(moved);
        }
        if (!fits.length) continue;
        notes = rng.pick(fits);
        const steps = notes.slice(1).map((n, i) => {
          const semis = Math.abs(M.midi(n) - M.midi(notes[i]));
          return { semis, label: STEP_LABEL[semis] || String(semis / 2) };
        });
        const name = scaleName(key, form);
        return {
          type: "tonleitern", mode, clef, notes, steps, form, key, fifths: key.fifths,
          keysig: o.keysig === "ja", showTonic: mode === "bestimmen" || o.tonic, stepsMode: o.steps, stepsPos: o.stepsPos,
          prompt: mode === "schreiben" ? name + (o.direction === "aufab" ? ", auf- und abwärts" : "") : "",
          answer: name,
        };
      }
      throw new Error("Mit diesen Einstellungen lassen sich keine Tonleitern bilden. Bitte den Tonbereich auf mindestens eine Oktave vergrößern oder Doppelvorzeichen erlauben.");
    },
    key: (t) => `${t.form}:${t.fifths}:${t.clef}`,
  };

  // ---------------------------------------------------------------- Kadenzen

  const V = () => root.TW.voicing;
  const LAGE_NAME = { oktav: "Oktavlage", terz: "Terzlage", quint: "Quintlage" };

  const kadenzen = {
    label: "Kadenzen",
    short: "Kadenzen",
    schema(o) {
      const four = o.satz === "vierstimmig";
      const setzen = o.mode !== "bestimmen";
      return [
        { key: "mode", label: "Aufgabe", kind: "select", options: [["setzen", "Kadenz notieren"], ["bestimmen", "Kadenz bestimmen (Funktionen/Stufen eintragen)"], ["gemischt", "gemischt"]] },
        F.count(1, 8),
        { key: "progs", label: "Kadenzen", kind: "checks", columns: 1, options: Object.entries(V().PROGRESSIONS).map(([k, p]) => [k, p.label]) },
        { key: "modes", label: "Tongeschlecht", kind: "checks", options: [["dur", "Dur"], ["moll", "Moll (mit Dur-Dominante)"]] },
        { key: "maxAcc", label: "Tonarten bis zu wie vielen Vorzeichen", kind: "number", min: 0, max: 7 },
        { key: "d7", label: "Dominantseptakkord vor der Tonika", kind: "select", options: [["nein", "nein (D)"], ["ja", "ja (D⁷)"], ["gemischt", "gemischt"]] },
        { key: "labels", label: "Beschriftung", kind: "select", options: [["funktionen", "Funktionen (T, S, D)"], ["stufen", "Stufen (I, IV, V)"]] },
        { key: "satz", label: "Satz", kind: "select", options: [["dreiklaenge", "Dreiklänge ohne Stimmführungsregeln"], ["vierstimmig", "vierstimmig mit Stimmführungsregeln"]] },
        ...(!four ? [{ key: "bass", label: "Bass", kind: "select", options: [["ohne", "ohne Bass (ein System)"], ["vorgegeben", "Bass vorgegeben, Akkorde ergänzen"], ["schreiben", "Bass und Akkorde schreiben"]] }] : []),
        ...(four ? [
          { key: "layout", label: "Satzart", kind: "select", options: [["klavier", "Klaviersatz (3 Stimmen rechts, Bass links)"], ["chor", "Chorsatz (Sopran/Alt, Tenor/Bass)"]] },
          ...(o.layout === "chor" ? [{ key: "spacing", label: "Lage der Oberstimmen", kind: "select", options: [["eng", "enge Lage"], ["weit", "weite Lage"]] }] : []),
          { key: "lage", label: "Anfangslage (Sopran)", kind: "select", options: [["zufall", "zufällig"], ["oktav", "Oktavlage"], ["terz", "Terzlage"], ["quint", "Quintlage"], ["frei", "frei (nicht angeben)"]] },
          ...(setzen ? [{ key: "vorgabe", label: "Vorgegeben", kind: "select", options: [["nichts", "nichts"], ["startbass", "erster Basston"], ["bass", "alle Basstöne"], ["akkord", "erster Akkord"]] }] : []),
          { key: "d7form", label: "D⁷ und Auflösung", kind: "select", options: [["vollstaendig", "D⁷ vollständig → T ohne Quinte"], ["unvollstaendig", "D⁷ ohne Quinte → T vollständig"]] },
          { key: "spDouble", label: "Verdopplung in Sp", kind: "select", options: [["terz", "Terz verdoppeln"], ["grundton", "Grundton verdoppeln"]] },
        ] : []),
        { key: "keysig", label: "Vorzeichen", kind: "select", options: [["ja", "als Generalvorzeichen"], ["nein", "als Versetzungszeichen an den Noten"]] },
        F.doubles,
      ];
    },
    defaults(level) {
      const g = grade(level);
      const base = { mode: "setzen", count: 2, progs: ["grund"], modes: ["dur"], maxAcc: 2, d7: "nein", labels: "funktionen",
        satz: "dreiklaenge", bass: "ohne", layout: "klavier", spacing: "eng", lage: "zufall", vorgabe: "akkord",
        d7form: "vollstaendig", spDouble: "terz", keysig: "ja", doubles: false };
      if (g <= 7) return base;
      if (g <= 9) return { ...base, maxAcc: 3, progs: ["grund", "authentisch", "plagal"], bass: "vorgegeben" };
      if (g <= 10) return { ...base, maxAcc: 3, modes: ["dur", "moll"], satz: "vierstimmig", vorgabe: "akkord" };
      return { ...base, count: 3, maxAcc: 4, modes: ["dur", "moll"], satz: "vierstimmig", progs: ["grund", "erweitert", "sp", "trug"], d7: "gemischt", vorgabe: "startbass" };
    },
    normalize(o) {
      return {
        mode: oneOf(o.mode, ["setzen", "bestimmen", "gemischt"], "setzen"),
        count: clamp(asInt(o.count, 2), 1, 8),
        progs: subset(o.progs, Object.keys(V().PROGRESSIONS), ["grund"]),
        modes: subset(o.modes, ["dur", "moll"], ["dur"]),
        maxAcc: clamp(asInt(o.maxAcc, 2), 0, 7),
        d7: oneOf(o.d7, ["nein", "ja", "gemischt"], "nein"),
        labels: oneOf(o.labels, ["funktionen", "stufen"], "funktionen"),
        satz: oneOf(o.satz, ["dreiklaenge", "vierstimmig"], "dreiklaenge"),
        bass: oneOf(o.bass, ["ohne", "vorgegeben", "schreiben"], "ohne"),
        layout: oneOf(o.layout, ["klavier", "chor"], "klavier"),
        spacing: oneOf(o.spacing, ["eng", "weit"], "eng"),
        lage: oneOf(o.lage, ["zufall", "oktav", "terz", "quint", "frei"], "zufall"),
        vorgabe: oneOf(o.vorgabe, ["nichts", "startbass", "bass", "akkord"], "akkord"),
        d7form: oneOf(o.d7form, ["vollstaendig", "unvollstaendig"], "vollstaendig"),
        spDouble: oneOf(o.spDouble, ["terz", "grundton"], "terz"),
        keysig: oneOf(o.keysig, ["ja", "nein"], "ja"),
        doubles: !!o.doubles,
      };
    },
    title: () => "Kadenzen",
    instruction(o) {
      const what = o.labels === "stufen" ? "Stufen" : "Funktionen";
      if (o.mode === "bestimmen") return `Bestimme die Akkorde der Kadenzen und trage die ${what} ein.`;
      let s;
      if (o.satz === "vierstimmig") {
        s = `Setze die Kadenzen vierstimmig im ${o.layout === "chor" ? "Chorsatz" : "Klaviersatz"}`
          + `${o.layout === "chor" && o.spacing === "weit" ? " (weite Lage)" : " (enge Lage)"}. Achte auf die Stimmführung.`;
      } else {
        s = "Notiere die Akkorde der Kadenzen als Dreiklänge in Grundstellung"
          + (o.bass === "schreiben" ? " und schreibe die Grundtöne in den Bass." : o.bass === "vorgegeben" ? " über dem Bass." : ".");
      }
      return o.mode === "gemischt" ? `${s} Wo die Akkorde schon stehen, trage die ${what} ein.` : s;
    },
    generate(rng, o, ctx) {
      const mode = o.mode === "gemischt" ? rng.pick(["setzen", "bestimmen"]) : o.mode;
      const four = o.satz === "vierstimmig";
      for (let k = 0; k < 200; k++) {
        const progId = rng.pick(o.progs);
        const prog = V().PROGRESSIONS[progId];
        const kmodes = o.modes.filter((m) => !(prog.dur && m === "moll"));
        if (!kmodes.length) continue;
        const kmode = rng.pick(kmodes);
        const key = { fifths: rng.int(-o.maxAcc, o.maxAcc), mode: kmode };
        const withD7 = progId !== "trug" && (o.d7 === "ja" || (o.d7 === "gemischt" && rng.chance(0.5)));
        const fns = prog.fns.map((f, i) => (f === "D" && withD7 && prog.fns[i + 1] === "T" ? "D7" : f));
        const chords = fns.map((f) => V().chordOf(key, f));
        if (!o.doubles && chords.some((c) => c.tones.some((t) => Math.abs(t.alter) >= 2))) continue;
        const minor = kmode === "moll";
        const labels = chords.map((c) => V().label(c, minor, o.labels));
        const names = chords.map((c) => M.chordSymbol(c.root, c.type, 0, ctx && ctx.chordNames));
        const keyName = M.keyName(key);
        const task = { type: "kadenzen", mode, satz: o.satz, key, fifths: key.fifths, keysig: o.keysig === "ja", keyName,
          prog: progId, fns, labels, names, solvable: true, hint: "", answer: labels.join(" – ") };
        if (!four) {
          task.upper = chords.map((c) => V().stacked(c));
          task.bass = o.bass === "ohne" ? null : V().bassLine(chords);
          task.givenUpper = chords.map(() => mode === "bestimmen");
          task.givenBass = chords.map(() => mode === "bestimmen" || o.bass === "vorgegeben");
          task.prompt = keyName;
          return task;
        }
        const lage = o.lage === "zufall" || o.lage === "frei" ? rng.pick(["oktav", "terz", "quint"]) : o.lage;
        const opts = { layout: o.layout, spacing: o.layout === "chor" ? o.spacing : "eng", lage, d7form: o.d7form, spDouble: o.spDouble };
        const res = V().realize(chords, opts);
        if (!res && (mode === "bestimmen" || chords.every((c) => c.safe))) continue; // kein Satz möglich: andere Tonart
        task.layout = o.layout;
        task.lage = lage;
        if (res) { task.voices = res.voices; task.roles = res.roles; }
        else { task.solvable = false; task.voices = null; }
        const vorgabe = mode === "bestimmen" ? "alles" : o.vorgabe;
        task.givenUpper = chords.map((_, i) => vorgabe === "alles" || (vorgabe === "akkord" && i === 0));
        task.givenBass = chords.map((_, i) => vorgabe === "alles" || vorgabe === "bass" || ((vorgabe === "akkord" || vorgabe === "startbass") && i === 0));
        if (!task.solvable) {
          // ohne sicheren Satz nur Grundtöne zeigen, wenn sie vorgegeben sind
          task.bass = V().bassLine(chords);
        }
        const showLage = mode === "setzen" && o.lage !== "frei" && vorgabe !== "akkord";
        task.prompt = keyName + (showLage ? ` · beginne in ${LAGE_NAME[lage]}` : "");
        if (mode === "setzen" && task.solvable && vorgabe !== "akkord") {
          task.hint = o.lage === "frei" ? "Beispiellösung – andere Lagen sind auch richtig" : "Beispiellösung – auch in anderer Oktave richtig";
        }
        return task;
      }
      if (four && mode === "bestimmen" && o.progs.every((id) => V().PROGRESSIONS[id].fns.some((f) => !V().FUNCS[f].safe))) {
        throw new Error("Die Doppeldominante lässt sich im vierstimmigen Satz noch nicht bestimmen lassen (keine sicheren Regeln). Bitte weitere Kadenzen oder Dreiklänge wählen.");
      }
      if (four) {
        throw new Error("Mit diesen Einstellungen lässt sich keine der gewählten Kadenzen regelgerecht setzen "
          + "(z. B. geht ein vollständiger D⁷ in enger Lage nicht in jeder Anfangslage). Bitte eine andere Anfangslage, "
          + "„D⁷ ohne Quinte“, eine andere Verdopplung oder weitere Kadenzen wählen.");
      }
      throw new Error("Mit diesen Einstellungen lässt sich keine Kadenz bilden. Bitte mehr Tonarten oder Doppelvorzeichen erlauben.");
    },
    key: (t) => `${t.prog}:${t.fifths}:${t.key.mode}:${t.fns.join("")}`,
  };

  // ---------------------------------------------------------------- Bausteine und Blätter

  const TYPES = { noten, intervalle, akkorde, rhythmus, tonleitern, kadenzen }; // Reihenfolge nicht ändern (Blattcode)

  // Notenschrift je Baustein: klassisch (Bravura) oder Jazz (Petaluma, handschriftlich)
  const FONT_FIELD = { key: "font", label: "Notenschrift", kind: "select", options: [["klassisch", "klassisch"], ["jazz", "Jazz (handschriftlich, Petaluma)"]] };
  for (const t of Object.values(TYPES)) {
    const schema = t.schema, normalize = t.normalize;
    t.schema = (o) => [...schema(o), FONT_FIELD];
    t.normalize = (o) => ({ ...normalize(o), font: oneOf(o.font, ["klassisch", "jazz"], "klassisch") });
  }
  const TYPE_IDS = Object.keys(TYPES);

  // Eigene Voreinstellungen je Klassenstufe (aus den Einstellungen): { "7": { noten: {…}, … } }.
  // Gespeichert werden nur Abweichungen von den eingebauten Werten.
  let userPresets = {};
  function setPresets(p) { userPresets = p && typeof p === "object" ? p : {}; }
  function presetOpts(type, level, presets) {
    const t = TYPES[type];
    const own = ((presets || userPresets)[String(levelOf(level) || "standard")] || {})[type] || {};
    return t.normalize({ ...t.defaults(level), ...own });
  }
  // Abweichungen von den eingebauten Werten (für Blattcode und gespeicherte Voreinstellungen)
  function optsDiff(type, opts, level) {
    const t = TYPES[type];
    const base = t.normalize(t.defaults(level));
    const cur = t.normalize(opts || {});
    const out = {};
    for (const k of Object.keys(cur)) if (JSON.stringify(cur[k]) !== JSON.stringify(base[k])) out[k] = cur[k];
    return out;
  }

  function newBlock(type, level, rng) {
    const opts = presetOpts(type, level);
    const id = Array.from({ length: 5 }, () => root.TW.random.ALPHABET[Math.floor((rng ? rng.next() : Math.random()) * root.TW.random.ALPHABET.length)]).join("");
    return { id, type, title: "", instruction: "", opts, rerolls: {} };
  }

  // Alle Aufgaben eines Bausteins für eine Gruppe ("A", "B", …)
  function generateBlock(sheet, block, group, ctx) {
    const t = TYPES[block.type];
    if (!t) throw new Error(`Unbekannter Aufgabentyp: ${block.type}`);
    const o = t.normalize(block.opts || {});
    const used = new Set();
    const tasks = [];
    for (let i = 0; i < o.count; i++) {
      const reroll = (block.rerolls && block.rerolls[i]) || 0;
      let task = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        const rng = root.TW.random.derive(sheet.seed, group, block.id, i, reroll, attempt);
        const cand = t.generate(rng, o, ctx || {});
        task = cand;
        if (!used.has(t.key(cand))) break;
      }
      used.add(t.key(task));
      tasks.push(task);
    }
    return tasks;
  }

  // Reihenfolge der Aufgaben auf dem Blatt: Liste der Nummern (fehlende hinten angehängt)
  function taskOrder(block) {
    const n = TYPES[block.type].normalize(block.opts || {}).count;
    const seen = new Set(), out = [];
    for (const v of Array.isArray(block.order) ? block.order : []) {
      const i = Number(v);
      if (Number.isInteger(i) && i >= 0 && i < n && !seen.has(i)) { seen.add(i); out.push(i); }
    }
    for (let i = 0; i < n; i++) if (!seen.has(i)) out.push(i);
    return out;
  }
  // Aufgabe an Position from nach Position to verschieben; gibt die neue order zurück (null = ursprünglich)
  function moveTask(block, from, to) {
    const order = taskOrder(block);
    if (from < 0 || from >= order.length || to < 0 || to >= order.length) return block.order || null;
    const [x] = order.splice(from, 1);
    order.splice(to, 0, x);
    return order.every((v, i) => v === i) ? null : order;
  }

  // Nummerierung eines Blatts: Aufgaben (blocks), erste Nummer (start), Teilaufgaben (tasks)
  const BLOCK_NUMBERING = [["kreis", "1 im Kreis"], ["zahl", "1."], ["roemisch", "I."], ["buchstabe", "A)"], ["keine", "keine"]];
  const TASK_NUMBERING = [["zahl", "1, 2, 3"], ["buchstabe", "a), b), c)"], ["keine", "keine"]];
  function numbering(sheet) {
    const n = (sheet && sheet.numbering) || {};
    return {
      blocks: oneOf(n.blocks, BLOCK_NUMBERING.map((x) => x[0]), "kreis"),
      start: clamp(asInt(n.start, 1), 1, 99),
      tasks: oneOf(n.tasks, TASK_NUMBERING.map((x) => x[0]), "zahl"),
    };
  }
  const roman = (n) => [[50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]
    .reduce((acc, [v, r]) => { while (n >= v) { acc += r; n -= v; } return acc; }, "");
  const letters = (n, upper) => { // 1 → a, 26 → z, 27 → aa
    let s = "";
    for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s;
    return upper ? s.toUpperCase() : s;
  };
  // Beschriftung der Aufgabe an Position bi (ab 0); "" = keine Nummer
  function blockLabel(num, bi) {
    const n = num.start + bi;
    return { kreis: String(n), zahl: `${n}.`, roemisch: `${roman(n)}.`, buchstabe: `${letters(n, true)})`, keine: "" }[num.blocks];
  }
  // Beschriftung der Teilaufgabe an Position i (ab 0)
  function taskLabel(num, i) {
    return { zahl: String(i + 1), buchstabe: `${letters(i + 1)})`, keine: "" }[num.tasks];
  }

  const blockTitle = (b) => b.title || TYPES[b.type].title(TYPES[b.type].normalize(b.opts || {}));
  const blockInstruction = (b) => b.instruction || TYPES[b.type].instruction(TYPES[b.type].normalize(b.opts || {}));
  const GROUPS = ["A", "B", "C", "D", "E", "F"];

  root.TW.tasks = {
    GENERATOR_VERSION, LEVELS, SCALE_FORMS, CLEF_OPTIONS, TYPES, TYPE_IDS, FUNCTIONS, GROUPS, levelOf,
    setPresets, presetOpts, optsDiff, newBlock, taskOrder, moveTask,
    BLOCK_NUMBERING, TASK_NUMBERING, numbering, blockLabel, taskLabel, generateBlock, blockTitle, blockInstruction, chordArtName, normRanges,
  };
})(typeof window !== "undefined" ? window : globalThis);
