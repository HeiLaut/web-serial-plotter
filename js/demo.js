// Demo-Modus: erzeugt Testdaten im Sensorbox-Format (gedämpfte Schwingung),
// zum Vorführen und Ausprobieren ohne angeschlossenes Gerät.

class DemoSource {
  constructor(onLine) {
    this.onLine = onLine;
    this.timer = null;
  }

  get running() {
    return this.timer !== null;
  }

  start() {
    if (this.timer) return;
    const t0 = performance.now();
    const f = 0.8, delta = 0.15;
    this.timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const w = 2 * Math.PI * f;
      const env = Math.exp(-delta * t);
      const s = 10 * env * Math.cos(w * t);
      const v = 10 * env * (-delta * Math.cos(w * t) - w * Math.sin(w * t));
      const noise = () => (Math.random() - 0.5) * 0.1;
      const temp = 21 + 0.5 * Math.sin(t / 20) + noise();
      this.onLine(`t,${t.toFixed(3)},s,${(s + noise()).toFixed(3)},v,${(v + noise()).toFixed(3)},T,${temp.toFixed(2)}`);
    }, 20);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}
