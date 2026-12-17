(function () {
  const { test, eq, ok } = T;
  const M = TW.theory, V = TW.voicing, K = TW.tasks;
  const names = (ps) => ps.map((p) => M.name(p)).join(" ");
  const upper = (res) => res.voices.map((v) => names(v.slice(0, 3).reverse())); // von unten nach oben
  const cad = (key, fns) => fns.map((f) => V.chordOf(key, f));
  const C = { fifths: 0, mode: "dur" }, G = { fifths: 1, mode: "dur" }, a = { fifths: 0, mode: "moll" };
  const base = { layout: "klavier", spacing: "eng", d7form: "vollstaendig", spDouble: "terz" };

  test("Kadenz: C-Dur Terzlage im Klaviersatz wie im Lehrbuch", () => {
    const res = V.realize(cad(C, ["T", "S", "D", "T"]), { ...base, lage: "terz" });
    eq(upper(res).join(" | "), "g' c'' e'' | a' c'' f'' | g' h' d'' | g' c'' e''");
    eq(res.voices.map((v) => M.name(v[3]).replace(/[',]/g, "").toLowerCase()).join(" "), "c f g c");
  });
  test("Kadenz: G-Dur Terzlage (gemeinsame Töne liegen)", () => {
    const res = V.realize(cad(G, ["T", "S", "D", "T"]), { ...base, lage: "terz" });
    eq(upper(res).join(" | "), "d' g' h' | e' g' c'' | d' fis' a' | d' g' h'");
  });
  test("Kadenz: Moll mit Dur-Dominante, Leitton steigt, keine übermäßige Sekunde", () => {
    const chords = cad(a, ["T", "S", "D", "T"]);
    eq(chords.map((c) => V.label(c, true, "funktionen")).join(" "), "t s D t");
    eq(chords.map((c) => V.label(c, true, "stufen")).join(" "), "i iv V i");
    eq(names(chords[2].tones.map((t) => M.P(t.step, t.alter, 3))).replace(/'/g, ""), "e gis h");
    for (const lage of ["oktav", "terz", "quint"]) {
      const res = V.realize(chords, { ...base, lage });
      ok(res, lage);
      eq(V.check(chords, res, { ...base, lage }).join("; "), "", lage);
    }
  });
  test("Kadenz: D⁷ vollständig → T ohne Quinte, unvollständig → T vollständig", () => {
    const chords = cad(C, ["T", "S", "D7", "T"]);
    eq(V.label(chords[2], false, "stufen"), "V⁷");
    const full = V.realize(chords, { ...base, lage: "oktav" });
    eq(full.roles[2].slice(0, 3).sort().join(""), "fst");
    eq(full.roles[3].slice(0, 3).sort().join(""), "rrt");
    const part = V.realize(chords, { ...base, lage: "oktav", d7form: "unvollstaendig" });
    eq(part.roles[2].slice(0, 3).sort().join(""), "rst");
    eq(part.roles[3].slice(0, 3).sort().join(""), "frt");
  });
  test("Kadenz: Trugschluss mit verdoppelter Terz in Tp", () => {
    const chords = cad(C, ["T", "S", "D", "Tp"]);
    const res = V.realize(chords, { ...base, lage: "terz" });
    eq(res.roles[3].slice(0, 3).sort().join(""), "ftt");
    eq(V.check(chords, res, { ...base, lage: "terz" }).join("; "), "");
  });
  test("Kadenz: jeder gefundene Satz ist regelgerecht; Grundkadenzen gehen in allen Tonarten und Lagen", () => {
    const progs = Object.entries(V.PROGRESSIONS).filter(([id]) => id !== "dd");
    const layouts = [["klavier", "eng"], ["chor", "eng"], ["chor", "weit"]];
    let n = 0, found = 0;
    const fails = [], missing = [];
    for (const [id, p] of progs) for (const mode of ["dur", "moll"]) {
      if (p.dur && mode === "moll") continue;
      for (let f = -7; f <= 7; f++) for (const d7 of [false, true]) {
        if (d7 && id === "trug") continue;
        const fns = p.fns.map((x, i) => (x === "D" && d7 && p.fns[i + 1] === "T" ? "D7" : x));
        const chords = cad({ fifths: f, mode }, fns);
        for (const [layout, spacing] of layouts) for (const lage of ["oktav", "terz", "quint"])
          for (const d7form of ["vollstaendig", "unvollstaendig"]) for (const spDouble of ["terz", "grundton"]) {
            const o = { layout, spacing, lage, d7form, spDouble };
            const res = V.realize(chords, o);
            n++;
            if (!res) {
              if (layout === "klavier" && !d7 && ["grund", "authentisch", "plagal", "erweitert"].includes(id)) missing.push(`${id} ${f} ${mode} ${lage}`);
              continue;
            }
            found++;
            const errs = V.check(chords, res, o);
            if (errs.length) fails.push(`${id} ${f} ${mode} ${layout} ${lage}: ${errs.join(", ")}`);
          }
      }
    }
    ok(found > 0.8 * n, `nur ${found} von ${n} gesetzt`);
    eq(fails.slice(0, 8).join("\n"), "", `${fails.length} Regelverstöße`);
    eq(missing.slice(0, 8).join("\n"), "", `${missing.length} Grundkadenzen ohne Satz`);
  });
  test("Kadenz: unmögliche Lage → andere Tonart oder verständliche Meldung", () => {
    const blk = { ...K.newBlock("kadenzen", 12), id: "kad03" };
    blk.opts = { ...blk.opts, satz: "vierstimmig", progs: ["grund"], d7: "ja", d7form: "vollstaendig", lage: "quint", count: 1 };
    let msg = "";
    try { K.generateBlock({ seed: "x1234567" }, blk, "A", {}); } catch (e) { msg = e.message; }
    ok(/Anfangslage/.test(msg), msg);
    blk.opts.lage = "zufall";
    ok(K.generateBlock({ seed: "x1234567" }, blk, "A", {})[0].voices, "zufällige Lage findet einen Satz");
  });
  test("Kadenz: Doppeldominante ohne automatische Lösung im vierstimmigen Satz", () => {
    const chords = cad(C, ["T", "S", "DD", "D", "T"]);
    eq(V.realize(chords, { ...base, lage: "terz" }), null);
    eq(names(V.stacked(chords[2])), "d' fis' a'");
    const blk = { ...K.newBlock("kadenzen", 12), id: "kad01" };
    blk.opts = { ...blk.opts, progs: ["dd"], satz: "vierstimmig", mode: "setzen", count: 2 };
    const tasks = K.generateBlock({ seed: "dd123456" }, blk, "A", {});
    ok(tasks.every((t) => t.solvable === false && !t.voices), "Lösung durch die Lehrkraft");
    blk.opts.satz = "dreiklaenge";
    ok(K.generateBlock({ seed: "dd123456" }, blk, "A", {}).every((t) => t.solvable && t.upper.length === 5));
  });
  test("Kadenz: Aufgaben mit allen Vorgaben erzeugen", () => {
    for (const satz of ["dreiklaenge", "vierstimmig"]) for (const mode of ["setzen", "bestimmen", "gemischt"])
      for (const vorgabe of ["nichts", "startbass", "bass", "akkord"]) for (const layout of ["klavier", "chor"]) {
        const blk = { ...K.newBlock("kadenzen", 12), id: "kad02" };
        blk.opts = { ...blk.opts, satz, mode, vorgabe, layout, bass: "vorgegeben", progs: ["grund", "erweitert", "sp", "trug"], modes: ["dur", "moll"], maxAcc: 7, count: 6 };
        for (const t of K.generateBlock({ seed: `k${satz}${mode}${vorgabe}` }, blk, "B", {})) {
          ok(t.answer && t.labels.length === t.fns.length, "Beschriftung");
          if (t.mode === "bestimmen") ok(t.givenUpper.every(Boolean), "bestimmen: alles vorgegeben");
          if (satz === "vierstimmig" && t.mode === "setzen") {
            eq(t.givenUpper[0], vorgabe === "akkord");
            eq(t.givenBass.filter(Boolean).length, vorgabe === "bass" ? t.fns.length : vorgabe === "nichts" ? 0 : 1);
            ok(t.voices, "Satz vorhanden");
          }
        }
      }
  });
  test("Kadenz: Blattcode enthält die Einstellungen", async () => {
    const blk = { ...K.newBlock("kadenzen", 12), id: "kad04" };
    blk.opts = { ...blk.opts, satz: "vierstimmig", layout: "chor", spacing: "weit", lage: "terz", vorgabe: "bass", labels: "stufen" };
    const sheet = { seed: "kode2345", title: "x", groups: 2, blocks: [blk] };
    const back = await TW.sheetcode.decode(await TW.sheetcode.encode(sheet));
    eq(back.blocks[0].type, "kadenzen");
    eq(JSON.stringify(K.generateBlock(back, back.blocks[0], "B", {})), JSON.stringify(K.generateBlock(sheet, blk, "B", {})));
  });
})();
