// Verdrahtung der Oberfläche.

(() => {
  const $ = id => document.getElementById(id);
  const store = new DataStore();
  const plot = new Plot($("plot"));
  const displays = new Displays($("displays"), store);

  const state = {
    sel: { x: null, y: null, y2: null },   // Kanalnamen
    paused: false,
    statusKey: "statusNone",
    statusDetail: "",
    lastPlot: 0,
  };

  // ---------- Status ----------
  function setStatus(key, detail = "") {
    state.statusKey = key;
    state.statusDetail = detail;
    renderStatus();
  }
  function renderStatus() {
    const el = $("status");
    el.textContent = t(state.statusKey) + (state.statusDetail ? `: ${state.statusDetail}` : "");
    el.dataset.state = state.statusKey;
    const connected = serial.isOpen;
    $("btnConnect").hidden = connected;
    $("btnDisconnect").hidden = !connected;
    $("btnDemo").textContent = demo.running ? t("demoStop") : t("demo");
  }

  // ---------- Datenquellen ----------
  const onLine = line => store.ingestLine(line);
  const serial = new SerialConnection({
    onLine,
    onStatus: (s, detail) => {
      const map = { connected: "statusConnected", closed: "statusClosed", lost: "statusLost", error: "statusError" };
      setStatus(map[s] || "statusNone", detail);
    },
  });
  const demo = new DemoSource(onLine);

  const baudSel = $("baud");
  baudSel.value = localStorage.getItem("wsp.baud") || "115200";
  baudSel.addEventListener("change", () => localStorage.setItem("wsp.baud", baudSel.value));

  $("btnConnect").addEventListener("click", async () => {
    if (demo.running) { demo.stop(); }
    try {
      await serial.requestAndOpen(parseInt(baudSel.value, 10));
    } catch (e) {
      if (e.name !== "NotFoundError") setStatus("statusError", e.message); // NotFound = Dialog abgebrochen
    }
  });
  $("btnDisconnect").addEventListener("click", () => serial.close());
  $("btnDemo").addEventListener("click", async () => {
    if (demo.running) {
      demo.stop();
      setStatus("statusNone");
    } else {
      if (serial.isOpen) await serial.close();
      demo.start();
      setStatus("statusDemo");
    }
  });

  // ---------- Achsenauswahl ----------
  function fillSelect(sel, withNone) {
    sel.innerHTML = "";
    if (withNone) sel.add(new Option(t("notSelected"), ""));
    store.channels.forEach((c, i) => sel.add(new Option(`${i}: ${c.name}`, c.name)));
  }

  function onChannelsChanged() {
    const names = store.channels.map(c => c.name);
    const saved = JSON.parse(localStorage.getItem("wsp.axes") || "{}");
    const pick = (cur, stored, fallback) =>
      names.includes(cur) ? cur : names.includes(stored) ? stored : fallback;
    state.sel.x = pick(state.sel.x, saved.x, names[0]);
    state.sel.y = pick(state.sel.y, saved.y, names[1] ?? names[0]);
    state.sel.y2 = state.sel.y2 && names.includes(state.sel.y2) ? state.sel.y2
      : (saved.y2 && names.includes(saved.y2) ? saved.y2 : null);
    fillSelect($("selX"), false);
    fillSelect($("selY"), false);
    fillSelect($("selY2"), true);
    $("selX").value = state.sel.x;
    $("selY").value = state.sel.y;
    $("selY2").value = state.sel.y2 || "";
    displays.rebuild();
    renderPoints();
  }
  store.onChannelsChanged = onChannelsChanged;

  function axisChanged() {
    state.sel.x = $("selX").value;
    state.sel.y = $("selY").value;
    state.sel.y2 = $("selY2").value || null;
    localStorage.setItem("wsp.axes", JSON.stringify(state.sel));
    store.dirty = true;
  }
  ["selX", "selY", "selY2"].forEach(id => $(id).addEventListener("change", axisChanged));

  // ---------- Datenpunkte ----------
  const maxPts = $("maxPoints");
  const unlimited = $("unlimited");
  maxPts.value = localStorage.getItem("wsp.maxPoints") || "1000";
  unlimited.checked = localStorage.getItem("wsp.unlimited") === "1";
  function applyMaxPoints() {
    maxPts.disabled = unlimited.checked;
    $("maxPointsVal").textContent = unlimited.checked ? "∞" : maxPts.value;
    store.setMaxPoints(unlimited.checked ? 0 : parseInt(maxPts.value, 10));
    localStorage.setItem("wsp.maxPoints", maxPts.value);
    localStorage.setItem("wsp.unlimited", unlimited.checked ? "1" : "0");
  }
  maxPts.addEventListener("input", applyMaxPoints);

  const rateSel = $("sampleRate");
  rateSel.value = localStorage.getItem("wsp.sampleRate") || "0";
  function applySampleRate() {
    store.setSampleInterval(parseInt(rateSel.value, 10) || 0);
    localStorage.setItem("wsp.sampleRate", rateSel.value);
  }
  rateSel.addEventListener("change", applySampleRate);
  applySampleRate();
  unlimited.addEventListener("change", applyMaxPoints);

  // ---------- Steuerung ----------
  function togglePause() {
    state.paused = !state.paused;
    store.recording = !state.paused;
    $("btnPause").dataset.i18n = state.paused ? "run" : "pause";
    $("btnPause").textContent = t($("btnPause").dataset.i18n);
    $("btnPause").classList.toggle("active", state.paused);
    store.dirty = true;
  }
  function resetData() {
    if (store.length > 0 && !confirm(t("confirmReset"))) return;
    store.clear();
  }
  function restart() {
    const ix = store.channels.findIndex(c => c.name === state.sel.x);
    store.restartAt(ix >= 0 ? ix : 0);
    if (state.paused) togglePause();
  }
  $("btnPause").addEventListener("click", togglePause);
  $("btnReset").addEventListener("click", resetData);
  $("btnRestart").addEventListener("click", restart);

  // Export-Menü
  const menu = $("exportMenu");
  $("btnExport").addEventListener("click", e => { e.stopPropagation(); menu.hidden = !menu.hidden; });
  document.addEventListener("click", () => { menu.hidden = true; });
  menu.addEventListener("click", e => {
    const kind = e.target.dataset.export;
    if (!kind) return;
    let ok = true;
    if (kind === "current") ok = exportCurrent(store);
    if (kind === "runs") ok = exportRuns(store);
    if (kind === "points") ok = exportPoints(store);
    if (kind === "png") plot.downloadPng(`diagramm_${timestamp()}`);
    if (!ok) alert(t("nothingToExport"));
    menu.hidden = true;
  });

  // ---------- Messreihen ----------
  function saveRun() {
    const input = $("runName");
    const name = input.value.trim() || `${t("runDefault")} ${store.runs.length + 1}`;
    if (store.saveRun(name)) {
      input.value = "";
      renderRuns();
    }
  }
  function renderRuns() {
    const ul = $("runList");
    ul.innerHTML = "";
    if (!store.runs.length) {
      ul.innerHTML = `<li class="muted"></li>`;
      ul.firstChild.textContent = t("noRuns");
      return;
    }
    store.runs.forEach((run, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<input type="checkbox"><span class="swatch"></span><input type="text" class="run-name"><button class="small" data-i18n-title="del">✕</button>`;
      const [cb, sw, name, del] = li.children;
      cb.checked = run.visible;
      sw.style.background = run.color;
      name.value = run.name;
      cb.addEventListener("change", () => { run.visible = cb.checked; store.dirty = true; });
      name.addEventListener("change", () => { run.name = name.value.trim() || run.name; store.dirty = true; });
      del.addEventListener("click", () => { store.deleteRun(i); renderRuns(); });
      ul.appendChild(li);
    });
    applyI18n(ul);
  }
  $("btnSaveRun").addEventListener("click", saveRun);
  $("runName").addEventListener("keydown", e => { if (e.key === "Enter") saveRun(); });

  // ---------- Messwerttabelle ----------
  const extraLabel = $("extraLabel");
  extraLabel.value = localStorage.getItem("wsp.extraLabel") || "";
  store.extraLabel = extraLabel.value;
  extraLabel.addEventListener("input", () => {
    store.extraLabel = extraLabel.value;
    localStorage.setItem("wsp.extraLabel", extraLabel.value);
    renderPoints();
  });

  function capture() {
    const extra = $("extraValue").value.trim();
    if (store.capturePoint(extra)) {
      $("extraValue").value = "";
      renderPoints();
    }
  }
  function renderPoints() {
    const table = $("pointTable");
    table.innerHTML = "";
    if (!store.points.length) {
      const row = table.insertRow();
      row.className = "muted";
      row.insertCell().textContent = t("noPoints");
      return;
    }
    const hasExtra = store.points.some(p => p.extra !== "");
    const head = table.createTHead().insertRow();
    const th = txt => { const c = document.createElement("th"); c.textContent = txt; head.appendChild(c); };
    th("#");
    if (hasExtra) th(store.extraLabel || t("extraValue"));
    store.pointNames.forEach(n => th(n));
    th("");
    const body = table.createTBody();
    store.points.forEach((p, i) => {
      const row = body.insertRow();
      row.insertCell().textContent = i + 1;
      if (hasExtra) row.insertCell().textContent = p.extra;
      p.values.forEach(v => { row.insertCell().textContent = formatNumber(v, 3); });
      const btn = document.createElement("button");
      btn.className = "small";
      btn.textContent = "✕";
      btn.title = t("del");
      btn.addEventListener("click", () => { store.deletePoint(i); renderPoints(); });
      row.insertCell().appendChild(btn);
    });
    const wrap = table.parentElement;
    wrap.scrollTop = wrap.scrollHeight;
  }
  $("btnCapture").addEventListener("click", capture);
  $("extraValue").addEventListener("keydown", e => { if (e.key === "Enter") capture(); });
  $("showPoints").addEventListener("change", () => { store.dirty = true; });
  $("btnClearPoints").addEventListener("click", () => {
    if (store.points.length && confirm(t("confirmClearPoints"))) { store.clearPoints(); renderPoints(); }
  });

  // ---------- Ansicht ----------
  const body = document.body;
  function setLayoutFlag(flag, on) {
    body.classList.toggle(flag, on);
    localStorage.setItem("wsp." + flag, on ? "1" : "0");
    $("btnToggleDia").classList.toggle("active", !body.classList.contains("no-dia"));
    $("btnTogglePoints").classList.toggle("active", !body.classList.contains("no-points"));
    $("btnToggleSettings").classList.toggle("active", !body.classList.contains("no-settings"));
    store.dirty = true;
    requestAnimationFrame(() => { plot.resize(); displays.relayout(); });
  }
  const toggleFlag = flag => () => setLayoutFlag(flag, !body.classList.contains(flag));
  const toggleDia = toggleFlag("no-dia");
  const togglePoints = toggleFlag("no-points");
  const toggleSettings = toggleFlag("no-settings");
  $("btnToggleDia").addEventListener("click", toggleDia);
  $("btnTogglePoints").addEventListener("click", togglePoints);
  $("btnToggleSettings").addEventListener("click", toggleSettings);
  document.querySelectorAll(".panel-close").forEach(b =>
    b.addEventListener("click", () => setLayoutFlag(b.dataset.close, true)));
  setLayoutFlag("no-dia", localStorage.getItem("wsp.no-dia") === "1");
  setLayoutFlag("no-points", localStorage.getItem("wsp.no-points") === "1");
  setLayoutFlag("no-settings", localStorage.getItem("wsp.no-settings") === "1");

  const themeSel = $("theme");
  function applyTheme() {
    body.classList.remove("theme-light", "theme-dark", "theme-beamer");
    body.classList.add("theme-" + themeSel.value);
    localStorage.setItem("wsp.theme", themeSel.value);
    store.dirty = true;
    requestAnimationFrame(() => displays.relayout());
  }
  themeSel.value = localStorage.getItem("wsp.theme") || "light";
  themeSel.addEventListener("change", applyTheme);
  applyTheme();

  const langSel = $("lang");
  langSel.value = LANG;
  langSel.addEventListener("change", () => {
    setLang(langSel.value);
    $("btnPause").textContent = t($("btnPause").dataset.i18n);
    if (store.channels.length) {
      fillSelect($("selY2"), true);
      $("selY2").value = state.sel.y2 || "";
    }
    renderStatus();
    renderRuns();
    renderPoints();
    store.dirty = true;
  });

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  $("btnFullscreen").addEventListener("click", toggleFullscreen);

  const help = $("help");
  const toggleHelp = () => { help.hidden = !help.hidden; };
  $("btnHelp").addEventListener("click", toggleHelp);
  $("btnHelpClose").addEventListener("click", toggleHelp);
  help.addEventListener("click", e => { if (e.target === help) toggleHelp(); });

  window.addEventListener("resize", () => displays.relayout());

  // ---------- Tastenkürzel ----------
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const k = e.key.toLowerCase();
    const actions = {
      p: togglePause, r: resetData, n: restart, s: saveRun, " ": capture,
      d: toggleDia, t: togglePoints, e: toggleSettings, f: toggleFullscreen,
      "+": () => displays.changeSize(6), "-": () => displays.changeSize(-6), "?": toggleHelp, escape: () => { help.hidden = true; },
    };
    if (actions[k]) {
      e.preventDefault();
      if (e.target.blur) e.target.blur(); // Leertaste soll keinen fokussierten Button auslösen
      actions[k]();
    }
  });

  // ---------- Hauptschleife ----------
  function loop(now) {
    // Diagramm max. ~20×/s, bei vielen Punkten seltener
    const interval = store.length > 20000 ? 250 : store.length > 5000 ? 100 : 50;
    if (store.dirty && !body.classList.contains("no-dia") && now - state.lastPlot > interval) {
      store.dirty = false;
      state.lastPlot = now;
      plot.render(store, state.sel, { showPoints: $("showPoints").checked });
      $("pointCount").textContent = store.length ? `n = ${store.length}` : "";
    }
    displays.update();
    requestAnimationFrame(loop);
  }

  // ---------- Start ----------
  applyI18n();
  applyMaxPoints();
  renderRuns();
  renderPoints();
  if (!SerialConnection.supported()) {
    setStatus("statusNoSerial");
    $("btnConnect").disabled = true;
  } else {
    setStatus("statusNone");
    serial.autoOpen(parseInt(baudSel.value, 10)).catch(e => setStatus("statusError", e.message));
  }
  plot.render(store, state.sel, { showPoints: true });
  requestAnimationFrame(loop);
  // index.html?demo startet direkt den Demo-Modus
  if (new URLSearchParams(location.search).has("demo")) $("btnDemo").click();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
