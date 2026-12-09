/* Shared by the browser wizard and the dependency-free Node checks. */
(function (root) {
  "use strict";
  function selection(groups, selectedGroups, selectedLights) {
    const selected = groups.filter(group => selectedGroups.includes(group.id));
    const lights = new Set(selectedLights);
    for (const group of selected) for (const id of group.lights) lights.add(id);
    // A single room/zone uses its existing group and follows future membership.
    if (selected.length === 1 && selectedLights.length === 0) {
      return { group: selected[0].id, count: lights.size };
    }
    return { lights: [...lights].sort((a, b) => Number(a) - Number(b)), count: lights.size };
  }
  function parseReply(line) {
    if (!line.startsWith("HUESETUP ")) return null;
    try {
      const reply = JSON.parse(line.slice(9));
      return reply.v === 1 && Number.isInteger(reply.id) && typeof reply.ok === "boolean" ? reply : null;
    } catch { return null; }
  }
  class SerialLink {
    constructor(port) {
      this.kind = "serial";
      this.port = port;
      this.nextId = 1;
      this.pending = new Map();
      this.closing = false;
      this.onDisconnect = () => {};
    }
    async open() {
      await this.port.open({ baudRate: 115200 });
      try { await this.port.setSignals({ dataTerminalReady: false, requestToSend: false }); } catch {}
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      this.reading = this.read();
    }
    async read() {
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        while (!this.closing) {
          const { value, done } = await this.reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline;
          while ((newline = buffer.indexOf("\n")) !== -1) {
            const reply = parseReply(buffer.slice(0, newline).trim());
            buffer = buffer.slice(newline + 1);
            const pending = reply && this.pending.get(reply.id);
            if (!pending) continue;
            clearTimeout(pending.timer);
            this.pending.delete(reply.id);
            reply.ok ? pending.resolve(reply) : pending.reject(new Error(reply.error || "Setup request failed."));
          }
          if (buffer.length > 100000) buffer = "";
        }
      } catch (error) {
        if (!this.closing) this.readError = error;
      } finally {
        this.reader.releaseLock();
        for (const pending of this.pending.values()) {
          clearTimeout(pending.timer);
          pending.reject(new Error("Controller disconnected. Reconnect it and start setup again."));
        }
        this.pending.clear();
        if (!this.closing) this.onDisconnect();
      }
    }
    async request(op, values = {}, timeout = 45000) {
      const id = this.nextId++;
      const line = "HUESETUP " + JSON.stringify({ ...values, v: 1, id, op }) + "\n";
      if (new TextEncoder().encode(line).length > 2048) throw new Error("This selection is too large. Choose fewer lights.");
      let pending;
      const response = new Promise((resolve, reject) => {
        pending = { resolve, reject, timer: setTimeout(() => {
          this.pending.delete(id);
          reject(new Error("The controller didn't answer. If you just saved, check its screen; otherwise cancel or reconnect and try again."));
        }, timeout) };
        this.pending.set(id, pending);
      });
      const writeFailed = () => {
        clearTimeout(pending.timer);
        this.pending.delete(id);
        pending.reject(new Error("Could not write to the controller. Check the USB cable."));
      };
      // Return the response immediately, even if a USB write stalls. This keeps
      // its timeout/rejection observed by the caller throughout the write.
      try { this.writer.write(new TextEncoder().encode(line)).catch(writeFailed); }
      catch { writeFailed(); }
      return response;
    }
    async close() {
      this.closing = true;
      try { await this.reader?.cancel(); } catch {}
      await this.reading;
      try { this.writer?.releaseLock(); } catch {}
      try { await this.port.close(); } catch {}
    }
  }
  class HttpLink {
    constructor(fetcher = globalThis.fetch.bind(globalThis)) {
      this.kind = "http"; this.fetcher = fetcher;
      this.nextId = Math.floor(Math.random() * 1000000000) + 1;
      this.onDisconnect = () => {};
    }
    async fetchJson(path, options = {}, timeout = 10000) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), timeout);
      try {
        const response = await this.fetcher(path, {...options,cache:"no-store",signal:abort.signal,
          headers:{...(this.token ? {"X-Hue-Setup":this.token} : {}),...options.headers}});
        const value = await response.json();
        if (!response.ok || value.ok === false) throw new Error(value.error || "Controller request failed.");
        return {status:response.status,value};
      } catch (error) {
        if (error.name === "TypeError" || error.name === "AbortError") throw new Error("Connection interrupted. Stay on the controller’s Hue-… Wi-Fi, then retry or reopen http://192.168.4.1.");
        throw error;
      } finally { clearTimeout(timer); }
    }
    async open() {
      this.session = (await this.fetchJson("/api/session")).value;
      this.token = this.session.token;
      if (!this.token) throw new Error("The controller did not open a setup session.");
    }
    async request(op, values = {}, timeout = 45000) {
      const body = JSON.stringify({...values,v:1,id:this.nextId++,op});
      if (new TextEncoder().encode(body).length > 2048) throw new Error("This selection is too large. Choose fewer lights.");
      const end = Date.now() + timeout;
      const accepted = await this.fetchJson("/api/setup", {method:"POST",headers:{"Content-Type":"application/json"},body});
      if (!Number.isInteger(accepted.value.job)) throw new Error("The controller did not accept this setup step.");
      while (Date.now() < end) {
        await new Promise(resolve => setTimeout(resolve,250));
        if (Date.now() >= end) break;
        const reply = await this.fetchJson("/api/jobs?id=" + accepted.value.job, {}, Math.max(1,Math.min(10000,end-Date.now())));
        if (reply.status === 200) return reply.value;
      }
      throw new Error("This step timed out. Stay on the controller’s Wi-Fi and try again. If you just saved, check its OLED for OK.");
    }
    async diagnostics() { return (await this.fetchJson("/api/diagnostics")).value; }
    async close() { this.token = undefined; }
  }
  const api = { selection, parseReply, SerialLink, HttpLink };
  root.HueSetup = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
