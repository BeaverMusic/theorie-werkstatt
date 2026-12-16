(function () {
  const { test, eq, ok } = T;
  const R = TW.random;

  test("Zufall: gleicher Seed ergibt gleiche Folge", () => {
    const a = R.derive("abc", "A", 1, 0), b = R.derive("abc", "A", 1, 0);
    for (let i = 0; i < 50; i++) eq(a.next(), b.next());
  });
  test("Zufall: andere Teile ergeben andere Folge", () => {
    const a = R.derive("abc", "A", 1, 0), b = R.derive("abc", "A", 1, 1);
    let same = 0;
    for (let i = 0; i < 20; i++) if (a.next() === b.next()) same++;
    ok(same < 3);
  });
  test("Zufall: int, pick, weighted bleiben im Bereich", () => {
    const r = R.Rng(42);
    for (let i = 0; i < 500; i++) {
      const n = r.int(3, 7);
      ok(n >= 3 && n <= 7 && Number.isInteger(n));
      ok(["a", "b"].includes(r.pick(["a", "b"])));
      eq(r.weighted([["x", 0], ["y", 1]]), "y");
    }
  });
  test("Zufall: newSeed hat 8 Zeichen aus dem Alphabet", () => {
    const s = R.newSeed();
    eq(s.length, 8);
    ok([...s].every((c) => R.ALPHABET.includes(c)));
  });
})();
