// Diagramm mit Plotly: x / y / optional y2 (zweite y-Achse rechts).
// Darstellung wie in der Originalversion, aber mit Plotly.react statt newPlot
// in jedem Frame → Zoom bleibt erhalten, deutlich weniger CPU-Last.

class Plot {
  constructor(el) {
    this.el = el;
    this.initialised = false;
    this.revision = 0;
  }

  _themeVars() {
    const s = getComputedStyle(document.body);
    const v = name => s.getPropertyValue(name).trim();
    return {
      bg: v("--bg"),
      fg: v("--fg"),
      grid: v("--grid"),
      font: parseFloat(v("--plot-font")) || 18,
      line: parseFloat(v("--plot-line")) || 2,
    };
  }

  /**
   * @param {DataStore} store
   * @param {{x:string, y:string, y2:string|null}} sel  Kanalnamen
   * @param {{showPoints:boolean}} opts
   */
  render(store, sel, opts) {
    const th = this._themeVars();
    const names = store.channels.map(c => c.name);
    const ix = names.indexOf(sel.x);
    const iy = names.indexOf(sel.y);
    const iy2 = sel.y2 ? names.indexOf(sel.y2) : -1;
    const colorOf = i => (store.channels[i] ? store.channels[i].color : th.fg);
    const hasY2 = !!sel.y2;
    const traces = [];

    // Gesicherte Messreihen (gestrichelt, darunter gezeichnet)
    for (const run of store.runs) {
      if (!run.visible) continue;
      const rx = run.names.indexOf(sel.x);
      const ry = run.names.indexOf(sel.y);
      const ry2 = hasY2 ? run.names.indexOf(sel.y2) : -1;
      if (rx < 0) continue;
      if (ry >= 0) traces.push({
        x: run.cols[rx], y: run.cols[ry], name: `${run.name}: ${sel.y}`,
        type: "scatter", mode: "lines",
        line: { color: run.color, width: th.line, dash: "dash" }, opacity: 0.8,
      });
      if (ry2 >= 0) traces.push({
        x: run.cols[rx], y: run.cols[ry2], name: `${run.name}: ${sel.y2}`, yaxis: "y2",
        type: "scatter", mode: "lines",
        line: { color: run.color, width: th.line, dash: "dot" }, opacity: 0.8,
      });
    }

    // Aktuelle Messung
    if (ix >= 0 && iy >= 0) traces.push({
      x: store.cols[ix], y: store.cols[iy], name: sel.y,
      type: "scatter", mode: "lines",
      line: { color: colorOf(iy), width: th.line },
    });
    if (ix >= 0 && iy2 >= 0) traces.push({
      x: store.cols[ix], y: store.cols[iy2], name: sel.y2, yaxis: "y2",
      type: "scatter", mode: "lines",
      line: { color: colorOf(iy2), width: th.line },
    });

    // Messwerttabelle als Marker
    if (opts.showPoints && store.points.length) {
      const px = store.pointNames.indexOf(sel.x);
      const py = store.pointNames.indexOf(sel.y);
      const py2 = hasY2 ? store.pointNames.indexOf(sel.y2) : -1;
      const marker = { size: th.font * 0.6, symbol: "circle-open", line: { width: 3 } };
      if (px >= 0 && py >= 0) traces.push({
        x: store.points.map(p => p.values[px]), y: store.points.map(p => p.values[py]),
        name: `● ${sel.y}`, type: "scatter", mode: "markers",
        marker: { ...marker, color: th.fg },
      });
      if (px >= 0 && py2 >= 0) traces.push({
        x: store.points.map(p => p.values[px]), y: store.points.map(p => p.values[py2]),
        name: `● ${sel.y2}`, yaxis: "y2", type: "scatter", mode: "markers",
        marker: { ...marker, color: colorOf(iy2), symbol: "diamond-open" },
      });
    }

    const axis = (title, color) => ({
      // automargin: Platz für Achsentitel richtet sich nach der Breite der Tick-Beschriftung
      automargin: true,
      title: { text: title || "", font: { size: th.font, color: color || th.fg }, standoff: 12 },
      tickfont: { size: th.font, color: color || th.fg },
      gridcolor: th.grid,
      zerolinecolor: th.grid,
      linecolor: th.fg,
    });

    const layout = {
      // Zoom bleibt erhalten, solange sich die Achsenauswahl nicht ändert
      uirevision: `${sel.x}|${sel.y}|${sel.y2}`,
      // Datenarrays werden in-place erweitert → Plotly muss neu einlesen
      datarevision: ++this.revision,
      paper_bgcolor: th.bg,
      plot_bgcolor: th.bg,
      font: { color: th.fg, size: th.font * 0.8 },
      margin: { l: 20, r: 20, t: 20, b: 20 },
      showlegend: traces.length > 1,
      legend: { orientation: "h", y: 1.02, yanchor: "bottom", x: 0, font: { size: th.font * 0.8 } },
      xaxis: axis(sel.x),
      yaxis: axis(sel.y, hasY2 ? colorOf(iy) : null),
      annotations: store.channels.length ? [] : [{
        text: t("noData"), showarrow: false, xref: "paper", yref: "paper",
        x: 0.5, y: 0.5, font: { size: th.font, color: th.fg },
      }],
    };
    if (hasY2) {
      layout.yaxis2 = { ...axis(sel.y2, colorOf(iy2)), overlaying: "y", side: "right", showgrid: false };
    }

    Plotly.react(this.el, traces, layout, {
      displaylogo: false,
      responsive: true,
      locale: LANG,
      modeBarButtonsToRemove: ["select2d", "lasso2d"],
    });
    this.initialised = true;
  }

  resize() {
    if (this.initialised) Plotly.Plots.resize(this.el);
  }

  downloadPng(filename) {
    return Plotly.downloadImage(this.el, { format: "png", width: 1600, height: 900, filename });
  }
}
