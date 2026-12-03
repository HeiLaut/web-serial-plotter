// Schlanke Web-Serial-Anbindung: liest Text zeilenweise und meldet Status.
// Ersetzt die frühere Abhängigkeit von makeabilitylab/serial.js.

class SerialConnection {
  /**
   * @param {object} cb
   * @param {(line:string)=>void} cb.onLine   wird pro vollständiger Zeile aufgerufen
   * @param {(state:string, detail?:string)=>void} cb.onStatus
   *        state: "connected" | "closed" | "lost" | "error"
   */
  constructor({ onLine, onStatus }) {
    this.onLine = onLine;
    this.onStatus = onStatus;
    this.port = null;
    this.reader = null;
    this.readDone = null;
    this.keepReading = false;
    this.baudRate = 115200;
    this.autoReconnect = true;

    if (SerialConnection.supported()) {
      navigator.serial.addEventListener("connect", e => {
        // Gerät wieder eingesteckt → automatisch verbinden
        if (!this.port && this.autoReconnect) this.open(e.target, this.baudRate).catch(() => {});
      });
      navigator.serial.addEventListener("disconnect", e => {
        if (this.port && e.target === this.port) {
          this.keepReading = false;
          this.port = null;
          this.onStatus("lost");
        }
      });
    }
  }

  static supported() {
    return "serial" in navigator;
  }

  get isOpen() {
    return this.port !== null;
  }

  /** Port-Auswahldialog des Browsers zeigen und öffnen. */
  async requestAndOpen(baudRate) {
    const port = await navigator.serial.requestPort();
    await this.open(port, baudRate);
  }

  /** Bereits freigegebenen Port ohne Dialog öffnen (z.B. nach Neuladen der Seite). */
  async autoOpen(baudRate) {
    if (!SerialConnection.supported()) return;
    const ports = await navigator.serial.getPorts();
    if (ports.length > 0) await this.open(ports[0], baudRate);
  }

  async open(port, baudRate) {
    if (this.port) await this.close();
    this.baudRate = baudRate;
    await port.open({ baudRate });
    // DTR/RTS explizit setzen, wie es die Arduino-IDE tut. Viele Boards (native USB:
    // Leonardo, Micro, SAMD, RP2040, ESP32-S2/S3 …) senden erst, wenn DTR aktiv ist;
    // Chrome setzt die Leitungen beim Öffnen nicht auf allen Systemen.
    try {
      await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch (e) {
      console.warn("Serial setSignals:", e);
    }
    try {
      console.info("Serial geöffnet:", port.getInfo(), "Baud", baudRate,
                   "Eingangssignale", await port.getSignals());
    } catch (e) { /* nur Diagnose */ }
    this.port = port;
    this.keepReading = true;
    this.autoReconnect = true;
    this.readDone = this._readLoop(port);
    this.onStatus("connected");
  }

  async close() {
    this.autoReconnect = false;
    this.keepReading = false;
    const port = this.port;
    if (!port) return;
    try {
      if (this.reader) await this.reader.cancel();
      await this.readDone;
      await port.close();
    } catch (e) {
      console.warn("Serial close:", e);
    }
    this.port = null;
    this.onStatus("closed");
  }

  async _readLoop(port) {
    const decoder = new TextDecoder();
    let buffer = "";
    this._bytesLogged = false;
    let firstLine = true; // erste Zeile ist nach dem Öffnen oft abgeschnitten

    while (port.readable && this.keepReading) {
      this.reader = port.readable.getReader();
      try {
        while (true) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (!this._bytesLogged) {
            this._bytesLogged = true;
            console.info("Serial: erste Bytes empfangen:", value.length, JSON.stringify(new TextDecoder().decode(value.slice(0, 60))));
          }
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (firstLine) { firstLine = false; continue; }
            if (line) this.onLine(line);
          }
          if (buffer.length > 10000) buffer = ""; // Schutz bei Datenmüll ohne Zeilenende
        }
      } catch (e) {
        // z.B. Framing-/Parity-Fehler bei falscher Baudrate: weiterlesen, falls möglich
        if (this.keepReading) this.onStatus("error", e.message);
      } finally {
        this.reader.releaseLock();
        this.reader = null;
      }
    }
  }
}
