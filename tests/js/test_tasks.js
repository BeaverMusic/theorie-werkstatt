(function () {
  const { test, eq, ok } = T;
  const M = TW.theory, R = TW.rhythm, K = TW.tasks;
  const ctx = { style: "", chordNames: "" };
  const sheet = (seed) => ({ seed: seed || "testseed" });
  const block = (type, level, opts, id) => ({ ...K.newBlock(type, level), id: id || "blk01", opts: { ...K.TYPES[type].defaults(level), ...(opts || {}) } });
  const gen = (b, group, seed) => K.generateBlock(sheet(seed), b, group || "A", ctx);

  test("Aufgaben: alle Typen und Stufen lassen sich erzeugen", () => {
    for (const type of K.TYPE_IDS) for (const [level] of K.LEVELS) for (const g of ["A", "B"]) {
      const tasks = gen(block(type, level), g);
      eq(tasks.length, K.TYPES[type].normalize(K.TYPES[type].defaults(level)).count, `${type} ${level}`);
      ok(tasks.every((t) => t.answer), `${type}: Lösung fehlt`);
    }
  });
  test("Aufgaben: gleicher Seed ergibt dieselben Aufgaben, andere Gruppe andere", () => {
    for (const type of K.TYPE_IDS) {
      const b = block(type, 8);
      eq(JSON.stringify(gen(b, "A")), JSON.stringify(gen(b, "A")), type);
      ok(JSON.stringify(gen(b, "A")) !== JSON.stringify(gen(b, "B")), `${type}: Gruppen gleich`);
    }
  });
  test("Aufgaben: Neu würfeln ändert nur die eine Aufgabe", () => {
    const b = block("intervalle", 8);
    const before = gen(b);
    b.rerolls = { 3: 1 };
    const after = gen(b);
    before.forEach((t, i) => {
      if (i === 3) ok(JSON.stringify(t) !== JSON.stringify(after[i]), "Aufgabe 3 unverändert");
      else eq(JSON.stringify(t), JSON.stringify(after[i]), `Aufgabe ${i} verändert`);
    });
  });
  test("Aufgaben: keine doppelten Aufgaben in einem Baustein", () => {
    for (const type of K.TYPE_IDS) for (let s = 0; s < 5; s++) {
      const tasks = gen(block(type, 12), "A", "dup" + s);
      const keys = tasks.map(K.TYPES[type].key);
      eq(new Set(keys).size, keys.length, type);
    }
  });

  test("Noten: Ton im Bereich, Name stimmt, Vorzeichen wie eingestellt", () => {
    for (let s = 0; s < 30; s++) for (const acc of ["keine", "einfach"]) {
      const b = block("noten", 12, { acc, rare: false, count: 20 });
      for (const t of gen(b, "A", "n" + s)) {
        const n = t.notes[0];
        const [lo, hi] = K.normRanges(b.opts.ranges)[t.clef];
        ok(M.diatonic(n) >= lo && M.diatonic(n) <= hi, "außerhalb des Bereichs");
        if (acc === "keine") eq(n.alter, 0);
        ok(!((n.step === 2 || n.step === 6) && n.alter === 1) && !((n.step === 0 || n.step === 3) && n.alter === -1), "eis/his/ces/fes");
        eq(t.answer, M.name(n, { octave: true }));
      }
    }
  });
  test("Noten: Oktavschreibweise mit Hochzahlen", () => {
    const tasks = K.generateBlock(sheet(), block("noten", 12, { octave: true }), "A", { style: "hochzahlen" });
    ok(tasks.every((t) => !t.answer.includes("'")));
  });

  test("Intervalle: Lösung passt zu den Noten (alle Stufen, viele Seeds)", () => {
    let n = 0;
    for (const [level] of K.LEVELS) for (let s = 0; s < 25; s++) for (const layout of ["melodisch", "harmonisch"]) {
      const b = block("intervalle", level, { layout, direction: "beide", mode: "gemischt" });
      const o = K.TYPES.intervalle.normalize(b.opts);
      for (const t of gen(b, "A", "i" + s)) {
        const r = M.intervalBetween(t.notes[0], t.notes[1]);
        eq(r.number, t.n);
        if (o.detail === "fein") {
          eq(r.quality, t.q);
          ok(o.qualities.includes(t.q));
        }
        ok(o.numbers.includes(t.n));
        eq(r.up, t.dir > 0 || t.n === 1);
        for (const p of t.notes) {
          ok(Math.abs(p.alter) < 2, "Doppelvorzeichen ohne Erlaubnis");
          if (o.acc === "keine") eq(p.alter, 0);
          const [lo, hi] = o.ranges[t.clef];
          ok(M.diatonic(p) >= lo && M.diatonic(p) <= hi);
        }
        if (t.mode === "schreiben") eq(t.answer, M.name(t.notes[1]));
        else eq(t.answer, o.detail === "fein" ? M.intervalName(t.n, t.q) : M.INTERVAL_NAMES[t.n - 1]);
        n++;
      }
    }
    ok(n > 500);
  });
  test("Intervalle: mit Doppelvorzeichen kommen auch welche vor", () => {
    let seen = false;
    for (let s = 0; s < 40 && !seen; s++) {
      const b = block("intervalle", 12, { doubles: true, count: 30 });
      seen = gen(b, "A", "d" + s).some((t) => t.notes.some((p) => Math.abs(p.alter) === 2));
    }
    ok(seen);
  });

  test("Akkorde: Grundton, Art und Umkehrung stimmen (frei)", () => {
    for (const [level] of K.LEVELS) for (let s = 0; s < 25; s++) {
      const b = block("akkorde", level, { mode: "gemischt" });
      const o = K.TYPES.akkorde.normalize(b.opts);
      for (const t of gen(b, "A", "a" + s)) {
        const id = M.identifyChord(t.notes);
        eq([id.root.step, id.root.alter, id.type, id.inversion], [t.root.step, t.root.alter, t.chordType, t.inversion]);
        ok(o.triads.concat(o.sevenths7).includes(t.chordType));
        if (o.inversions === "nein") eq(t.inversion, 0);
        for (const p of t.notes) ok(Math.abs(p.alter) < 2);
        if (t.mode === "bestimmen" && o.naming === "art") ok(t.answer.startsWith(K.chordArtName(t.root, t.chordType)));
      }
    }
  });
  test("Akkorde: Akkordsymbole", () => {
    const b = block("akkorde", 12, { naming: "symbol", inversions: "ja" });
    for (let s = 0; s < 20; s++) for (const t of gen(b, "A", "sym" + s)) {
      if (t.mode !== "bestimmen") continue;
      eq(t.answer, M.chordSymbol(t.root, t.chordType, t.inversion, "", t.notes[0]));
    }
  });
  test("Akkorde: Stufen gehören zur Tonart", () => {
    const b = block("akkorde", 12, { naming: "stufe", modes: ["dur", "moll"], maxAcc: 5, sevenths: true, minor: "harmonisch" });
    for (let s = 0; s < 30; s++) for (const t of gen(b, "A", "st" + s)) {
      const key = M.parse(M.tonic(t.key) ? M.name(M.tonic(t.key)) : "c'");
      ok(key);
      const chord = M.degreeChord(t.key, t.degree, M.CHORDS[t.chordType].size === 4, "harmonisch");
      eq(chord.type, t.chordType, `${t.keyName} Stufe ${t.degree}`);
      const classes = (ns) => ns.map((n) => `${n.step}${n.alter}`).sort().join();
      eq(classes(t.notes), classes(chord.notes));
      eq(t.answer.split(",")[0], M.romanNumeral(t.degree, t.chordType, true));
    }
  });
  test("Akkorde: Stufen klein bei Moll und vermindert (Standard), sonst groß", () => {
    eq(M.romanNumeral(2, "moll", true), "ii");
    eq(M.romanNumeral(7, "verm", true), "vii°");
    eq(M.romanNumeral(5, "dur", true), "V");
    eq(M.romanNumeral(5, "dom7", false), "V7");
    eq(M.romanNumeral(1, "maj7", false), "Imaj7");
    eq(K.TYPES.akkorde.normalize({}).caseByQuality, true);
  });
  test("Rhythmus: Lücken lassen keine einzelne Note aus einer Balkengruppe übrig", () => {
    for (const level of [7, 8, 10, 12]) for (let s = 0; s < 40; s++) {
      const b = block("rhythmus", level, { gaps: ["fuellen"], features: ["sechzehntel", "punktierungen", "pausen"], missing: 2, bars: 3 });
      for (const t of gen(b, "A", "bm" + s)) {
        t.bars.forEach((bar, bi) => {
          const gaps = t.gaps.filter((g) => g.bar === bi).map((g) => g.index);
          for (const grp of R.beamGroups(bar, t.meter)) {
            const runs = [];
            let run = 0;
            for (const k of grp) { if (gaps.includes(k)) { runs.push(run); run = 0; } else run++; }
            runs.push(run);
            if (grp.some((k) => gaps.includes(k))) ok(!runs.includes(1), `einzelne Note in ${JSON.stringify(bar.map((e) => e.v))} Lücken ${gaps}`);
          }
        });
      }
    }
  });
  test("Reihenfolge: Teilaufgaben verschieben ändert nur die Position", () => {
    const b = block("noten", 7, { count: 6 });
    eq(K.taskOrder(b), [0, 1, 2, 3, 4, 5]);
    b.order = K.moveTask(b, 0, 3);
    eq(K.taskOrder(b), [1, 2, 3, 0, 4, 5]);
    b.order = K.moveTask(b, 3, 0);
    eq(b.order, null);
    b.order = [5, 9, 5, "x", 2];
    eq(K.taskOrder(b), [5, 2, 0, 1, 3, 4]);
    b.opts.count = 3;
    eq(K.taskOrder(b), [2, 0, 1]);
  });
  test("Nummerierung: Formen, Startnummer und ohne Nummern", () => {
    const num = (n) => K.numbering({ numbering: n });
    eq(num({}), { blocks: "kreis", start: 1, tasks: "zahl" });
    eq(K.blockLabel(num({}), 0), "1");
    eq(K.blockLabel(num({ blocks: "zahl", start: 4 }), 1), "5.");
    eq(K.blockLabel(num({ blocks: "roemisch" }), 13), "XIV.");
    eq(K.blockLabel(num({ blocks: "buchstabe" }), 2), "C)");
    eq(K.blockLabel(num({ blocks: "keine" }), 2), "");
    eq(K.taskLabel(num({ tasks: "buchstabe" }), 0), "a)");
    eq(K.taskLabel(num({ tasks: "buchstabe" }), 26), "aa)");
    eq(K.taskLabel(num({ tasks: "keine" }), 3), "");
    eq(num({ blocks: "quatsch", start: -3, tasks: 7 }), { blocks: "kreis", start: 1, tasks: "zahl" });
  });
  test("Vorzeichen exklusiv: nur Töne mit Vorzeichen, nur ♯, nur ♭", () => {
    for (const [accTypes, ok1] of [["beide", (a) => a !== 0], ["kreuz", (a) => a > 0], ["be", (a) => a < 0]]) {
      for (let s = 0; s < 10; s++) for (const t of gen(block("noten", 8, { acc: "nur", accTypes, count: 20 }), "A", "ex" + s)) {
        ok(ok1(t.notes[0].alter), `${accTypes}: ${TW.theory.name(t.notes[0])}`);
      }
    }
    for (let s = 0; s < 10; s++) for (const t of gen(block("noten", 8, { acc: "einfach", accTypes: "kreuz", count: 20 }), "A", "ek" + s)) ok(t.notes[0].alter >= 0);
    for (let s = 0; s < 10; s++) for (const t of gen(block("intervalle", 9, { acc: "nur", accTypes: "be", count: 12 }), "A", "ei" + s)) {
      ok(t.notes[0].alter < 0, "Startton mit ♭");
      ok(t.notes.every((n) => n.alter <= 0), "keine ♯");
    }
  });
  test("Tonleitern: richtige Töne, Schritte und Namen", () => {
    const WANT = { dur: [2, 2, 1, 2, 2, 2, 1], natuerlich: [2, 1, 2, 2, 1, 2, 2], harmonisch: [2, 1, 2, 2, 1, 3, 1], melodisch: [2, 1, 2, 2, 2, 2, 1] };
    for (const form of Object.keys(WANT)) for (let s = 0; s < 15; s++) {
      const b = block("tonleitern", 12, { forms: [form], direction: "aufab", maxAcc: 6, doubles: true, count: 6, clefs: ["violin", "bass"] });
      for (const t of gen(b, "A", "sc" + s)) {
        eq(t.notes.length, 15);
        const up = t.steps.slice(0, 7).map((x) => x.semis);
        eq(up, WANT[form], `${t.answer} aufwärts`);
        const down = t.steps.slice(7).map((x) => x.semis).reverse();
        eq(down, form === "melodisch" ? WANT.natuerlich : WANT[form], `${t.answer} abwärts`);
        // Stammtöne lückenlos (jede Tonleiter nutzt jeden Stammton genau einmal)
        eq(new Set(t.notes.slice(0, 7).map((n) => n.step)).size, 7);
        eq(t.steps.map((x) => x.label).slice(0, 7).join(" "), WANT[form].map((x) => ({ 1: "½", 2: "1", 3: "1½" }[x])).join(" "));
        const r = b.opts.ranges[t.clef];
        ok(t.notes.every((n) => M.diatonic(n) >= r[0] && M.diatonic(n) <= r[1]), "im Tonbereich");
      }
    }
    const t = gen(block("tonleitern", 12, { forms: ["harmonisch"], maxAcc: 0, count: 1 }), "A", "x")[0];
    eq(t.answer, "a-Moll (harmonisch)");
    eq(t.notes.map((n) => TW.theory.name(n)).slice(0, 8).join(" ").replace(/'/g, "").toLowerCase(), "a h c d e f gis a");
  });
  test("Tonleitern: ohne Doppelvorzeichen, wenn nicht erlaubt", () => {
    for (let s = 0; s < 20; s++) for (const t of gen(block("tonleitern", 12, { forms: ["harmonisch"], maxAcc: 7, count: 8 }), "A", "dd" + s)) {
      ok(t.notes.every((n) => Math.abs(n.alter) < 2), t.answer);
    }
  });
  test("Tonleitern: Schritt-Klammern unter oder über den Noten, ohne Einfluss auf die Aufgaben", () => {
    eq(K.TYPES.tonleitern.normalize({}).stepsPos, "unten");
    eq(K.TYPES.tonleitern.normalize({ stepsPos: "quer" }).stepsPos, "unten");
    const unten = gen(block("tonleitern", 12, { count: 3 }), "A", "pos1");
    const oben = gen(block("tonleitern", 12, { count: 3, stepsPos: "oben" }), "A", "pos1");
    eq(oben[0].stepsPos, "oben");
    eq(JSON.stringify(oben.map((t) => t.notes)), JSON.stringify(unten.map((t) => t.notes)));
  });
  test("Klassenstufen: eigene Voreinstellungen gelten für neue Aufgaben, nicht für den Blattcode", async () => {
    for (const [g] of K.LEVELS) for (const type of K.TYPE_IDS) ok(K.TYPES[type].normalize(K.TYPES[type].defaults(g)).count > 0);
    K.setPresets({ 7: { noten: { count: 5 } } });
    try {
      eq(K.newBlock("noten", 7).opts.count, 5);
      eq(K.newBlock("noten", 8).opts.count, K.TYPES.noten.defaults(8).count);
      const sheet = { seed: "abcd2345", title: "x", groups: 1, level: 7, klasse: "7b", blocks: [K.newBlock("noten", 7)] };
      const back = await TW.sheetcode.decode(await TW.sheetcode.encode(sheet));
      K.setPresets({});
      eq(back.blocks[0].opts.count, 5);
      eq(back.level, 7);
      eq(back.klasse, "7b");
    } finally { K.setPresets({}); }
  });
  test("Akkorde: Funktionen in Dur und Moll", () => {
    const b = block("akkorde", 12, { naming: "funktion", modes: ["dur", "moll"], maxAcc: 3, sevenths: false, inversions: "nein", count: 20 });
    const want = {
      dur: { T: "dur", Sp: "moll", Dp: "moll", S: "dur", D: "dur", Tp: "moll", "D̸⁷": "verm" },
      moll: { t: "moll", tP: "dur", s: "moll", D: "dur", sP: "dur", dP: "dur", "D̸⁷": "verm" },
    };
    let n = 0;
    for (let s = 0; s < 30; s++) for (const t of gen(b, "A", "f" + s)) {
      if (t.mode !== "bestimmen") continue;
      eq(want[t.key.mode][t.answer], t.chordType, `${t.keyName}: ${t.answer}`);
      // Grundton der Tonika
      if (t.answer.toLowerCase() === "t") eq([t.root.step, t.root.alter], [M.tonic(t.key).step, M.tonic(t.key).alter]);
      n++;
    }
    ok(n > 100);
  });
  test("Akkorde: Beispiel a-Moll", () => {
    const k = { fifths: 0, mode: "moll" };
    const names = (ns) => ns.map((x) => M.name(x, { octave: false })).join(" ");
    eq(names(M.degreeChord(k, 3, false, "natuerlich").notes), "c e g");
    eq(names(M.degreeChord(k, 5, false, "harmonisch").notes), "e gis h");
    eq(names(M.degreeChord(k, 7, false, "harmonisch").notes), "gis h d");
    eq(names(M.degreeChord(k, 7, false, "natuerlich").notes), "g h d");
  });

  test("Rhythmus: Takte, Lücken und Taktarten sind stimmig", () => {
    for (const [level] of K.LEVELS) for (let s = 0; s < 25; s++) {
      const b = block("rhythmus", level, { gaps: ["fuellen", "striche", "taktart"], meters: R.METER_IDS });
      const o = K.TYPES.rhythmus.normalize(b.opts);
      for (const t of gen(b, "A", "r" + s)) {
        for (const bar of t.bars) eq(R.ticks(bar), t.meter.bar);
        if (t.gap === "fuellen") {
          eq(t.gaps.length, o.missing);
          for (const g of t.gaps) {
            const e = t.bars[g.bar][g.index];
            ok(!e.trip && !e.tie);
            ok(R.valueFor(e.t, e.rest), "fehlender Wert ist kein einzelner Notenwert");
          }
        }
        if (t.gap === "taktart") {
          const twin = { "2/2": "4/4", "4/4": "2/2" }[t.meter.id];
          for (const id of R.METER_IDS) {
            if (id === t.meter.id || id === twin) continue;
            const m = R.meter(id);
            if (m.bar === t.meter.bar) ok(!R.respectsPulses(t.bars, m), `${t.meter.id} könnte auch ${id} sein`);
          }
        }
      }
    }
  });
  test("Rhythmus: Auswahl enthält die richtige Lösung", () => {
    const b = block("rhythmus", 5, { choices: true });
    for (let s = 0; s < 20; s++) for (const t of gen(b, "A", "c" + s)) {
      if (t.gap !== "fuellen") continue;
      for (const g of t.gaps) {
        const e = t.bars[g.bar][g.index];
        ok(t.choices.some((c) => c.t === e.t && c.rest === e.rest));
      }
      ok(t.choices.length >= 4);
    }
  });

  test("Einstellungen: zufällige Kombinationen führen nie zu Abstürzen", () => {
    const pick = (rng, list) => list.filter(() => rng.chance(0.5));
    let errors = 0;
    for (let s = 0; s < 150; s++) {
      const rng = TW.random.derive("fuzz", s);
      const type = rng.pick(K.TYPE_IDS);
      const t = K.TYPES[type];
      const base = t.defaults(rng.pick(K.LEVELS)[0]);
      const opts = { ...base };
      for (const f of t.schema(t.normalize(base))) {
        if (f.kind === "checks") opts[f.key] = pick(rng, f.options.map((x) => x[0]));
        else if (f.kind === "select") opts[f.key] = rng.pick(f.options)[0];
        else if (f.kind === "bool") opts[f.key] = rng.chance(0.5);
        else if (f.kind === "number") opts[f.key] = rng.int(f.min, f.max);
      }
      try {
        gen({ ...K.newBlock(type, 8), opts }, "A", "fz" + s);
      } catch (e) {
        // Erlaubt sind nur die verständlichen Hinweise auf unpassende Einstellungen
        ok(/lassen sich keine/.test(e.message), `${type}: ${e.message} ${JSON.stringify(opts)}`);
        errors++;
      }
    }
    ok(errors < 40, `zu viele unmögliche Kombinationen: ${errors}`);
  });
})();
