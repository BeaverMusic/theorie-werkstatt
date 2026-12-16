/* Zufall mit Seed: Dieselben Startwerte ergeben immer dieselben Aufgaben.

   Jede Aufgabe bekommt ihren eigenen Zufallsstrom, abgeleitet aus dem Seed des Blatts,
   der Gruppe (A, B, …), dem Baustein und der Nummer der Aufgabe. So lässt sich eine einzelne
   Aufgabe neu würfeln, ohne dass sich die anderen ändern. */
(function (root) {
  "use strict";

  // 32-Bit-Hash einer Zeichenkette (cyrb53, auf 32 Bit gekürzt)
  function hash(text) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 ^ h1) >>> 0;
  }

  // Zufallszahlen (mulberry32) mit bequemen Hilfen
  function Rng(seed) {
    let a = (typeof seed === "number" ? seed : hash(seed)) >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rng = {
      next,
      // ganze Zahl von lo bis hi (beide einschließlich)
      int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      chance(p) { return next() < p; },
      pick(list) {
        if (!list.length) throw new Error("Leere Auswahl");
        return list[Math.floor(next() * list.length)];
      },
      // Auswahl nach Gewicht: items = [[wert, gewicht], …]
      weighted(items) {
        const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
        if (total <= 0) throw new Error("Leere Auswahl");
        let r = next() * total;
        for (const [v, w] of items) {
          r -= Math.max(0, w);
          if (r < 0) return v;
        }
        return items[items.length - 1][0];
      },
      shuffle(list) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
      },
    };
    return rng;
  }

  // Zufallsstrom aus mehreren Teilen, z. B. derive(seed, "A", blockId, 3, reroll)
  function derive(...parts) {
    return Rng(hash(parts.join("␟")));
  }

  // Neuer zufälliger Seed (für ein neues Blatt): 8 Zeichen aus einem lesbaren Alphabet
  const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
  function newSeed() {
    const buf = new Uint32Array(8);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(buf);
    else for (let i = 0; i < 8; i++) buf[i] = Math.floor(Math.random() * 4294967296);
    return Array.from(buf, (n) => ALPHABET[n % ALPHABET.length]).join("");
  }

  root.TW = root.TW || {};
  root.TW.random = { hash, Rng, derive, newSeed, ALPHABET };
})(typeof window !== "undefined" ? window : globalThis);
