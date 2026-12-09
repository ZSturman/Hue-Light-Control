"use strict";
const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let link, info, catalog, busy = false, saving = false, session = false;
const phoneMode = location.hostname === "192.168.4.1" ||
  (["localhost","127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("phone") === "1");
let diagnosticTimer;
let nameEdited = false;

function showSavedPhone(name) {
  session = false;
  $("cancel").hidden = true;
  $("done-panel").querySelector("h2").textContent = "Saved.";
  $("done-detail").textContent = "Tap Start controller to finish. This window will close.";
  $("done-instructions").hidden = true;
  $("finish").hidden = false;
  show("done");
  status("");
}
const panels = ["connect", "wifi", "bridge", "targets", "done"];

function show(step) {
  for (const panel of panels) $(panel + "-panel").hidden = panel !== step;
  document.querySelectorAll(".steps li").forEach((item, index) => {
    if (index === panels.indexOf(step)) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  document.querySelector(".steps").hidden = step === "done";
  $("diagnostics-panel").hidden = !phoneMode || step === "done" || step === "connect";
  $(step + "-panel").querySelector("h2").focus();
}
function status(text) { $("status").textContent = text; $("status").hidden = !text; }
function error(message) { $("error").textContent = message; $("error").hidden = !message; }
function updateSelection() {
  if (!catalog) return;
  const groups = [...$("groups").querySelectorAll(":checked")].map(input => input.value);
  const lights = [...$("lights").querySelectorAll(":checked")].map(input => input.value);
  const target = HueSetup.selection(catalog.groups, groups, lights);
  $("save").disabled = busy || !target.count || target.count > 64;
  $("selection").textContent = target.count ? `${target.count} light${target.count === 1 ? "" : "s"} selected${target.count > 64 ? " — choose at most 64" : "."}` : "Choose at least one room or light.";
  return target;
}
function setBusy(value) {
  busy = value;
  document.querySelectorAll("button, input, select").forEach(control => { control.disabled = value; });
  document.querySelectorAll("input[data-empty]").forEach(control => { control.disabled = true; });
  $("password").disabled = value || $("reuse").checked;
  $("reuse").disabled = value || $("ssid").value !== info?.ssid;
  $("wifi-next").disabled = value || !$("ssid").value;
  updateSelection();
}
function updatePassword() {
  $("password-fields").hidden = $("reuse").checked;
  $("saved-password").hidden = !$("reuse").checked;
  $("password").disabled = busy || $("reuse").checked;
  $("wifi-next").disabled = busy || !$("ssid").value;
  $("reuse").disabled = busy || $("ssid").value !== info?.ssid;
}
async function run(action) {
  if (busy) return;
  error(""); setBusy(true);
  try { await action(); }
  catch (problem) { error(problem.message); status("Check the message above, then try again."); }
  finally { setBusy(false); }
}
async function disconnect() {
  clearInterval(diagnosticTimer);
  session = false;
  $("cancel").hidden = true;
  await link?.close();
  link = null;
}
async function scanWifi() {
  status("Finding Wi-Fi…");
  const result = await link.request("scan", {}, 20000);
  $("wifi-choice").replaceChildren(new Option("Choose a network", ""));
  for (const network of result.networks) $("wifi-choice").add(new Option(network.ssid, "ssid:" + network.ssid));
  $("wifi-choice").add(new Option("Other network…", "manual"));
  const known = $("ssid").value;
  $("wifi-choice").value = result.networks.some(network => network.ssid === known) ? "ssid:" + known : known ? "manual" : "";
  $("manual-network").hidden = $("wifi-choice").value !== "manual";
  status("");
}
async function refreshDiagnostics() {
  if (!link || link.kind !== "http" || saving || !$("diagnostics-panel").open) return;
  try {
    const report = await link.diagnostics();
    const original = report.original;
    $("fault-message").textContent = original.message;
    try { $("fault-advice").textContent = HueHelp.decode(original.code).advice; }
    catch { $("fault-advice").textContent = original.hint; }
    $("fault-code").textContent = "Help code: " + original.code;
    $("live-details").textContent = `Firmware ${report.firmware}. Home Wi-Fi: ${report.current.wifiConnected ? "connected (" + report.current.rssi + " dBm)" : "not connected"}. Free memory: ${Math.round(report.freeHeap/1024)} KB. Uptime: ${report.uptimeSeconds}s. Last HTTP: ${report.current.http}; Hue error: ${report.current.hueError}.`;
    $("diagnostic-status").textContent = "Live details come directly from this controller. The original issue is preserved above.";
    if (link.session.helpPublished) {
      $("online-help").href = link.session.helpUrl + "/#help=" + original.code;
      $("online-help").hidden = false;
    }
  } catch { $("diagnostic-status").textContent = "Connection lost. Stay on the controller’s Wi-Fi or reopen Phone setup & help if it timed out."; }
}
async function findBridges() {
  status("Finding your bridge…");
  const result = await link.request("discover", {}, 60000);
  $("bridge-choice").replaceChildren(new Option("Enter an address below", ""));
  for (const bridge of result.bridges) $("bridge-choice").add(new Option(`Hue Bridge · ${bridge.ip}`, bridge.ip));
  if (result.bridges.length === 1) {
    $("bridge-choice").value = result.bridges[0].ip;
    $("bridge-ip").value = result.bridges[0].ip;
  }
  $("bridge-choice-field").hidden = result.bridges.length < 2;
  $("bridge-advanced").open = result.bridges.length === 0;
  status(result.bridges.length ? "" : "Enter the bridge address from your Hue app.");
}
function choices(container, entries, isGroup) {
  const nodes = entries.map(entry => {
    const label = document.createElement("label"); label.className = "check";
    const input = document.createElement("input"); input.type = "checkbox"; input.value = entry.id;
    if (isGroup && entry.id === info?.groupId) input.checked = true;
    const span = document.createElement("span"); span.textContent = entry.name || "Unnamed light";
    if (isGroup) {
      const small = document.createElement("small"); small.textContent = ` · ${entry.type.toLowerCase()} · ${entry.lights.length} lights`;
      span.append(small);
      if (!entry.lights.length) { input.disabled = true; input.dataset.empty = "true"; }
    }
    label.append(input, span); return label;
  });
  container.replaceChildren(...nodes);
  if (!entries.length) container.textContent = "None found on this bridge.";
}
async function loadTargets() {
  status("Loading lights…");
  catalog = await link.request("targets", {}, 60000);
  choices($("groups"), catalog.groups, true);
  choices($("lights"), catalog.lights, false);
  updateSelection();
  status("");
}

$("connect").onclick = () => run(async () => {
  if (!phoneMode && (!("serial" in navigator) || !window.isSecureContext)) throw new Error("For phone setup, scan the controller’s Connect Wi-Fi QR. For USB, use desktop Chrome or Edge with HTTPS or localhost.");
  await disconnect();
  if (phoneMode) link = new HueSetup.HttpLink();
  else link = new HueSetup.SerialLink(await navigator.serial.requestPort());
  try {
    await link.open();
    status("Connecting to the controller…");
    if (!phoneMode) await wait(2500); // Some USB/UART boards restart when opened.
    info = await link.request("info", {}, 8000);
    if (info.device !== "Hue Light Control") throw new Error("This isn't a Hue Light Control device. Choose the controller's USB port.");
    if (phoneMode && info.needsFinish) {
      $("diagnostics-panel").hidden = false;
      showSavedPhone(info.savedName || info.name);
      return;
    }
    await link.request("begin");
    session = true;
    link.onDisconnect = () => {
      if (saving) return;
      session = false; $("cancel").hidden = true;
      show("connect"); error("The connection closed. Reconnect to start again. Saved settings are still on the controller.");
    };
    $("ssid").value = info.ssid || "";
    $("reuse-label").hidden = !info.configured;
    $("reuse").checked = !!info.configured;
    $("password").value = "";
    $("name").value = info.configured ? info.name : "My lights";
    nameEdited = false;
    updatePassword();
    catalog = null;
    $("cancel").hidden = false;
    show("wifi"); status("");
    try { await scanWifi(); } catch { $("manual-network").hidden = false; status("Enter your network name."); }
  } catch (problem) { await disconnect(); throw problem; }
});
$("scan-wifi").onclick = () => run(scanWifi);
$("wifi-choice").onchange = () => {
  if (!$("wifi-choice").value) return;
  const manual = $("wifi-choice").value === "manual";
  $("manual-network").hidden = !manual;
  if (manual) { $("ssid").focus(); return; }
  $("ssid").value = $("wifi-choice").value.slice(5);
  $("reuse").checked = !!info?.configured && $("ssid").value === info.ssid;
  $("ssid").dispatchEvent(new Event("input"));
};
$("reuse").onchange = updatePassword;
$("change-password").onclick = () => { $("reuse").checked = false; updatePassword(); $("password").focus(); };
$("ssid").oninput = () => {
  if ($("ssid").value !== info?.ssid) $("reuse").checked = false;
  updatePassword();
};
$("show-password").onchange = () => { $("password").type = $("show-password").checked ? "text" : "password"; };
$("wifi-form").onsubmit = event => {
  event.preventDefault();
  run(async () => {
    status("Connecting…");
    await link.request("wifi", { ssid: $("ssid").value, password: $("password").value, reusePassword: $("reuse").checked });
    $("password").value = "";
    show("bridge");
    await findBridges();
  });
};
$("bridge-choice").onchange = () => { $("bridge-ip").value = $("bridge-choice").value; };
$("rediscover").onclick = () => run(findBridges);
$("bridge-form").onsubmit = event => {
  event.preventDefault();
  run(async () => {
    status("Pairing with the bridge…");
    await link.request("pair", { ip: $("bridge-ip").value.trim() });
    show("targets"); await loadTargets();
  });
};
$("groups").onchange = $("lights").onchange = () => {
  const target = updateSelection();
  if (!nameEdited && target?.group) $("name").value = catalog.groups.find(group => group.id === target.group).name;
};
$("name").oninput = () => { nameEdited = true; };
$("reload-targets").onclick = () => run(loadTargets);
$("targets-form").onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const target = updateSelection();
    if (!target?.count || target.count > 64) throw new Error("Choose between 1 and 64 lights.");
    const name = $("name").value.trim();
    if (!name || new TextEncoder().encode(name).length > 64) throw new Error("Use a name between 1 and 64 UTF-8 bytes.");
    saving = true;
    try {
      status("Saving…");
      const saved = await link.request("save", { ...target, name }, 60000);
      if (!saved.saved) throw new Error("The controller did not confirm that settings were saved.");
      session = false; $("cancel").hidden = true;
      if (phoneMode && saved.needsFinish) {
        showSavedPhone(name);
        return;
      }
      // Verify actual reconnection; do not claim the lights work on save alone.
      let confirmed;
      for (let attempt = 0; !phoneMode && attempt < 12; attempt++) {
        await wait(2000);
        try {
          const result = await link.request("info", {}, 1500);
          if (result.saved && result.name === name && result.health === "OK") { confirmed = result; break; }
        } catch { if (link.readError) break; }
      }
      show("done");
      if (confirmed) {
        $("done-detail").textContent = `“${name}” is saved, and the controller has reconnected to Hue.`;
        status("");
      } else {
        $("done-panel").querySelector("h2").textContent = "Settings saved. Check the screen.";
        $("done-detail").textContent = "Settings saved. Wait for OK on the controller’s screen.";
        status("");
      }
      await disconnect();
    } finally { saving = false; }
  });
};
$("cancel").onclick = () => run(async () => {
  if (session) await link.request("cancel", {}, 5000);
  await disconnect(); show("connect"); status("Setup cancelled. The controller restarts using its previous settings.");
});
$("finish").onclick = () => run(async () => {
  saving = true;
  try {
    await link.request("finish", {}, 10000);
    $("done-panel").querySelector("h2").textContent = "All set.";
    $("done-detail").textContent = "Wait for OK on the screen. Turn to dim, tap for on/off.";
    $("finish").hidden = true;
    status("");
    await disconnect();
  } finally { saving = false; }
});
if (phoneMode) {
  $("connection-badge").textContent = "Phone setup";
  $("connect-panel").querySelector("h2").textContent = "Connecting…";
  $("connect-instructions").textContent = "Stay on the controller’s Wi-Fi.";
  $("connect-tip").textContent = "Open http://192.168.4.1 in Safari. If the network is missing, reopen Phone setup & help on the knob.";
  $("connect").textContent = "Try again";
  $("wifi-instructions").textContent = "Keep your phone on the controller’s Wi-Fi.";
  void $("connect").onclick();
} else if (!("serial" in navigator) || !window.isSecureContext) {
  error("For phone setup, join the controller’s Wi-Fi with its Connect QR and open http://192.168.4.1. USB setup needs desktop Chrome or Edge.");
  $("connect").disabled = true;
}
$("diagnostics-panel").ontoggle = () => {
  clearInterval(diagnosticTimer);
  if ($("diagnostics-panel").open) { void refreshDiagnostics(); diagnosticTimer = setInterval(refreshDiagnostics,5000); }
};
