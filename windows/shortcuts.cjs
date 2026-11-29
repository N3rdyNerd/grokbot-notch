// Shortcut matching for the Windows companion.
// The key watcher reports virtual-key state, including keys VoiceAttack injects,
// and this module decides when a configured chord goes down or up.

const VK = {
  ctrl: 0x11,
  alt: 0x12,
  shift: 0x10,
  lwin: 0x5b,
  rwin: 0x5c
};

const DEFAULT_TOGGLE = { code: "Space", ctrl: true, alt: true, shift: false, meta: false };
const DEFAULT_VOICE = { code: "KeyG", ctrl: true, alt: false, shift: true, meta: false };

const DEFAULT_SETTINGS = {
  version: 1,
  toggleCard: { ...DEFAULT_TOGGLE },
  voice: { ...DEFAULT_VOICE },
  voiceMode: "toggle",
  outputDeviceId: "",
  outputDeviceLabel: "",
  mirrorOutputDeviceId: "",
  mirrorOutputDeviceLabel: "",
  inputDeviceId: "",
  inputDeviceLabel: "",
  globalNavKeys: false,
  hotkeysFocusOverlay: false,
  allowCardFocus: true
};

const NAMED_KEYS = {
  Space: 0x20,
  Enter: 0x0d,
  Tab: 0x09,
  Escape: 0x1b,
  Backspace: 0x08,
  ArrowLeft: 0x25,
  ArrowUp: 0x26,
  ArrowRight: 0x27,
  ArrowDown: 0x28,
  Home: 0x24,
  End: 0x23,
  PageUp: 0x21,
  PageDown: 0x22,
  Insert: 0x2d,
  Delete: 0x2e,
  Minus: 0xbd,
  Equal: 0xbb,
  BracketLeft: 0xdb,
  BracketRight: 0xdd,
  Backslash: 0xdc,
  Semicolon: 0xba,
  Quote: 0xde,
  Comma: 0xbc,
  Period: 0xbe,
  Slash: 0xbf,
  Backquote: 0xc0,
  Pause: 0x13,
  ScrollLock: 0x91,
  PrintScreen: 0x2c,
  NumpadMultiply: 0x6a,
  NumpadAdd: 0x6b,
  NumpadSubtract: 0x6d,
  NumpadDecimal: 0x6e,
  NumpadDivide: 0x6f,
  AudioVolumeMute: 0xad,
  AudioVolumeDown: 0xae,
  AudioVolumeUp: 0xaf,
  MediaTrackNext: 0xb0,
  MediaTrackPrevious: 0xb1,
  MediaStop: 0xb2,
  MediaPlayPause: 0xb3
};

const KEY_LABELS = {
  Space: "Space",
  Enter: "Enter",
  Escape: "Esc",
  Tab: "Tab",
  Backspace: "Backspace",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  PageUp: "Page Up",
  PageDown: "Page Down",
  MediaPlayPause: "Media Play",
  MediaTrackNext: "Media Next",
  MediaTrackPrevious: "Media Previous",
  MediaStop: "Media Stop",
  AudioVolumeMute: "Mute",
  AudioVolumeDown: "Volume Down",
  AudioVolumeUp: "Volume Up"
};

const ACCELERATOR_KEYS = {
  Space: "Space",
  Enter: "Enter",
  Escape: "Escape",
  Tab: "Tab",
  Backspace: "Backspace",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  MediaPlayPause: "MediaPlayPause",
  MediaTrackNext: "MediaNextTrack",
  MediaTrackPrevious: "MediaPreviousTrack",
  MediaStop: "MediaStop",
  AudioVolumeMute: "VolumeMute",
  AudioVolumeDown: "VolumeDown",
  AudioVolumeUp: "VolumeUp"
};

function codeToVirtualKey(code) {
  if (typeof code !== "string" || !code) return null;
  if (NAMED_KEYS[code]) return NAMED_KEYS[code];
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1].charCodeAt(0);
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return 0x30 + Number(digit[1]);
  const numpad = /^Numpad([0-9])$/.exec(code);
  if (numpad) return 0x60 + Number(numpad[1]);
  const fn = /^F([1-9]|1[0-9]|2[0-4])$/.exec(code);
  if (fn) return 0x70 + Number(fn[1]) - 1;
  return null;
}

function formatKeyCode(code) {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  return code || "?";
}

function acceleratorKey(code) {
  if (ACCELERATOR_KEYS[code]) return ACCELERATOR_KEYS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  return formatKeyCode(code);
}

function formatChord(chord) {
  const parts = [];
  if (chord?.ctrl) parts.push("Ctrl");
  if (chord?.alt) parts.push("Alt");
  if (chord?.shift) parts.push("Shift");
  if (chord?.meta) parts.push("Win");
  parts.push(formatKeyCode(chord?.code));
  return parts.join("+");
}

function toAccelerator(chord) {
  const parts = [];
  if (chord?.meta) parts.push("Super");
  if (chord?.ctrl) parts.push("Control");
  if (chord?.alt) parts.push("Alt");
  if (chord?.shift) parts.push("Shift");
  parts.push(acceleratorKey(chord?.code));
  return parts.join("+");
}

function chordIsHeld(chord, states) {
  const main = codeToVirtualKey(chord && chord.code);
  if (!main || !states || !states[main]) return false;
  if (Boolean(states[VK.ctrl]) !== Boolean(chord.ctrl)) return false;
  if (Boolean(states[VK.alt]) !== Boolean(chord.alt)) return false;
  if (Boolean(states[VK.shift]) !== Boolean(chord.shift)) return false;
  const win = Boolean(states[VK.lwin] || states[VK.rwin]);
  if (win !== Boolean(chord.meta)) return false;
  return true;
}

function chordsEqual(left, right) {
  if (!left || !right) return false;
  return (
    left.code === right.code &&
    Boolean(left.ctrl) === Boolean(right.ctrl) &&
    Boolean(left.alt) === Boolean(right.alt) &&
    Boolean(left.shift) === Boolean(right.shift) &&
    Boolean(left.meta) === Boolean(right.meta)
  );
}

function chordEdges(chords, previousDown, states) {
  const nextDown = {};
  const events = [];
  const baseline = previousDown == null;
  for (const chord of chords) {
    const down = chordIsHeld(chord, states);
    nextDown[chord.id] = down;
    if (baseline) continue;
    const wasDown = Boolean(previousDown[chord.id]);
    if (down && !wasDown) events.push({ id: chord.id, phase: "down" });
    else if (!down && wasDown) events.push({ id: chord.id, phase: "up" });
  }
  return { events, nextDown };
}

function parseKeyStateLine(line) {
  const text = String(line || "").trim();
  if (!text || text === "ready") return null;
  const states = {};
  let found = false;
  for (const part of text.split(/\s+/)) {
    const match = /^(\d+):([01])$/.exec(part);
    if (!match) continue;
    states[Number(match[1])] = match[2] === "1";
    found = true;
  }
  return found ? states : null;
}

function normalizeChord(value, fallback) {
  if (!value || typeof value !== "object") return { ...fallback };
  const code = typeof value.code === "string" ? value.code : "";
  if (!codeToVirtualKey(code)) return { ...fallback };
  return {
    code,
    ctrl: Boolean(value.ctrl),
    alt: Boolean(value.alt),
    shift: Boolean(value.shift),
    meta: Boolean(value.meta)
  };
}

function normalizeDeviceId(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 256) return "";
  if (/[\u0000\r\n]/.test(trimmed)) return "";
  return trimmed;
}

function normalizeLabel(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000\r\n]/g, " ").trim().slice(0, 200);
}

function normalizeSettings(input) {
  const source = input && typeof input === "object" ? input : {};
  return {
    version: 1,
    toggleCard: normalizeChord(source.toggleCard, DEFAULT_SETTINGS.toggleCard),
    voice: normalizeChord(source.voice, DEFAULT_SETTINGS.voice),
    voiceMode: source.voiceMode === "ptt" ? "ptt" : "toggle",
    outputDeviceId: normalizeDeviceId(source.outputDeviceId),
    outputDeviceLabel: normalizeLabel(source.outputDeviceLabel),
    mirrorOutputDeviceId: normalizeDeviceId(source.mirrorOutputDeviceId),
    mirrorOutputDeviceLabel: normalizeLabel(source.mirrorOutputDeviceLabel),
    inputDeviceId: normalizeDeviceId(source.inputDeviceId),
    inputDeviceLabel: normalizeLabel(source.inputDeviceLabel),
    globalNavKeys: source.globalNavKeys === true,
    hotkeysFocusOverlay: source.hotkeysFocusOverlay === true,
    allowCardFocus: source.allowCardFocus !== false
  };
}

function validateSettingsPatch(current, patch) {
  const base = normalizeSettings(current);
  const incoming = patch && typeof patch === "object" ? patch : {};
  if (incoming.toggleCard && !codeToVirtualKey(incoming.toggleCard.code)) {
    return { ok: false, error: "That key can't be watched globally.", settings: base };
  }
  if (incoming.voice && !codeToVirtualKey(incoming.voice.code)) {
    return { ok: false, error: "That key can't be watched globally.", settings: base };
  }
  const next = normalizeSettings({ ...base, ...incoming });
  if (chordsEqual(next.toggleCard, next.voice)) {
    return { ok: false, error: "Use a different key for each shortcut.", settings: base };
  }
  return { ok: true, error: "", settings: next };
}

function watchedVirtualKeys(settings) {
  const normalized = normalizeSettings(settings);
  const keys = new Set([VK.ctrl, VK.alt, VK.shift, VK.lwin, VK.rwin]);
  for (const chord of [normalized.toggleCard, normalized.voice]) {
    const virtualKey = codeToVirtualKey(chord.code);
    if (virtualKey) keys.add(virtualKey);
  }
  return [...keys].sort((left, right) => left - right);
}

function presentSettings(settings) {
  const normalized = normalizeSettings(settings);
  return {
    ...normalized,
    labels: {
      toggleCard: formatChord(normalized.toggleCard),
      voice: formatChord(normalized.voice)
    }
  };
}

module.exports = {
  VK,
  DEFAULT_SETTINGS,
  codeToVirtualKey,
  formatChord,
  toAccelerator,
  chordIsHeld,
  chordEdges,
  chordsEqual,
  watchedVirtualKeys,
  normalizeSettings,
  parseKeyStateLine,
  validateSettingsPatch,
  presentSettings
};
