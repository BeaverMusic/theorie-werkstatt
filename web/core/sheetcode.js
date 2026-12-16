/* Blattcode: Ein Blatt als kurze Zeichenkette, mit der es sich exakt wieder erzeugen lässt.

   Enthalten sind Generator-Version, Seed, Titel, Klasse, Gruppen, Kopfzeile, Schreibweisen und die
   Bausteine (nur die Einstellungen, die von der Voreinstellung abweichen). Die Aufgaben selbst
   entstehen beim Einlesen neu aus dem Seed. Der Text wird gepackt (deflate) und in
   URL-sicherem Base64 geschrieben, mit vorangestellter Version: "1." + Daten. */
(function (root) {
  "use strict";

  const K = () => root.TW.tasks;

  // Reihenfolge der Teilaufgaben: ein Zeichen je Aufgabe (bis 62 Aufgaben)
  const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const b64 = {
    enc(bytes) {
      let s = "";
      bytes.forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    dec(text) {
      const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
      return Uint8Array.from(s, (c) => c.charCodeAt(0));
    },
  };

  async function pipe(bytes, stream) {
    const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
    return new Uint8Array(await out.arrayBuffer());
  }
  const canPack = () => typeof CompressionStream !== "undefined";

  // Verglichen wird immer mit den eingebauten Voreinstellungen (nicht mit eigenen), damit der
  // Code auf jedem Rechner dasselbe Blatt ergibt.

  function compact(sheet) {
    const h = sheet.header || {};
    return {
      v: K().GENERATOR_VERSION,
      s: sheet.seed,
      t: sheet.title || "",
      g: Number(sheet.groups) || 1,
      h: [h.name !== false, h.klasse !== false, h.datum !== false].map(Number).join(""),
      o: sheet.octaveStyle || "",
      c: sheet.chordNames || "",
      l: K().levelOf(sheet.level) || 0,
      k: sheet.klasse || "",
      n: (() => { const n = K().numbering(sheet); return n.blocks === "kreis" && n.start === 1 && n.tasks === "zahl" ? 0 : [n.blocks, n.start, n.tasks]; })(),
      b: (sheet.blocks || []).map((b) => {
        const rr = b.rerolls && Object.keys(b.rerolls).length ? b.rerolls : 0;
        const order = K().taskOrder(b);
        const moved = order.some((v, i) => v !== i) ? order.map((v) => DIGITS[v]).join("") : 0;
        // [Kennung, Typ, Einstellungen, Neu gewürfelt, Überschrift, Anweisung, Reihenfolge]; leere Enden weglassen
        const entry = [b.id, K().TYPE_IDS.indexOf(b.type), K().optsDiff(b.type, b.opts, sheet.level), rr, b.title || "", b.instruction || "", moved];
        while (entry.length > 3 && !entry[entry.length - 1]) entry.pop();
        return entry;
      }),
    };
  }

  function expand(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.b)) throw new Error("Der Blattcode ist ungültig.");
    const h = String(data.h || "111");
    const level = K().levelOf(data.l);
    const blocks = data.b.map((e) => {
      const type = K().TYPE_IDS[e[1]];
      if (!type) throw new Error("Der Blattcode enthält einen unbekannten Aufgabentyp.");
      const t = K().TYPES[type];
      const opts = t.normalize({ ...t.defaults(level), ...(e[2] || {}) });
      const block = { id: String(e[0]), type, opts, rerolls: e[3] || {}, title: e[4] || "", instruction: e[5] || "" };
      if (typeof e[6] === "string" && e[6]) block.order = K().taskOrder({ ...block, order: [...e[6]].map((c) => DIGITS.indexOf(c)) });
      return block;
    });
    return {
      seed: String(data.s || ""), title: String(data.t || ""), groups: Math.min(6, Math.max(1, Number(data.g) || 1)),
      header: { name: h[0] !== "0", klasse: h[1] !== "0", datum: h[2] !== "0" },
      octaveStyle: data.o || "", chordNames: data.c || "", level, klasse: String(data.k || ""), blocks,
      numbering: K().numbering(Array.isArray(data.n) ? { numbering: { blocks: data.n[0], start: data.n[1], tasks: data.n[2] } } : {}),
      generatorVersion: Number(data.v) || 0,
    };
  }

  async function encode(sheet) {
    const json = new TextEncoder().encode(JSON.stringify(compact(sheet)));
    if (!canPack()) return "0." + b64.enc(json);
    return "1." + b64.enc(await pipe(json, new CompressionStream("deflate-raw")));
  }

  async function decode(code) {
    const text = String(code || "").trim().replace(/\s+/g, "").replace(/^Blattcode:/i, "");
    const m = text.match(/^([01])\.([A-Za-z0-9_-]+)$/);
    if (!m) throw new Error("Das sieht nicht wie ein Blattcode aus.");
    let bytes;
    try {
      bytes = b64.dec(m[2]);
      if (m[1] === "1") bytes = await pipe(bytes, new DecompressionStream("deflate-raw"));
    } catch (_) {
      throw new Error("Der Blattcode ist unvollständig oder falsch abgeschrieben.");
    }
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { throw new Error("Der Blattcode ist ungültig."); }
    const sheet = expand(data);
    sheet.oldGenerator = sheet.generatorVersion !== K().GENERATOR_VERSION;
    return sheet;
  }

  root.TW = root.TW || {};
  root.TW.sheetcode = { encode, decode, compact, expand };
})(typeof window !== "undefined" ? window : globalThis);
