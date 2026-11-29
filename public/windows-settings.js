import { applyOutputSink, resolveMirrorDeviceId } from "/audio-routing.js";

const host = window.grokbotNotchHost;
const dom = {
  toggleCard: document.getElementById("toggle-card"),
  voice: document.getElementById("voice"),
  hint: document.getElementById("capture-hint"),
  shortcutError: document.getElementById("shortcut-error"),
  reset: document.getElementById("reset-shortcuts"),
  modeToggle: document.getElementById("mode-toggle"),
  modePtt: document.getElementById("mode-ptt"),
  output: document.getElementById("output-device"),
  mirror: document.getElementById("mirror-device"),
  input: document.getElementById("input-device"),
  refresh: document.getElementById("refresh-devices"),
  test: document.getElementById("test-sound"),
  audioError: document.getElementById("audio-error"),
  globalNav: document.getElementById("global-nav"),
  hotkeysFocus: document.getElementById("hotkeys-focus"),
  cardFocus: document.getElementById("card-focus")
};

const MODIFIER_CODES = new Set([
  "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight"
]);

const DEFAULT_TOGGLE = { code: "Space", ctrl: true, alt: true, shift: false, meta: false };
const DEFAULT_VOICE = { code: "KeyG", ctrl: true, alt: false, shift: true, meta: false };

let settings = null;
let captureTarget = null;
let devices = [];

function showShortcutError(message) {
  dom.shortcutError.hidden = !message;
  dom.shortcutError.textContent = message || "";
}

function showAudioError(message) {
  dom.audioError.hidden = !message;
  dom.audioError.textContent = message || "";
}

function renderShortcuts() {
  if (!settings) return;
  dom.toggleCard.textContent = captureTarget === "toggleCard" ? "Press a shortcut…" : settings.labels.toggleCard;
  dom.voice.textContent = captureTarget === "voice" ? "Press a shortcut…" : settings.labels.voice;
  dom.toggleCard.dataset.capturing = String(captureTarget === "toggleCard");
  dom.voice.dataset.capturing = String(captureTarget === "voice");
  dom.hint.hidden = captureTarget == null;
}

function renderChoices() {
  if (!settings) return;
  dom.modeToggle.checked = settings.voiceMode !== "ptt";
  dom.modePtt.checked = settings.voiceMode === "ptt";
  dom.globalNav.checked = settings.globalNavKeys === true;
  dom.hotkeysFocus.checked = settings.hotkeysFocusOverlay === true;
  dom.cardFocus.checked = settings.allowCardFocus !== false;
}

function deviceOptions(kind, selectedId, selectedLabel, emptyLabel) {
  const matching = devices.filter((device) => device.kind === kind && device.deviceId);
  const options = [`<option value="">${emptyLabel}</option>`];
  const seen = new Set();
  for (const device of matching) {
    seen.add(device.deviceId);
    const label = device.label || "Audio device";
    options.push(`<option value="${escapeAttr(device.deviceId)}">${escapeText(label)}</option>`);
  }
  if (selectedId && !seen.has(selectedId)) {
    const label = selectedLabel ? `${selectedLabel} (disconnected)` : "Saved device (disconnected)";
    options.push(`<option value="${escapeAttr(selectedId)}">${escapeText(label)}</option>`);
  }
  return options.join("");
}

function escapeAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeText(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function renderDevices() {
  if (!settings) return;
  dom.output.innerHTML = deviceOptions("audiooutput", settings.outputDeviceId, settings.outputDeviceLabel, "System default");
  dom.mirror.innerHTML = deviceOptions("audiooutput", settings.mirrorOutputDeviceId, settings.mirrorOutputDeviceLabel, "Off");
  dom.input.innerHTML = deviceOptions("audioinput", settings.inputDeviceId, settings.inputDeviceLabel, "System default");
  dom.output.value = settings.outputDeviceId || "";
  dom.mirror.value = settings.mirrorOutputDeviceId || "";
  dom.input.value = settings.inputDeviceId || "";
}

function render() {
  renderShortcuts();
  renderChoices();
  renderDevices();
}

async function save(patch) {
  const result = await host.setSettings(patch);
  const shortcutPatch = Boolean(patch.toggleCard || patch.voice);
  if (!result?.ok) {
    const message = result?.error || "Could not save settings.";
    if (shortcutPatch) showShortcutError(message);
    else showAudioError(message);
    if (result?.settings) settings = result.settings;
    render();
    return false;
  }
  settings = result.settings;
  if (shortcutPatch) showShortcutError("");
  render();
  return true;
}

function chordFromEvent(event) {
  if (MODIFIER_CODES.has(event.code)) return null;
  return {
    code: event.code,
    ctrl: event.ctrlKey,
    alt: event.altKey,
    shift: event.shiftKey,
    meta: event.metaKey
  };
}

async function endCapture() {
  captureTarget = null;
  if (host?.setHotkeysSuspended) await host.setHotkeysSuspended(false);
  renderShortcuts();
}

async function beginCapture(target) {
  captureTarget = target;
  showShortcutError("");
  if (host?.setHotkeysSuspended) await host.setHotkeysSuspended(true);
  renderShortcuts();
}

async function refreshDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  let listed = await navigator.mediaDevices.enumerateDevices();
  const needsLabels = listed.some((device) => device.deviceId && !device.label);
  if (needsLabels && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      listed = await navigator.mediaDevices.enumerateDevices();
    } catch {
      showAudioError("Allow the microphone to see device names.");
    }
  }
  devices = listed;
  renderDevices();
}

function selectedDevice(select) {
  const option = select.selectedOptions[0];
  if (!select.value) return { id: "", label: "" };
  return { id: select.value, label: option ? option.textContent.replace(/ \(disconnected\)$/, "") : "" };
}

async function testSpeakers() {
  showAudioError("");
  const outputId = dom.output.value;
  const mirrorId = resolveMirrorDeviceId(outputId, dom.mirror.value);
  let ctx = null;
  try {
    ctx = new AudioContext();
    await applyOutputSink(ctx, outputId);
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    let mirrorElement = null;
    if (mirrorId) {
      const destination = ctx.createMediaStreamDestination();
      gain.connect(destination);
      mirrorElement = new Audio();
      mirrorElement.srcObject = destination.stream;
      await applyOutputSink(mirrorElement, mirrorId);
      await mirrorElement.play();
    }
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.26);
    await new Promise((resolve) => setTimeout(resolve, 420));
    if (mirrorElement) {
      mirrorElement.pause();
      mirrorElement.srcObject = null;
    }
  } catch (error) {
    showAudioError(error?.message || "Could not play on that device.");
  } finally {
    ctx?.close().catch(() => {});
  }
}

async function startSettings() {
  if (!host?.getSettings || !host?.setSettings) {
    document.querySelector("main").insertAdjacentHTML("afterbegin", "<p class='error'>Open Settings from the GrokBot-Notch tray icon.</p>");
    return;
  }
  dom.toggleCard.addEventListener("click", () => beginCapture("toggleCard"));
  dom.voice.addEventListener("click", () => beginCapture("voice"));
  dom.reset.addEventListener("click", () => save({ toggleCard: DEFAULT_TOGGLE, voice: DEFAULT_VOICE }));
  dom.modeToggle.addEventListener("change", () => save({ voiceMode: "toggle" }));
  dom.modePtt.addEventListener("change", () => save({ voiceMode: "ptt" }));
  dom.output.addEventListener("change", () => {
    const device = selectedDevice(dom.output);
    save({ outputDeviceId: device.id, outputDeviceLabel: device.label });
  });
  dom.mirror.addEventListener("change", () => {
    const device = selectedDevice(dom.mirror);
    save({ mirrorOutputDeviceId: device.id, mirrorOutputDeviceLabel: device.label });
  });
  dom.input.addEventListener("change", () => {
    const device = selectedDevice(dom.input);
    save({ inputDeviceId: device.id, inputDeviceLabel: device.label });
  });
  dom.refresh.addEventListener("click", () => refreshDevices());
  dom.test.addEventListener("click", () => testSpeakers());
  dom.globalNav.addEventListener("change", () => save({ globalNavKeys: dom.globalNav.checked }));
  dom.hotkeysFocus.addEventListener("change", () => save({ hotkeysFocusOverlay: dom.hotkeysFocus.checked }));
  dom.cardFocus.addEventListener("change", () => save({ allowCardFocus: dom.cardFocus.checked }));

  window.addEventListener("keydown", async (event) => {
    if (!captureTarget) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
      await endCapture();
      return;
    }
    const chord = chordFromEvent(event);
    if (!chord) return;
    const patch = captureTarget === "voice" ? { voice: chord } : { toggleCard: chord };
    const saved = await save(patch);
    if (saved) await endCapture();
  });

  window.addEventListener("blur", () => {
    if (captureTarget) endCapture();
  });

  host.onSettings?.((next) => {
    settings = next;
    render();
  });

  settings = await host.getSettings();
  render();
  await refreshDevices();
}

startSettings();
