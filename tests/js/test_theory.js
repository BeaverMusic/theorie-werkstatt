(function () {
  const { test, eq, ok, throws } = T;
  const M = TW.theory;
  const { P } = M;
  const N = (s) => M.parse(s);
  const nm = (p) => M.name(p);

  // ------------------------------------------------ Tonnamen
  test("Tonnamen: deutsche Sonderfälle", () => {
    eq(M.baseName(6, -1), "b");
    eq(M.baseName(6, -2), "heses");
    eq(M.baseName(6, 1), "his");
    eq(M.baseName(2, -1), "es");
    eq(M.baseName(2, -2), "eses");
    eq(M.baseName(5, -1), "as");
    eq(M.baseName(5, -2), "asas");
    eq(M.baseName(0, -1), "ces");
    eq(M.baseName(1, -2), "deses");
    eq(M.baseName(3, 2), "fisis");
    eq(M.baseName(0, 1), "cis");
  });
  test("Tonnamen: Oktaven mit Strichen", () => {
    eq(nm(P(0, 0, 4)), "c'");
    eq(nm(P(0, 0, 5)), "c''");
    eq(nm(P(5, 0, 3)), "a");
    eq(nm(P(0, 1, 2)), "Cis");
    eq(nm(P(6, -1, 1)), "B,");
    eq(nm(P(0, 0, 0)), "C,,");
    eq(nm(P(2, -1, 6)), "es'''");
  });
  test("Tonnamen: Oktaven mit Hochzahlen", () => {
    const h = (p) => M.name(p, { style: "hochzahlen" });
    eq(h(P(0, 0, 4)), "c¹");
    eq(h(P(4, 1, 5)), "gis²");
    eq(h(P(5, 0, 1)), "A₁");
    eq(h(P(2, 0, 2)), "E");
  });
  test("Tonnamen: ohne Oktave", () => {
    eq(M.name(P(6, -1, 2), { octave: false }), "b");
    eq(M.name(P(6, 0, 4), { octave: false, capital: true }), "H");
  });
  test("Tonnamen: Einlesen und Ausgeben ergibt dasselbe (alle Töne, beide Schreibweisen)", () => {
    for (let o = 0; o <= 7; o++) for (let s = 0; s < 7; s++) for (let a = -2; a <= 2; a++) {
      const p = P(s, a, o);
      for (const style of ["", "hochzahlen"]) {
        const text = M.name(p, { style });
        ok(M.same(M.parse(text), p), `${text} → ${JSON.stringify(M.parse(text))}`);
      }
    }
  });
  test("Tonnamen: Fehlerhafte Eingaben werden abgelehnt", () => {
    throws(() => N("x'"));
    throws(() => N("ases"));
    throws(() => N("Cis'"));
    throws(() => N("bes"));
  });
  test("Tonhöhen: MIDI und Stammton-Index", () => {
    eq(M.midi(N("c'")), 60);
    eq(M.midi(N("a'")), 69);
    eq(M.midi(N("his")), 60);
    eq(M.midi(N("ces'")), 59);
    eq(M.diatonic(N("his")) + 1, M.diatonic(N("c'")));
  });
  test("VexFlow-Namen", () => {
    eq(M.vfKey(N("cis''")), "c#/5");
    eq(M.vfKey(N("B")), "bb/2");
    eq(M.vfKey(N("h")), "b/3");
    eq(M.vfKey(N("eses'")), "ebb/4");
  });

  // ------------------------------------------------ Intervalle
  test("Intervalle: bekannte Beispiele", () => {
    const iv = (a, b) => { const r = M.intervalBetween(N(a), N(b)); return M.intervalName(r.number, r.quality, { short: true }); };
    eq(iv("c'", "e'"), "g3");
    eq(iv("e'", "c''"), "k6");
    eq(iv("f", "h"), "ü4");
    eq(iv("h", "f'"), "v5");
    eq(iv("c'", "cis'"), "ü1");
    eq(iv("c'", "c'"), "r1");
    eq(iv("c'", "d''"), "g9");
    eq(iv("es'", "g''"), "g10");
    eq(iv("his", "c'"), "v2");
    eq(iv("g'", "c'"), "r5");
    eq(iv("g'", "c''"), "r4");
    eq(iv("c'", "c'''"), "r15");
    eq(iv("e'", "f''"), "k9");
    eq(iv("cis'", "b'"), "v7");
    eq(iv("d'", "a''"), "r12");
  });
  test("Intervalle: Richtung wird erkannt", () => {
    eq(M.intervalBetween(N("g'"), N("c'")).up, false);
    eq(M.intervalBetween(N("c'"), N("g'")).up, true);
  });
  test("Intervalle: Namen", () => {
    eq(M.intervalName(3, "g"), "große Terz");
    eq(M.intervalName(5, "v"), "verminderte Quinte");
    eq(M.intervalName(4, "ü"), "übermäßige Quarte");
    eq(M.intervalName(8, "r"), "reine Oktave");
    eq(M.intervalName(10, "k"), "kleine Dezime");
    eq(M.intervalName(6), "Sexte");
  });
  test("Intervalle: Schreiben und Bestimmen passen zusammen (alle Größen, Qualitäten, Richtungen)", () => {
    let n = 0;
    for (let s = 0; s < 7; s++) for (let a = -1; a <= 1; a++) for (let number = 1; number <= 15; number++) {
      for (const q of M.qualitiesFor(number)) for (const dir of [1, -1]) {
        if (number === 1 && dir === -1) continue;
        const from = P(s, a, 4);
        const to = M.transpose(from, number, q, dir);
        const r = M.intervalBetween(from, to);
        eq([r.number, r.quality, r.semis], [number, q, M.semitones(number, q)], `${M.name(from)} ${dir > 0 ? "auf" : "ab"} ${q}${number} = ${M.name(to)}`);
        eq(Math.abs(M.midi(to) - M.midi(from)), M.semitones(number, q));
        n++;
      }
    }
    ok(n > 1000);
  });
  test("Intervalle: Transponieren liefert richtige Schreibweise", () => {
    eq(nm(M.transpose(N("dis'"), 3, "g", 1)), "fisis'");
    eq(nm(M.transpose(N("f'"), 4, "ü", 1)), "h'");
    eq(nm(M.transpose(N("e'"), 6, "k", -1)), "gis");
    eq(nm(M.transpose(N("c'"), 2, "k", -1)), "h");
    eq(nm(M.transpose(N("as'"), 3, "k", 1)), "ces''");
  });

  // ------------------------------------------------ Akkorde
  const notes = (arr) => arr.map(nm).join(" ");
  test("Akkorde: Grundstellungen", () => {
    eq(notes(M.chordNotes(N("c'"), "dur")), "c' e' g'");
    eq(notes(M.chordNotes(N("d'"), "moll")), "d' f' a'");
    eq(notes(M.chordNotes(N("h"), "verm")), "h d' f'");
    eq(notes(M.chordNotes(N("c'"), "uebm")), "c' e' gis'");
    eq(notes(M.chordNotes(N("g"), "dom7")), "g h d' f'");
    eq(notes(M.chordNotes(N("c'"), "maj7")), "c' e' g' h'");
    eq(notes(M.chordNotes(N("a"), "moll7")), "a c' e' g'");
    eq(notes(M.chordNotes(N("h"), "hv7")), "h d' f' a'");
    eq(notes(M.chordNotes(N("cis'"), "v7")), "cis' e' g' b'");
    eq(notes(M.chordNotes(N("a"), "mmaj7")), "a c' e' gis'");
    eq(notes(M.chordNotes(N("c'"), "uebmaj7")), "c' e' gis' h'");
  });
  test("Akkorde: Umkehrungen", () => {
    eq(notes(M.chordNotes(N("c'"), "dur", 1)), "e' g' c''");
    eq(notes(M.chordNotes(N("c'"), "dur", 2)), "g' c'' e''");
    eq(notes(M.chordNotes(N("g"), "dom7", 1)), "h d' f' g'");
    eq(notes(M.chordNotes(N("g"), "dom7", 2)), "d' f' g' h'");
    eq(notes(M.chordNotes(N("g"), "dom7", 3)), "f' g' h' d''");
    eq(M.INVERSIONS[3][1].label, "Sextakkord");
    eq(M.INVERSIONS[4][3].label, "Sekundakkord");
  });
  test("Akkorde: Bestimmen erkennt Grundton, Art und Umkehrung (alle Arten, Grundtöne, Umkehrungen)", () => {
    for (let s = 0; s < 7; s++) for (let a = -1; a <= 1; a++) for (const type of Object.keys(M.CHORDS)) {
      for (let inv = 0; inv < M.CHORDS[type].size; inv++) {
        const r = P(s, a, 4);
        const id = M.identifyChord(M.chordNotes(r, type, inv));
        ok(id, `${M.name(r)} ${type} ${inv} nicht erkannt`);
        // Der verminderte Septakkord ist symmetrisch, darf aber trotzdem nur einen Grundton haben
        eq([id.root.step, id.root.alter, id.type, id.inversion], [s, a, type, inv], `${M.name(r)} ${type} ${inv}`);
      }
    }
  });
  test("Akkordsymbole: deutsch und international", () => {
    const sym = (r, t, inv, names) => {
      const ns = M.chordNotes(N(r), t, inv);
      return M.chordSymbol(N(r), t, inv, names, ns[0]);
    };
    eq(sym("b", "dur", 0, ""), "B");
    eq(sym("b", "dur", 0, "international"), "B♭");
    eq(sym("h", "dom7", 0, ""), "H7");
    eq(sym("h", "dom7", 0, "international"), "B7");
    eq(sym("fis", "moll", 0, ""), "Fism");
    eq(sym("c'", "dur", 1, ""), "C/E");
    eq(sym("es'", "maj7", 0, ""), "Esmaj7");
    eq(sym("h", "hv7", 0, "international"), "Bm7♭5");
    eq(sym("c'", "verm", 0, ""), "C°");
    eq(sym("c'", "verm", 0, "international"), "Cdim");
  });

  // ------------------------------------------------ Tonarten
  test("Tonarten: Namen aller Dur- und Molltonarten", () => {
    const dur = [], moll = [];
    for (let f = -7; f <= 7; f++) { dur.push(M.keyName({ fifths: f, mode: "dur" })); moll.push(M.keyName({ fifths: f, mode: "moll" })); }
    eq(dur.join(" "), "Ces-Dur Ges-Dur Des-Dur As-Dur Es-Dur B-Dur F-Dur C-Dur G-Dur D-Dur A-Dur E-Dur H-Dur Fis-Dur Cis-Dur");
    eq(moll.join(" "), "as-Moll es-Moll b-Moll f-Moll c-Moll g-Moll d-Moll a-Moll e-Moll h-Moll fis-Moll cis-Moll gis-Moll dis-Moll ais-Moll");
  });
  test("Tonarten: Tonleitern passen zur Vorzeichnung (natürlich Moll)", () => {
    for (let f = -7; f <= 7; f++) for (const mode of ["dur", "moll"]) {
      const sc = M.scale({ fifths: f, mode }, "natuerlich");
      eq(new Set(sc.map((n) => n.step)).size, 7);
      for (const n of sc) eq(n.alter, M.keyAlter(f, n.step), `${M.keyName({ fifths: f, mode })}: ${M.name(n)}`);
    }
  });
  test("Tonarten: harmonisches Moll erhöht die 7. Stufe", () => {
    eq(notes(M.scale({ fifths: 0, mode: "moll" }, "harmonisch")), "a' h' c'' d'' e'' f'' gis''");
    eq(notes(M.scale({ fifths: -3, mode: "moll" }, "harmonisch")), "c' d' es' f' g' as' h'");
  });
  test("Stufen: Dreiklänge und Septakkorde in Dur", () => {
    const k = { fifths: 0, mode: "dur" };
    eq([1, 2, 3, 4, 5, 6, 7].map((d) => M.degreeChord(k, d).type).join(" "), "dur moll moll dur dur moll verm");
    eq([1, 2, 3, 4, 5, 6, 7].map((d) => M.degreeChord(k, d, true).type).join(" "), "maj7 moll7 moll7 maj7 dom7 moll7 hv7");
  });
  test("Stufen: Dreiklänge und Septakkorde in Moll", () => {
    const k = { fifths: 0, mode: "moll" };
    eq([1, 2, 3, 4, 5, 6, 7].map((d) => M.degreeChord(k, d, false, "harmonisch").type).join(" "), "moll verm uebm moll dur dur verm");
    eq([1, 2, 3, 4, 5, 6, 7].map((d) => M.degreeChord(k, d, true, "harmonisch").type).join(" "), "mmaj7 hv7 uebmaj7 moll7 dom7 maj7 v7");
    eq([1, 2, 3, 4, 5, 6, 7].map((d) => M.degreeChord(k, d, false, "natuerlich").type).join(" "), "moll verm dur moll moll dur dur");
  });
  test("Stufen: römische Zahlen", () => {
    eq(M.romanNumeral(2, "moll", true), "ii");
    eq(M.romanNumeral(7, "verm", true), "vii°");
    eq(M.romanNumeral(7, "hv7", true), "viiø7");
    eq(M.romanNumeral(5, "dom7", true), "V7");
    eq(M.romanNumeral(3, "uebm", true), "III+");
    eq(M.romanNumeral(2, "moll", false), "II");
  });

  // ------------------------------------------------ Schlüssel
  test("Schlüssel: Hilfslinien", () => {
    eq(M.ledgerLines(N("c'"), "violin"), 1);
    eq(M.ledgerLines(N("a''"), "violin"), 1);
    eq(M.ledgerLines(N("c'''"), "violin"), 2);
    eq(M.ledgerLines(N("d'"), "violin"), 0);
    eq(M.ledgerLines(N("c'"), "bass"), 1);
    eq(M.ledgerLines(N("C"), "bass"), 2);
    eq(M.ledgerLines(N("c'"), "alt"), 0);
    eq(M.ledgerLines(N("h'"), "alt"), 1);
    eq(M.ledgerLines(N("d''"), "alt"), 2);
  });
})();
