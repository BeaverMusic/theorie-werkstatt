(function () {
  const { test, eq, ok } = T;
  const R = TW.rhythm;
  const ALL = ["pausen", "sechzehntel", "punktierungen", "haltebogen", "triolen", "synkopen"];

  test("Rhythmus: Taktlängen", () => {
    eq(R.meter("2/4").bar, 48);
    eq(R.meter("3/4").bar, 72);
    eq(R.meter("6/8").bar, 72);
    eq(R.meter("12/8").bar, 144);
    eq(R.meter("2/2").bar, 96);
    eq(R.meter("5/4").bar, 120);
    eq(R.meter("7/8").bar, 84);
    eq(R.meter("7/8", "3+2+2").pulses, [36, 24, 24]);
    eq(R.meter("5/4", "2+3").groups, [2, 3]);
  });
  test("Rhythmus: Notenwerte und Namen", () => {
    eq(R.ev("q.").t, 36);
    eq(R.ev("8t").t, 8);
    eq(R.ev("16r").rest, true);
    eq(R.valueName(R.ev("q.")), "punktierte Viertelnote");
    eq(R.valueName(R.ev("hr")), "Halbe Pause");
    eq(R.valueName(R.ev("8r")), "Achtelpause");
    eq(R.valueName(R.ev("w")), "Ganze Note");
    eq(R.valueFor(36).v, "q");
    eq(R.valueFor(36).dot, 1);
    eq(R.valueFor(30), null);
    eq(R.vfDuration(R.ev("8.r")), "8dr");
  });
  test("Rhythmus: erzeugte Takte haben immer die richtige Länge und nur erlaubte Elemente", () => {
    const combos = [[], ["pausen"], ["sechzehntel"], ["punktierungen"], ["haltebogen"], ["triolen"], ["synkopen"],
      ["sechzehntel", "punktierungen"], ALL];
    let n = 0;
    for (const id of R.METER_IDS) for (const g of [undefined, "2+3", "3+2+2", "2+3+2"]) for (const features of combos) {
      const m = R.meter(id, g);
      for (let s = 0; s < 25; s++) {
        const rng = TW.random.derive("rhythmus", id, g, features.join(","), s);
        const bar = R.generateBar(rng, m, features, features);
        eq(R.ticks(bar), m.bar, `${id} ${features}`);
        for (const f of R.featuresOf([bar], m)) ok(features.includes(f), `${id}: ${f} nicht erlaubt`);
        // Synkopen, Haltebögen und Punktierungen gehen bewusst über Zählzeiten hinweg
        if (!["synkopen", "haltebogen", "punktierungen"].some((f) => features.includes(f))) ok(R.respectsPulses([bar], m), `${id} ${JSON.stringify(bar)}`);
        for (const grp of R.beamGroups(bar, m)) ok(grp.every((k) => !bar[k].rest && (bar[k].v === "8" || bar[k].v === "16")));
        n++;
      }
    }
    ok(n > 1000);
  });
  test("Rhythmus: gewünschte Elemente kommen auch vor", () => {
    for (const f of ["pausen", "sechzehntel", "triolen", "haltebogen"]) {
      const m = R.meter("4/4");
      let seen = false;
      for (let s = 0; s < 10 && !seen; s++) seen = R.featuresOf([R.generateBar(TW.random.derive(f, s), m, [f], [f])]).has(f);
      ok(seen, f);
    }
  });
  test("Rhythmus: Zählzeiten-Prüfung unterscheidet 3/4 und 6/8", () => {
    const a = R.seq("q q q"), b = R.seq("q. q.");
    ok(R.respectsPulses([a], R.meter("3/4")));
    ok(!R.respectsPulses([a], R.meter("6/8")));
    ok(R.respectsPulses([b], R.meter("6/8")));
    ok(!R.respectsPulses([b], R.meter("3/4")));
  });
  test("Rhythmus: Balken je Zählzeit", () => {
    eq(R.beamGroups(R.seq("8 8 8 8 q q"), R.meter("4/4")), [[0, 1], [2, 3]]);
    eq(R.beamGroups(R.seq("8 8 8 8 8 8"), R.meter("6/8")), [[0, 1, 2], [3, 4, 5]]);
    eq(R.beamGroups(R.seq("8 8r 8 q."), R.meter("6/8")), []);
    eq(R.tripletGroups(R.seq("8t 8t 8t q")), [[0, 1, 2]]);
  });
})();
