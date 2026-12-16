/* Musiktheorie: Tonhöhen, Intervalle, Akkorde, Tonarten, Schlüssel.

   Eine Tonhöhe ist { step, alter, octave }:
     step   Stammton 0–6 (c d e f g a h)
     alter  Vorzeichen: -2 Doppel-b, -1 b, 0, +1 Kreuz, +2 Doppelkreuz
     octave Oktave wie in der internationalen Schreibweise: 4 = eingestrichene Oktave (c' = C4)
   Die Oktave hängt am Stammton, nicht am Klang: his (H♯3) gehört zur kleinen Oktave,
   obwohl es wie c' klingt. */
(function (root) {
  "use strict";

  const STEPS = ["c", "d", "e", "f", "g", "a", "h"];
  const STEP_SEMIS = [0, 2, 4, 5, 7, 9, 11];
  const EN_STEPS = ["C", "D", "E", "F", "G", "A", "B"];

  const mod = (n, m) => ((n % m) + m) % m;
  const P = (step, alter, octave) => ({ step, alter: alter || 0, octave });

  // ---------------------------------------------------------------- Tonhöhen

  const diatonic = (p) => p.octave * 7 + p.step; // Stammton-Index (Notenlinien-Position)
  const fromDiatonic = (d, alter) => P(mod(d, 7), alter || 0, Math.floor(d / 7));
  const midi = (p) => 12 * (p.octave + 1) + STEP_SEMIS[p.step] + p.alter;
  const same = (a, b) => a.step === b.step && a.alter === b.alter && a.octave === b.octave;

  // Deutscher Tonname ohne Oktave, klein geschrieben (cis, es, b, heses …)
  function baseName(step, alter) {
    const s = STEPS[step];
    if (alter === 0) return s;
    if (step === 6 && alter === -1) return "b";
    if (alter > 0) return s + "is".repeat(alter);
    if (step === 2) return alter === -1 ? "es" : "eses";
    if (step === 5) return alter === -1 ? "as" : "asas";
    return s + (alter === -1 ? "es" : "eses"); // ces, deses, heses …
  }

  const SUP = { 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵" };
  const SUB = { 1: "₁", 2: "₂" };
  const OCTAVE_NAMES = {
    0: "Subkontraoktave", 1: "Kontraoktave", 2: "große Oktave", 3: "kleine Oktave",
    4: "eingestrichene Oktave", 5: "zweigestrichene Oktave", 6: "dreigestrichene Oktave",
    7: "viergestrichene Oktave", 8: "fünfgestrichene Oktave",
  };

  // Name mit Oktavangabe. style: "" (Striche: C, · C · c · c' · c'') oder "hochzahlen" (C₁ · C · c · c¹ · c²)
  function name(p, opts) {
    const o = opts || {};
    let n = baseName(p.step, p.alter);
    if (o.octave === false) return o.capital ? n[0].toUpperCase() + n.slice(1) : n;
    if (p.octave <= 2) n = n[0].toUpperCase() + n.slice(1);
    const hoch = o.style === "hochzahlen";
    if (p.octave >= 4) n += hoch ? SUP[p.octave - 3] || `^${p.octave - 3}` : "'".repeat(p.octave - 3);
    else if (p.octave <= 1) n += hoch ? SUB[2 - p.octave] || `_${2 - p.octave}` : ",".repeat(2 - p.octave);
    return n;
  }

  // Internationale Schreibweise für Akkordsymbole: C, C♯, D♭, B (= H), B♭ (= B)
  const ACC = { "-2": "𝄫", "-1": "♭", 0: "", 1: "♯", 2: "𝄪" };
  function intlName(step, alter) {
    return EN_STEPS[step] + ACC[alter];
  }
  // Deutsche Schreibweise für Akkordsymbole: C, Cis, Des, H, B, Es …
  function germanSymbolRoot(step, alter) {
    const n = baseName(step, alter);
    return n[0].toUpperCase() + n.slice(1);
  }

  // Liest deutsche Tonnamen mit Oktave: "cis''", "C,", "b¹", "Es", "heses"
  function parse(text) {
    const t = String(text).trim();
    const m = t.match(/^([A-Ha-h])((?:is)*|(?:es)*|s|ses|sas)?((?:'|’)*|,*|[¹²³⁴⁵]|[₁₂])$/);
    if (!m) throw new Error(`Unbekannter Tonname: ${text}`);
    const [, letter, accRaw, marks] = m;
    const lower = letter.toLowerCase();
    let step, alter = 0;
    const acc = accRaw || "";
    if (lower === "b" && !acc) { step = 6; alter = -1; }
    else if (lower === "b") throw new Error(`Unbekannter Tonname: ${text}`);
    else {
      step = STEPS.indexOf(lower);
      if (acc.startsWith("is")) alter = acc.length / 2;
      else if (acc === "s" || acc === "ses" || acc === "sas") {
        const ok = acc === "s" ? step === 2 || step === 5 : acc === "ses" ? step === 2 : step === 5;
        if (!ok) throw new Error(`Unbekannter Tonname: ${text}`);
        alter = acc === "s" ? -1 : -2;
      } else if (acc.startsWith("es")) {
        if (step === 2 || step === 5) throw new Error(`Unbekannter Tonname: ${text}`);
        alter = -acc.length / 2;
      }
    }
    if (Math.abs(alter) > 2) throw new Error(`Unbekannter Tonname: ${text}`);
    const capital = letter === letter.toUpperCase();
    let octave;
    if (/^['’]+$/.test(marks)) octave = 3 + marks.length;
    else if (/^,+$/.test(marks)) octave = 2 - marks.length;
    else if ("¹²³⁴⁵".includes(marks) && marks) octave = 3 + "¹²³⁴⁵".indexOf(marks) + 1;
    else if ("₁₂".includes(marks) && marks) octave = 2 - ("₁₂".indexOf(marks) + 1);
    else octave = capital ? 2 : 3;
    if ((octave <= 2) !== capital) throw new Error(`Groß-/Kleinschreibung passt nicht zur Oktave: ${text}`);
    return P(step, alter, octave);
  }

  // VexFlow-Notenname, z. B. "c#/4", "bb/3"
  function vfKey(p) {
    const acc = p.alter > 0 ? "#".repeat(p.alter) : "b".repeat(-p.alter);
    return `${EN_STEPS[p.step].toLowerCase()}${acc}/${p.octave}`;
  }
  const vfAccidental = (alter) => (alter > 0 ? "#".repeat(alter) : alter < 0 ? "b".repeat(-alter) : "");

  // ---------------------------------------------------------------- Intervalle

  const INTERVAL_NAMES = ["Prime", "Sekunde", "Terz", "Quarte", "Quinte", "Sexte", "Septime", "Oktave",
    "None", "Dezime", "Undezime", "Duodezime", "Tredezime", "Quartdezime", "Doppeloktave"];
  const QUALITY = {
    r: { label: "rein", adj: "reine", short: "r" },
    g: { label: "groß", adj: "große", short: "g" },
    k: { label: "klein", adj: "kleine", short: "k" },
    v: { label: "vermindert", adj: "verminderte", short: "v" },
    "ü": { label: "übermäßig", adj: "übermäßige", short: "ü" },
  };
  const isPerfect = (n) => [0, 3, 4].includes((n - 1) % 7);
  // Erlaubte Qualitäten je Intervallgröße (die Prime kann nicht vermindert sein)
  const qualitiesFor = (n) => (n === 1 ? ["r", "ü"] : isPerfect(n) ? ["v", "r", "ü"] : ["v", "k", "g", "ü"]);

  function semitones(n, q) {
    const simple = (n - 1) % 7;
    const base = STEP_SEMIS[simple] + 12 * Math.floor((n - 1) / 7);
    const delta = isPerfect(n) ? { v: -1, r: 0, "ü": 1 }[q] : { v: -2, k: -1, g: 0, "ü": 1 }[q];
    if (delta === undefined) throw new Error(`Ungültiges Intervall: ${q}${n}`);
    return base + delta;
  }

  // Intervall zwischen zwei Tönen (Reihenfolge egal): { number, quality, semis, up }
  // quality ist null bei Sonderfällen (doppelt vermindert/übermäßig).
  function intervalBetween(a, b) {
    let lo = a, hi = b, up = true;
    if (diatonic(b) < diatonic(a) || (diatonic(b) === diatonic(a) && midi(b) < midi(a))) { lo = b; hi = a; up = false; }
    const number = diatonic(hi) - diatonic(lo) + 1;
    const semis = midi(hi) - midi(lo);
    let quality = null;
    for (const q of qualitiesFor(number)) if (semitones(number, q) === semis) quality = q;
    return { number, quality, semis, up };
  }

  // Ton im Abstand eines Intervalls: dir = +1 aufwärts, -1 abwärts
  function transpose(p, number, quality, dir) {
    const d = dir === -1 ? -1 : 1;
    const target = fromDiatonic(diatonic(p) + d * (number - 1), 0);
    target.alter = midi(p) + d * semitones(number, quality) - midi(target);
    return target;
  }

  function intervalName(number, quality, opts) {
    const o = opts || {};
    const base = INTERVAL_NAMES[number - 1] || `${number}`;
    if (!quality) return base;
    if (o.short) return `${QUALITY[quality].short}${number}`;
    return `${QUALITY[quality].adj} ${base}`;
  }

  // ---------------------------------------------------------------- Akkorde

  // Aufbau über dem Grundton (Grundstellung, enge Lage)
  const CHORDS = {
    dur: { label: "Dur", size: 3, iv: [[3, "g"], [5, "r"]], sym: "", symIntl: "" },
    moll: { label: "Moll", size: 3, iv: [[3, "k"], [5, "r"]], sym: "m", symIntl: "m" },
    verm: { label: "vermindert", size: 3, iv: [[3, "k"], [5, "v"]], sym: "°", symIntl: "dim" },
    uebm: { label: "übermäßig", size: 3, iv: [[3, "g"], [5, "ü"]], sym: "+", symIntl: "aug" },
    dom7: { label: "Dominantseptakkord", alt: "Dur-Moll-Septakkord", size: 4, iv: [[3, "g"], [5, "r"], [7, "k"]], sym: "7", symIntl: "7" },
    maj7: { label: "großer Dur-Septakkord", alt: "Dur mit großer Septime", size: 4, iv: [[3, "g"], [5, "r"], [7, "g"]], sym: "maj7", symIntl: "maj7" },
    moll7: { label: "Moll-Septakkord", alt: "Moll mit kleiner Septime", size: 4, iv: [[3, "k"], [5, "r"], [7, "k"]], sym: "m7", symIntl: "m7" },
    hv7: { label: "halbverminderter Septakkord", alt: "Moll mit verminderter Quinte und kleiner Septime", size: 4, iv: [[3, "k"], [5, "v"], [7, "k"]], sym: "m7♭5", symIntl: "m7♭5" },
    v7: { label: "verminderter Septakkord", size: 4, iv: [[3, "k"], [5, "v"], [7, "v"]], sym: "°7", symIntl: "dim7" },
    mmaj7: { label: "Moll-Septakkord mit großer Septime", alt: "Moll mit großer Septime", size: 4, iv: [[3, "k"], [5, "r"], [7, "g"]], sym: "m(maj7)", symIntl: "m(maj7)" },
    uebmaj7: { label: "übermäßiger Septakkord mit großer Septime", size: 4, iv: [[3, "g"], [5, "ü"], [7, "g"]], sym: "+maj7", symIntl: "+maj7" },
  };
  const TRIADS = ["dur", "moll", "verm", "uebm"];
  const SEVENTHS = ["dom7", "maj7", "moll7", "hv7", "v7", "mmaj7", "uebmaj7"];
  const INVERSIONS = {
    3: [
      { label: "Grundstellung", figure: "" },
      { label: "Sextakkord", figure: "6" },
      { label: "Quartsextakkord", figure: "6/4" },
    ],
    4: [
      { label: "Grundstellung", figure: "7" },
      { label: "Quintsextakkord", figure: "6/5" },
      { label: "Terzquartakkord", figure: "4/3" },
      { label: "Sekundakkord", figure: "2" },
    ],
  };

  // Töne des Akkords von unten nach oben (enge Lage). inversion 0 = Grundstellung.
  function chordNotes(rootNote, type, inversion) {
    const t = CHORDS[type];
    if (!t) throw new Error(`Unbekannter Akkord: ${type}`);
    const notes = [rootNote, ...t.iv.map(([n, q]) => transpose(rootNote, n, q, 1))];
    const inv = inversion || 0;
    for (let i = 0; i < inv; i++) {
      const low = notes.shift();
      notes.push(P(low.step, low.alter, low.octave + 1));
    }
    return notes;
  }

  // Bestimmt Grundton, Art und Umkehrung aus Tönen (beliebige Lage, Verdopplungen erlaubt)
  function identifyChord(notes) {
    const sorted = notes.slice().sort((a, b) => diatonic(a) - diatonic(b) || midi(a) - midi(b));
    const bass = sorted[0];
    const classes = [];
    for (const n of sorted) if (!classes.some((c) => c.step === n.step && c.alter === n.alter)) classes.push(n);
    for (const r of classes) {
      for (const [type, t] of Object.entries(CHORDS)) {
        if (t.size !== classes.length) continue;
        const want = t.iv.map(([n, q]) => transpose(P(r.step, r.alter, 4), n, q, 1));
        const ok = classes.every((c) => (c.step === r.step && c.alter === r.alter)
          || want.some((w) => w.step === c.step && w.alter === c.alter));
        if (!ok) continue;
        const members = [P(r.step, r.alter, 4), ...want];
        const inversion = members.findIndex((m) => m.step === bass.step && m.alter === bass.alter);
        return { root: P(r.step, r.alter, 0), type, inversion };
      }
    }
    return null;
  }

  // Akkordsymbol, z. B. "Cis", "am" wird zu "Am", "H7", "B♭maj7/D". names: "" deutsch, "international"
  function chordSymbol(rootNote, type, inversion, names, bassNote) {
    const intl = names === "international";
    const rootName = intl ? intlName(rootNote.step, rootNote.alter) : germanSymbolRoot(rootNote.step, rootNote.alter);
    let s = rootName + (intl ? CHORDS[type].symIntl : CHORDS[type].sym);
    if (inversion && bassNote) {
      s += "/" + (intl ? intlName(bassNote.step, bassNote.alter) : germanSymbolRoot(bassNote.step, bassNote.alter));
    }
    return s;
  }

  // ---------------------------------------------------------------- Tonarten

  // Vorzeichen: fifths > 0 Kreuze, < 0 Bs (−7 … +7)
  const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // fis cis gis dis ais eis his
  const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // b es as des ges ces fes

  function keySignature(fifths) {
    if (fifths >= 0) return SHARP_ORDER.slice(0, fifths).map((step) => ({ step, alter: 1 }));
    return FLAT_ORDER.slice(0, -fifths).map((step) => ({ step, alter: -1 }));
  }
  function keyAlter(fifths, step) {
    const hit = keySignature(fifths).find((s) => s.step === step);
    return hit ? hit.alter : 0;
  }

  // Grundton der Dur-Tonart mit diesen Vorzeichen (Oktave 4)
  function majorTonic(fifths) {
    let p = P(0, 0, 4);
    for (let i = 0; i < Math.abs(fifths); i++) {
      p = transpose(p, 5, "r", fifths > 0 ? 1 : -1);
      p.octave = 4;
    }
    return p;
  }
  function tonic(key) {
    const t = majorTonic(key.fifths);
    if (key.mode === "moll") {
      const m = transpose(t, 3, "k", -1);
      return P(m.step, m.alter, 4);
    }
    return t;
  }
  function keyName(key) {
    const t = tonic(key);
    const n = baseName(t.step, t.alter);
    return key.mode === "moll" ? `${n}-Moll` : `${n[0].toUpperCase() + n.slice(1)}-Dur`;
  }
  // VexFlow-Tonartangabe (immer über die gleichnamige Dur-Vorzeichnung)
  const VF_MAJOR = { "-7": "Cb", "-6": "Gb", "-5": "Db", "-4": "Ab", "-3": "Eb", "-2": "Bb", "-1": "F", 0: "C",
    1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#" };
  const vfKeySpec = (fifths) => VF_MAJOR[fifths];

  // Tonleiter (7 Töne ab dem Grundton). minor: "natuerlich" oder "harmonisch"
  function scale(key, minor) {
    const t = tonic(key);
    const steps = key.mode === "moll"
      ? [[2, "g"], [3, "k"], [4, "r"], [5, "r"], [6, "k"], [7, minor === "harmonisch" ? "g" : "k"]]
      : [[2, "g"], [3, "g"], [4, "r"], [5, "r"], [6, "g"], [7, "g"]];
    return [t, ...steps.map(([n, q]) => transpose(t, n, q, 1))];
  }

  // Akkord auf einer Stufe (1–7) der Tonart: { root, type, notes }
  function degreeChord(key, degree, seventh, minor) {
    const sc = scale(key, minor);
    const idx = [0, 2, 4, 6].slice(0, seventh ? 4 : 3).map((i) => degree - 1 + i);
    const notes = idx.map((i) => {
      const n = sc[i % 7];
      return P(n.step, n.alter, n.octave + Math.floor(i / 7));
    });
    const id = identifyChord(notes);
    return { root: notes[0], type: id ? id.type : null, notes };
  }

  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  // Stufe als römische Zahl. caseByQuality: Moll/vermindert klein, ° und + angehängt
  function romanNumeral(degree, type, caseByQuality) {
    let r = ROMAN[degree - 1];
    if (!type) return r;
    const t = CHORDS[type];
    const maj = type === "maj7" || type === "mmaj7" || type === "uebmaj7";
    if (!caseByQuality) return r + (t.size === 4 ? (maj ? "maj7" : "7") : "");
    const minorish = ["moll", "verm", "moll7", "hv7", "v7", "mmaj7"].includes(type);
    if (minorish) r = r.toLowerCase();
    if (type === "verm" || type === "v7") r += "°";
    else if (type === "hv7") r += "ø";
    else if (type === "uebm" || type === "uebmaj7") r += "+";
    if (t.size === 4) r += maj ? "maj7" : "7";
    return r;
  }

  // ---------------------------------------------------------------- Schlüssel

  // bottom/top: Stammton-Index der untersten/obersten Notenlinie
  const CLEFS = {
    violin: { label: "Violinschlüssel", vf: "treble", bottom: diatonic(P(2, 0, 4)), top: diatonic(P(3, 0, 5)) },
    bass: { label: "Bassschlüssel", vf: "bass", bottom: diatonic(P(4, 0, 2)), top: diatonic(P(5, 0, 3)) },
    alt: { label: "Bratschenschlüssel", vf: "alto", bottom: diatonic(P(3, 0, 3)), top: diatonic(P(4, 0, 4)) },
  };
  // Anzahl der Hilfslinien für einen Ton in einem Schlüssel
  function ledgerLines(p, clef) {
    const c = CLEFS[clef];
    const d = diatonic(p);
    if (d < c.bottom) return Math.floor((c.bottom - d) / 2);
    if (d > c.top) return Math.floor((d - c.top) / 2);
    return 0;
  }
  // Standard-Tonbereich je Schlüssel (Stammton-Indizes), höchstens zwei Hilfslinien
  const DEFAULT_RANGE = {
    violin: [diatonic(P(5, 0, 3)), diatonic(P(0, 0, 6))], // a – c'''
    bass: [diatonic(P(0, 0, 2)), diatonic(P(2, 0, 4))], // C – e'
    alt: [diatonic(P(1, 0, 3)), diatonic(P(3, 0, 5))], // d – f''
  };

  root.TW = root.TW || {};
  root.TW.theory = {
    STEPS, P, mod, diatonic, fromDiatonic, midi, same, baseName, name, intlName, germanSymbolRoot, parse,
    vfKey, vfAccidental, OCTAVE_NAMES,
    INTERVAL_NAMES, QUALITY, isPerfect, qualitiesFor, semitones, intervalBetween, transpose, intervalName,
    CHORDS, TRIADS, SEVENTHS, INVERSIONS, chordNotes, identifyChord, chordSymbol,
    keySignature, keyAlter, majorTonic, tonic, keyName, vfKeySpec, scale, degreeChord, ROMAN, romanNumeral,
    CLEFS, ledgerLines, DEFAULT_RANGE,
  };
})(typeof window !== "undefined" ? window : globalThis);
