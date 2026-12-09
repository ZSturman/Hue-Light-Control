"use strict";
const $ = id => document.getElementById(id);
let cameraStream, cameraFrame;
function message(id, text) { $(id).textContent = text; $(id).hidden = !text; }
function showHelp(code) {
  try {
    const report = HueHelp.decode(code);
    message("help-error", "");
    $("help-code").value = report.code;
    $("report-title").textContent = report.title;
    $("report-advice").textContent = report.advice;
    const rows = [["Firmware",report.firmware],["Wi-Fi reason",report.wifi],["HTTP code",report.http],["Hue error",report.hue]];
    $("report-details").replaceChildren(...rows.flatMap(([title,value]) => {
      const term = document.createElement("dt"), detail = document.createElement("dd");
      term.textContent = title; detail.textContent = String(value); return [term,detail];
    }));
    $("report").hidden = false;
    history.replaceState(null, "", "#help=" + report.code);
  } catch (error) { $("report").hidden = true; message("help-error", error.message); }
}
$("help-form").onsubmit = event => { event.preventDefault(); showHelp($("help-code").value); };
let enteredSetupCode = "";
function deviceDetails(id) {
  id = HueOnboarding.deviceId(id);
  enteredSetupCode = "";
  $("setup-code-form").hidden = false;
  $("join-step").hidden = true;
  document.body.classList.add("wizard");
  $("onboarding").hidden = false;
  $("general-help").hidden = true;
  $("onboard-device").textContent = "Device " + id;
  $("join-network").textContent = "Hue-" + id;
  history.replaceState(null,"","#setup=" + id);
  $("onboarding").scrollIntoView();
}
$("setup-code-form").onsubmit = event => {
  event.preventDefault();
  try {
    enteredSetupCode = HueOnboarding.setupCode($("setup-code").value);
    $("setup-code").value = "";
    message("onboard-error", "");
    $("setup-code-form").hidden = true;
    $("join-step").hidden = false;
  } catch(error) { message("onboard-error",error.message); }
};
$("copy-setup-code").onclick = async () => {
  try { await navigator.clipboard.writeText(enteredSetupCode); $("copy-setup-code").textContent="Copied"; }
  catch { message("onboard-error","Use the code printed on your device as the Wi-Fi password."); }
};
$("device-form").onsubmit = event => {
  event.preventDefault();
  try { deviceDetails($("device-id").value); } catch (error) { message("device-error", error.message); }
};
function stopCamera() {
  if (cameraFrame) cancelAnimationFrame(cameraFrame);
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = undefined; $("camera").srcObject = null;
  $("camera").hidden = true; $("stop-scan").hidden = true; $("scan").disabled = false;
}
function inspectFrame() {
  const video = $("camera"), canvas = $("scan-canvas");
  if (!cameraStream) return;
  if (video.readyState >= 2) {
    canvas.width = Math.min(video.videoWidth, 720);
    canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth);
    const context = canvas.getContext("2d", {willReadFrequently:true});
    context.drawImage(video,0,0,canvas.width,canvas.height);
    const pixels = context.getImageData(0,0,canvas.width,canvas.height);
    const qr = jsQR(pixels.data,pixels.width,pixels.height);
    if (qr) {
      try {
        const url = new URL(qr.data);
        if (url.origin === location.origin) {
          const id = new URLSearchParams(url.hash.slice(1)).get("setup");
          if (id) { stopCamera(); deviceDetails(id); return; }
        }
      } catch {}
      const match = /^WIFI:T:WPA;S:Hue-([0-9A-HJKMNP-TV-Z]{10});P:([0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4});;$/.exec(qr.data);
      if (match) { stopCamera(); deviceDetails(match[1]); return; }
      message("device-error", "That isn’t a Hue Light Control Connect label. Point the camera at the QR marked Setup.");
    }
  }
  cameraFrame = requestAnimationFrame(inspectFrame);
}
$("scan").onclick = async () => {
  message("device-error", "");
  if (!navigator.mediaDevices?.getUserMedia) { message("device-error", "Use your phone’s Camera app to scan, or type the ID above."); return; }
  try {
    $("scan").disabled = true;
    cameraStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    $("camera").srcObject = cameraStream; $("camera").hidden = false; $("stop-scan").hidden = false;
    await $("camera").play(); inspectFrame();
  } catch { stopCamera(); message("device-error", "Camera access wasn’t available. Use the phone’s Camera app or enter the device ID instead."); }
};
$("stop-scan").onclick = stopCamera;
window.addEventListener("pagehide", stopCamera);
document.addEventListener("visibilitychange", () => { if (document.hidden) stopCamera(); });
const initial = new URLSearchParams(location.hash.slice(1)).get("help");
if (initial) { showHelp(initial); $("help").scrollIntoView(); }

const setupId = new URLSearchParams(location.hash.slice(1)).get("setup");
if (setupId) {
  try { deviceDetails(setupId); }
  catch(error) { message("device-error",error.message); }
}
