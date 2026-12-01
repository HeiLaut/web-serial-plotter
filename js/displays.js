// Verschiebbare Wertanzeigen (ersetzt die p5.js-Canvas-Fenster der Version 1).
// Position, Schriftgröße, Nachkommastellen und Minimiert-Status werden je
// Kanalname im localStorage gespeichert.

class Displays {
  constructor(container, store) {
    this.container = container;
    this.store = store;
    this.cards = [];
    // Schriftgröße gilt für alle Anzeigen gemeinsam → einheitliche Kartengröße
    this.size = parseInt(localStorage.getItem("wsp.displaySize"), 10) || 32;
    this._applySize();
  }

  _applySize() {
    this.container.style.setProperty("--value-size", this.size + "px");
    localStorage.setItem("wsp.displaySize", this.size);
  }

  /** Schriftgröße aller Anzeigen ändern (delta in px). */
  changeSize(delta) {
    this.size = Math.min(Math.max(this.size + delta, 14), 200);
    this._applySize();
    this.relayout();
  }

  _load(name) {
    try { return JSON.parse(localStorage.getItem("wsp.display." + name)) || {}; }
    catch { return {}; }
  }

  _save(card) {
    const { name, x, y, decimals, minimized } = card;
    localStorage.setItem("wsp.display." + name, JSON.stringify({ x, y, decimals, minimized }));
  }

  /** Karten für die aktuellen Kanäle neu aufbauen. */
  rebuild() {
    this.container.innerHTML = "";
    this.cards = this.store.channels.map((ch, i) => {
      const saved = this._load(ch.name);
      const card = {
        index: i,
        name: ch.name,
        x: saved.x ?? 10 + (i % 6) * 200,
        y: saved.y ?? 10 + Math.floor(i / 6) * 120,
        decimals: saved.decimals ?? 2,
        minimized: saved.minimized ?? false,
      };
      card.el = this._createElement(card, ch.color);
      this.container.appendChild(card.el);
      this._applyLayout(card);
      return card;
    });
    applyI18n(this.container);
  }

  _createElement(card, color) {
    const el = document.createElement("div");
    el.className = "display";
    el.style.setProperty("--ch-color", color);
    el.innerHTML = `
      <div class="display-head">
        <span class="display-name"></span>
        <span class="display-buttons">
          <button data-act="smaller" data-i18n-title="displaySmaller">A−</button>
          <button data-act="bigger" data-i18n-title="displayBigger">A+</button>
          <button data-act="decimals" data-i18n-title="displayDecimals">,00</button>
          <button data-act="offset" data-i18n-title="displayOffset">0</button>
          <button data-act="min" data-i18n-title="displayMin">_</button>
        </span>
      </div>
      <div class="display-value">–</div>`;
    el.querySelector(".display-name").textContent = card.name;
    card.valueEl = el.querySelector(".display-value");
    card.offsetBtn = el.querySelector('[data-act="offset"]');
    card.decBtn = el.querySelector('[data-act="decimals"]');

    el.querySelector(".display-buttons").addEventListener("click", e => {
      const act = e.target.dataset.act;
      if (!act) return;
      e.stopPropagation();
      if (act === "bigger" || act === "smaller") {
        this.changeSize(act === "bigger" ? 6 : -6);
        return;
      }
      if (act === "decimals") card.decimals = (card.decimals + 1) % 5;
      if (act === "min") card.minimized = !card.minimized;
      if (act === "offset") this.store.toggleOffset(card.index);
      this._applyLayout(card);
      this._save(card);
      this.update();
    });

    this._makeDraggable(card, el);
    return el;
  }

  _makeDraggable(card, el) {
    const GRID = 10;
    let start = null;
    el.addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;
      start = { px: e.clientX, py: e.clientY, x: card.x, y: card.y };
      el.setPointerCapture(e.pointerId);
      el.classList.add("dragging");
    });
    el.addEventListener("pointermove", e => {
      if (!start) return;
      card.x = Math.round((start.x + e.clientX - start.px) / GRID) * GRID;
      card.y = Math.round((start.y + e.clientY - start.py) / GRID) * GRID;
      this._applyLayout(card);
    });
    const end = () => {
      if (!start) return;
      start = null;
      el.classList.remove("dragging");
      this._save(card);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  _applyLayout(card) {
    const el = card.el;
    el.classList.toggle("minimized", card.minimized);
    card.decBtn.textContent = card.decimals ? "," + "0".repeat(card.decimals) : "0";
    // innerhalb des Bereichs halten
    const maxX = Math.max(0, this.container.clientWidth - el.offsetWidth);
    const maxY = Math.max(0, this.container.clientHeight - el.offsetHeight);
    const x = Math.min(Math.max(0, card.x), maxX);
    const y = Math.min(Math.max(0, card.y), maxY);
    el.style.transform = `translate(${x}px, ${y}px)`;
  }

  relayout() {
    this.cards.forEach(c => this._applyLayout(c));
  }

  /** Live-Werte aktualisieren. */
  update() {
    for (const card of this.cards) {
      const ch = this.store.channels[card.index];
      if (!ch) continue;
      const txt = formatNumber(this.store.liveValue(card.index), card.decimals);
      if (card.valueEl.textContent !== txt) card.valueEl.textContent = txt;
      card.offsetBtn.classList.toggle("active", ch.offsetActive);
      card.el.classList.toggle("has-offset", ch.offsetActive);
    }
  }
}
