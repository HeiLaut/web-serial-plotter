// Datenmodell: Kanäle, aktuelle Messung, gesicherte Messreihen, Messwerttabelle.
// Eingangsformat pro Zeile: name0,wert0,name1,wert1,...

const PALETTE = [
  "#3c9eff", "#ff445d", "#e0b000", "#2fb380", "#9b6bff",
  "#ff8a3d", "#00b5c8", "#d6489c", "#7a8a99", "#8bc34a",
  "#5c6bc0", "#a1887f",
];

const RUN_PALETTE = ["#7a8a99", "#ff8a3d", "#9b6bff", "#00b5c8", "#d6489c", "#8bc34a", "#a1887f", "#5c6bc0"];

/** Zeile parsen → {names, values} oder null bei ungültiger Zeile. */
function parseLine(line) {
  const parts = line.split(",");
  if (parts.length < 2 || parts.length % 2 !== 0) return null;
  const names = [];
  const values = [];
  for (let i = 0; i < parts.length; i += 2) {
    const name = parts[i].trim();
    const value = parseFloat(parts[i + 1]);
    if (!name || !isFinite(value)) return null;
    names.push(name);
    values.push(value);
  }
  return { names, values };
}

class DataStore {
  constructor() {
    this.channels = [];      // [{name, color, offset, offsetActive, lastRaw}]
    this.cols = [];          // aktuelle Messung, eine Spalte je Kanal (Werte nach Offset)
    this.runs = [];          // [{name, color, names, cols, visible}]
    this.points = [];        // Messwerttabelle: [{extra, values:[...]}]
    this.pointNames = [];    // Kanalnamen zur Tabelle
    this.extraLabel = "";
    this.maxPoints = 1000;   // 0 = unbegrenzt
    this.recording = true;
    this.sampleInterval = 0; // ms zwischen gespeicherten Werten, 0 = jeden Wert übernehmen
    this._nextSample = 0;
    this.dirty = true;       // Diagramm muss neu gezeichnet werden
    this.onChannelsChanged = () => {};

    this._candidateKey = null;  // Schutz gegen einzelne gestörte Zeilen
    this._candidateCount = 0;
  }

  get key() {
    return this.channels.map(c => c.name).join("\u0000");
  }

  get length() {
    return this.cols.length ? this.cols[0].length : 0;
  }

  ingestLine(line) {
    const parsed = parseLine(line);
    if (!parsed) return;
    const key = parsed.names.join("\u0000");

    if (key !== this.key) {
      // Neues Kanallayout erst übernehmen, wenn es 3× hintereinander kommt
      // (oder noch gar keine Kanäle existieren).
      if (key === this._candidateKey) this._candidateCount++;
      else { this._candidateKey = key; this._candidateCount = 1; }
      if (this.channels.length && this._candidateCount < 3) return;
      this._setChannels(parsed.names);
    }
    this._candidateKey = null;

    const n = this.channels.length;
    for (let i = 0; i < n; i++) this.channels[i].lastRaw = parsed.values[i];
    if (!this.recording) return;

    // Messrate begrenzen: nur alle sampleInterval ms einen Wert speichern
    if (this.sampleInterval > 0) {
      const now = performance.now();
      if (now < this._nextSample) return;
      this._nextSample += this.sampleInterval;
      if (now - this._nextSample > this.sampleInterval) this._nextSample = now + this.sampleInterval;
    }

    for (let i = 0; i < n; i++) {
      const ch = this.channels[i];
      this.cols[i].push(parsed.values[i] - (ch.offsetActive ? ch.offset : 0));
    }
    this._trim();
    this.dirty = true;
  }

  _setChannels(names) {
    this.channels = names.map((name, i) => ({
      name,
      color: PALETTE[i % PALETTE.length],
      offset: 0,
      offsetActive: false,
      lastRaw: NaN,
    }));
    this.cols = names.map(() => []);
    this.dirty = true;
    this.onChannelsChanged();
  }

  _trim() {
    const max = this.maxPoints > 0 ? this.maxPoints : 500000;
    const excess = this.length - max;
    if (excess > 0) this.cols.forEach(c => c.splice(0, excess));
  }

  setSampleInterval(ms) {
    this.sampleInterval = ms;
    this._nextSample = 0;
  }

  setMaxPoints(n) {
    this.maxPoints = n;
    this._trim();
    this.dirty = true;
  }

  /** Aktueller Anzeigewert eines Kanals (live, auch während Pause). */
  liveValue(i) {
    const ch = this.channels[i];
    if (!ch) return NaN;
    return ch.lastRaw - (ch.offsetActive ? ch.offset : 0);
  }

  toggleOffset(i) {
    const ch = this.channels[i];
    if (!ch) return;
    if (ch.offsetActive) {
      ch.offsetActive = false;
      ch.offset = 0;
    } else if (isFinite(ch.lastRaw)) {
      ch.offsetActive = true;
      ch.offset = ch.lastRaw;
    }
  }

  /** Neustart: Nullpunkt des Kanals i auf aktuellen Wert setzen, Daten löschen. */
  restartAt(i) {
    const ch = this.channels[i];
    if (ch && isFinite(ch.lastRaw)) {
      ch.offset = ch.lastRaw;
      ch.offsetActive = true;
    }
    this.clear();
  }

  clear() {
    this._nextSample = 0;
    this.cols = this.channels.map(() => []);
    this.dirty = true;
  }

  saveRun(name) {
    if (!this.length) return null;
    const run = {
      name,
      color: RUN_PALETTE[this.runs.length % RUN_PALETTE.length],
      names: this.channels.map(c => c.name),
      cols: this.cols.map(c => c.slice()),
      visible: true,
    };
    this.runs.push(run);
    this.clear();
    return run;
  }

  deleteRun(idx) {
    this.runs.splice(idx, 1);
    this.dirty = true;
  }

  capturePoint(extra) {
    if (!this.channels.length) return false;
    const names = this.channels.map(c => c.name);
    if (names.join("\u0000") !== this.pointNames.join("\u0000")) {
      // Neues Gerät/Kanäle: bisherige Tabelle passt nicht mehr
      if (this.points.length && this.pointNames.length) this.points = [];
      this.pointNames = names;
    }
    this.points.push({ extra, values: this.channels.map((_, i) => this.liveValue(i)) });
    this.dirty = true;
    return true;
  }

  deletePoint(idx) {
    this.points.splice(idx, 1);
    this.dirty = true;
  }

  clearPoints() {
    this.points = [];
    this.dirty = true;
  }
}
