(function () {
  const { test, eq, ok } = T;
  const K = TW.tasks, C = TW.sheetcode;
  test("Blattcode: Hin und zurück ergibt dieselben Aufgaben", async () => {
    const blocks = [K.newBlock("noten", 5), K.newBlock("intervalle", 12), K.newBlock("akkorde", 8), K.newBlock("rhythmus", 12)];
    blocks[1].rerolls = { 2: 3 };
    blocks[2].title = "Akkorde üben";
    blocks[3].instruction = "Los geht's!";
    blocks[0].order = K.moveTask(blocks[0], 0, 4);
    const sheet = { seed: "abcd2345", title: "Test – Blatt", groups: 2, header: { name: true, klasse: false, datum: true }, octaveStyle: "hochzahlen", chordNames: "", blocks,
      numbering: { blocks: "roemisch", start: 4, tasks: "buchstabe" } };
    const code = await C.encode(sheet);
    ok(/^1\.[A-Za-z0-9_-]+$/.test(code));
    ok(code.length < 700, `Code zu lang: ${code.length}`);
    const back = await C.decode(code);
    eq(back.title, sheet.title);
    eq(back.groups, 2);
    eq(back.header, sheet.header);
    eq(back.octaveStyle, "hochzahlen");
    eq(back.oldGenerator, false);
    eq(back.blocks[2].title, "Akkorde üben");
    eq(back.blocks[3].instruction, "Los geht's!");
    eq(K.taskOrder(back.blocks[0]), K.taskOrder(blocks[0]));
    eq(back.numbering, { blocks: "roemisch", start: 4, tasks: "buchstabe" });
    eq(back.blocks[1].order, undefined);
    for (let i = 0; i < blocks.length; i++) for (const g of ["A", "B"]) {
      eq(JSON.stringify(K.generateBlock(back, back.blocks[i], g, {})), JSON.stringify(K.generateBlock(sheet, blocks[i], g, {})), `Baustein ${i} ${g}`);
    }
  });
  test("Blattcode: kurze Codes bei Standardeinstellungen", async () => {
    const sheet = { seed: "abcd2345", title: "Intervalle", groups: 1, level: 12,
      blocks: [K.newBlock("intervalle", 12), K.newBlock("rhythmus", 12), K.newBlock("akkorde", 12)] };
    const code = await C.encode(sheet);
    ok(code.length < 160, `Code zu lang: ${code.length} ${code}`);
  });
  test("Blattcode: falsche Eingaben werden verständlich abgelehnt", async () => {
    for (const bad of ["", "hallo", "1.!!!", "1.AAAA"]) {
      let msg = "";
      try { await C.decode(bad); } catch (e) { msg = e.message; }
      ok(/Blattcode/.test(msg), `${bad}: ${msg}`);
    }
  });
})();
