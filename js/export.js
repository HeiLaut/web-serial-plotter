// Export: CSV (DE: Semikolon + Dezimalkomma + BOM → Excel öffnet direkt korrekt;
// EN: Komma + Dezimalpunkt) und PNG.

function timestamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function csvCell(v, sep, decimalComma) {
  if (v === undefined || v === null || (typeof v === "number" && !isFinite(v))) return "";
  let s = typeof v === "number" ? String(v) : String(v);
  if (typeof v === "number" && decimalComma) s = s.replace(".", ",");
  if (s.includes(sep) || s.includes('"') || s.includes("\n")) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/** header: string[], columns: Array<Array<number|string>> (spaltenweise) */
function buildCsv(header, columns) {
  const de = LANG === "de";
  const sep = de ? ";" : ",";
  const rows = Math.max(0, ...columns.map(c => c.length));
  const lines = [header.map(h => csvCell(h, sep, false)).join(sep)];
  for (let r = 0; r < rows; r++) {
    lines.push(columns.map(c => csvCell(c[r], sep, de)).join(sep));
  }
  return (de ? "﻿" : "") + lines.join("\r\n") + "\r\n";
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCurrent(store) {
  if (!store.length) return false;
  downloadText(buildCsv(store.channels.map(c => c.name), store.cols), `messung_${timestamp()}.csv`);
  return true;
}

function exportRuns(store) {
  const header = [];
  const cols = [];
  for (const run of store.runs) {
    run.names.forEach((n, i) => { header.push(`${run.name}: ${n}`); cols.push(run.cols[i]); });
  }
  if (store.length) {
    store.channels.forEach((c, i) => { header.push(c.name); cols.push(store.cols[i]); });
  }
  if (!cols.length) return false;
  downloadText(buildCsv(header, cols), `messreihen_${timestamp()}.csv`);
  return true;
}

function exportPoints(store) {
  if (!store.points.length) return false;
  const header = [];
  const cols = [];
  if (store.points.some(p => p.extra !== "")) {
    header.push(store.extraLabel || t("extraValue"));
    cols.push(store.points.map(p => {
      const n = parseFloat(String(p.extra).replace(",", "."));
      return isFinite(n) && /^[-+]?[\d.,]+$/.test(String(p.extra).trim()) ? n : p.extra;
    }));
  }
  store.pointNames.forEach((n, i) => { header.push(n); cols.push(store.points.map(p => p.values[i])); });
  downloadText(buildCsv(header, cols), `messwerte_${timestamp()}.csv`);
  return true;
}
