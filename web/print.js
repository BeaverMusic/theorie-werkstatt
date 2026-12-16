/* Druckseite: setzt ein Blatt als A4-Seiten (für den PDF-Export und den Druckdialog)
   oder einen einzelnen Baustein (für den Bildexport).

   print.html?id=<Blatt>&parts=A,A-L,B,B-L   Arbeitsblätter und Lösungen nacheinander
   print.html?id=<Blatt>&block=2&parts=A-L    nur Baustein 3, Gruppe A, mit Lösung */
(async function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  const id = params.get("id") || "";
  const parts = (params.get("parts") || "A").split(",").filter((p) => /^[A-F](-L)?$/.test(p)).slice(0, 12);
  const blockParam = params.get("block");
  const out = document.getElementById("out");
  try {
    // Im App-Fenster weist der gemerkte Zugangsschlüssel die Anfragen aus; beim PDF-Export
    // gibt die App ihn dem unsichtbaren Browser selbst mit.
    let headers = Start.headers();
    try {
      if (!headers["X-App-Key"] && parent !== window && parent.Start) headers = parent.Start.headers();
    } catch (_) { /* egal */ }
    const [sr, br] = await Promise.all([fetch("/api/settings", { headers }), fetch("/api/blaetter/" + encodeURIComponent(id), { headers })]);
    if (!sr.ok) throw new Error("Keine Verbindung zur App");
    if (!br.ok) throw new Error("Blatt nicht gefunden");
    const settings = await sr.json();
    const sheet = await br.json();
    if (blockParam !== null) {
      const [g, l] = (parts[0] || "A").split("-");
      out.classList.add("shot");
      await Sheet.renderBlock(out, sheet, Number(blockParam), { group: g, solution: l === "L", settings, withHeading: params.get("head") !== "0" });
      await document.fonts.ready;
      const r = out.getBoundingClientRect();
      window.__shotRect = { x: r.left + scrollX, y: r.top + scrollY, width: Math.ceil(r.width), height: Math.ceil(r.height) };
    } else {
      const code = await TW.sheetcode.encode(effectiveSheet(sheet, settings)).catch(() => "");
      const errors = [];
      for (const p of parts) {
        const [g, l] = p.split("-");
        const part = document.createElement("div");
        out.appendChild(part);
        const res = await Sheet.render(part, sheet, { group: g, solution: l === "L", settings, code });
        errors.push(...res.errors);
      }
      await document.fonts.ready;
      if (errors.length) window.__printWarnings = errors;
    }
  } catch (err) {
    window.__printError = String((err && err.message) || err);
    out.textContent = "Fehler: " + window.__printError;
  }
  window.__printReady = true;

  // Für den Blattcode zählen die Schreibweisen so, wie sie auf dem Blatt stehen
  function effectiveSheet(sheet, settings) {
    return {
      ...sheet,
      octaveStyle: sheet.octaveStyle != null ? sheet.octaveStyle : settings.octave_style || "",
      chordNames: sheet.chordNames != null ? sheet.chordNames : settings.chord_names || "",
    };
  }
})();
