/* Mini-Testrunner für die JS-Tests (läuft in tests/js/tests.html, auch per Doppelklick). */
(function (root) {
  "use strict";
  const tests = [];
  function test(name, fn) { tests.push({ name, fn }); }

  function fmt(v) {
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }
  function eq(actual, expected, msg) {
    const a = fmt(actual), e = fmt(expected);
    if (a !== e) throw new Error(`${msg ? msg + ": " : ""}erwartet ${e}, bekommen ${a}`);
  }
  function ok(value, msg) {
    if (!value) throw new Error(msg || "Bedingung nicht erfüllt");
  }
  function throws(fn, msg) {
    try { fn(); } catch (_) { return; }
    throw new Error(msg || "Fehler erwartet");
  }

  async function run() {
    const results = [];
    for (const t of tests) {
      try {
        await t.fn();
        results.push({ name: t.name, ok: true });
      } catch (e) {
        results.push({ name: t.name, ok: false, error: String((e && e.message) || e) });
      }
    }
    const failed = results.filter((r) => !r.ok);
    const out = document.getElementById("out");
    if (out) {
      out.innerHTML = `<h1>${failed.length ? "❌" : "✅"} ${results.length - failed.length} von ${results.length} Tests bestanden</h1>`
        + results.map((r) => `<div class="${r.ok ? "ok" : "fail"}">${r.ok ? "✓" : "✗"} ${r.name}${r.ok ? "" : ": " + r.error}</div>`).join("");
    }
    root.__testResults = results;
    root.__testsDone = true;
  }

  root.T = { test, eq, ok, throws, run };
  window.addEventListener("load", () => setTimeout(run, 0));
})(window);
