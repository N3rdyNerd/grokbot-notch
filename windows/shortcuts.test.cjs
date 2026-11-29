const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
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
  VK
} = require("./shortcuts.cjs");
const { loadSettings, saveSettings } = require("./settings-store.cjs");

const ctrlAltSpace = { code: "Space", ctrl: true, alt: true, shift: false, meta: false };
const ctrlShiftG = { code: "KeyG", ctrl: true, alt: false, shift: true, meta: false };

test("defaults keep the current Windows shortcuts and leave the game alone", () => {
  assert.deepEqual(DEFAULT_SETTINGS.toggleCard, ctrlAltSpace);
  assert.deepEqual(DEFAULT_SETTINGS.voice, ctrlShiftG);
  assert.equal(DEFAULT_SETTINGS.voiceMode, "toggle");
  assert.equal(DEFAULT_SETTINGS.globalNavKeys, false);
  assert.equal(DEFAULT_SETTINGS.hotkeysFocusOverlay, false);
  assert.equal(DEFAULT_SETTINGS.allowCardFocus, true);
  assert.equal(DEFAULT_SETTINGS.outputDeviceId, "");
  assert.equal(DEFAULT_SETTINGS.mirrorOutputDeviceId, "");
  assert.equal(DEFAULT_SETTINGS.inputDeviceId, "");
});

test("virtual keys cover letters, F13-F24, and media keys VoiceAttack can hold", () => {
  assert.equal(codeToVirtualKey("KeyG"), 0x47);
  assert.equal(codeToVirtualKey("Space"), 0x20);
  assert.equal(codeToVirtualKey("F13"), 0x7c);
  assert.equal(codeToVirtualKey("F24"), 0x87);
  assert.equal(codeToVirtualKey("Digit1"), 0x31);
  assert.equal(codeToVirtualKey("ArrowLeft"), 0x25);
  assert.equal(codeToVirtualKey("MediaPlayPause"), 0xb3);
  assert.equal(codeToVirtualKey("ControlLeft"), null);
  assert.equal(codeToVirtualKey(""), null);
});

test("chord labels and Electron accelerators", () => {
  assert.equal(formatChord(ctrlAltSpace), "Ctrl+Alt+Space");
  assert.equal(formatChord(ctrlShiftG), "Ctrl+Shift+G");
  assert.equal(formatChord({ code: "F13", ctrl: false, alt: false, shift: false, meta: false }), "F13");
  assert.equal(toAccelerator(ctrlAltSpace), "Control+Alt+Space");
  assert.equal(toAccelerator(ctrlShiftG), "Control+Shift+G");
  assert.equal(toAccelerator({ code: "F13", ctrl: false, alt: false, shift: false, meta: false }), "F13");
  assert.equal(toAccelerator({ code: "ArrowLeft", ctrl: false, alt: false, shift: false, meta: true }), "Super+Left");
});

test("a chord is down only when the key and the exact modifiers match", () => {
  const states = {
    [VK.ctrl]: true,
    [VK.alt]: true,
    [VK.shift]: false,
    [VK.lwin]: false,
    [VK.rwin]: false,
    [codeToVirtualKey("Space")]: true,
    [codeToVirtualKey("KeyG")]: false
  };
  assert.equal(chordIsHeld(ctrlAltSpace, states), true);
  assert.equal(chordIsHeld(ctrlShiftG, states), false);
  assert.equal(chordIsHeld({ ...ctrlAltSpace, shift: true }, states), false);
  assert.equal(chordIsHeld({ code: "F13", ctrl: false, alt: false, shift: false, meta: false }, states), false);

  const withWin = { ...states, [VK.rwin]: true };
  assert.equal(chordIsHeld(ctrlAltSpace, withWin), false);
  assert.equal(
    chordIsHeld(
      { code: "F13", ctrl: false, alt: false, shift: false, meta: true },
      {
        [VK.ctrl]: false,
        [VK.alt]: false,
        [VK.shift]: false,
        [VK.lwin]: true,
        [VK.rwin]: false,
        [codeToVirtualKey("F13")]: true
      }
    ),
    true
  );
  assert.equal(
    chordIsHeld(
      { code: "F13", ctrl: false, alt: false, shift: false, meta: false },
      { [VK.ctrl]: true, [VK.alt]: true, [codeToVirtualKey("F13")]: true }
    ),
    false
  );
});

test("edges fire on press and release and ignore the first sample", () => {
  const chords = [
    { id: "toggleCard", ...ctrlAltSpace },
    { id: "voice", ...ctrlShiftG }
  ];
  const up = {
    [VK.ctrl]: false,
    [VK.alt]: false,
    [VK.shift]: false,
    [VK.lwin]: false,
    [VK.rwin]: false,
    [codeToVirtualKey("Space")]: false,
    [codeToVirtualKey("KeyG")]: false
  };
  const held = { ...up, [VK.ctrl]: true, [VK.shift]: true, [codeToVirtualKey("KeyG")]: true };

  const baseline = chordEdges(chords, null, up);
  assert.deepEqual(baseline.events, []);

  const press = chordEdges(chords, baseline.nextDown, held);
  assert.deepEqual(press.events, [{ id: "voice", phase: "down" }]);

  const still = chordEdges(chords, press.nextDown, held);
  assert.deepEqual(still.events, []);

  const release = chordEdges(chords, still.nextDown, up);
  assert.deepEqual(release.events, [{ id: "voice", phase: "up" }]);
});

test("key watcher lines become a virtual-key map", () => {
  assert.equal(parseKeyStateLine("ready"), null);
  assert.equal(parseKeyStateLine(""), null);
  assert.deepEqual(parseKeyStateLine("17:1 18:0 32:1 junk 71:0"), {
    17: true,
    18: false,
    32: true,
    71: false
  });
});

test("normalize keeps known fields and drops a chord this watcher cannot see", () => {
  const normalized = normalizeSettings({
    voiceMode: "ptt",
    globalNavKeys: true,
    hotkeysFocusOverlay: true,
    allowCardFocus: false,
    outputDeviceId: "headset",
    outputDeviceLabel: "Headphones",
    mirrorOutputDeviceId: "cable",
    mirrorOutputDeviceLabel: "CABLE Input",
    inputDeviceId: "mic",
    inputDeviceLabel: "Yeti",
    toggleCard: { code: "F13", ctrl: false, alt: false, shift: false, meta: false },
    voice: { code: "NotAKey", ctrl: true },
    extra: "nope"
  });
  assert.equal(normalized.voiceMode, "ptt");
  assert.equal(normalized.globalNavKeys, true);
  assert.equal(normalized.hotkeysFocusOverlay, true);
  assert.equal(normalized.allowCardFocus, false);
  assert.equal(normalized.outputDeviceId, "headset");
  assert.equal(normalized.mirrorOutputDeviceLabel, "CABLE Input");
  assert.deepEqual(normalized.toggleCard, { code: "F13", ctrl: false, alt: false, shift: false, meta: false });
  assert.deepEqual(normalized.voice, DEFAULT_SETTINGS.voice);
  assert.equal(normalized.extra, undefined);
  assert.equal(normalizeSettings({ voiceMode: "shout" }).voiceMode, "toggle");
  assert.equal(normalizeSettings({ outputDeviceId: "bad\nid" }).outputDeviceId, "");
});

test("two shortcuts cannot share one chord", () => {
  const current = normalizeSettings(DEFAULT_SETTINGS);
  const rejected = validateSettingsPatch(current, { voice: { ...ctrlAltSpace } });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.settings.voice, current.voice);

  const unknown = validateSettingsPatch(current, {
    toggleCard: { code: "ControlLeft", ctrl: false, alt: false, shift: false, meta: false }
  });
  assert.equal(unknown.ok, false);

  const accepted = validateSettingsPatch(current, {
    voiceMode: "ptt",
    voice: { code: "F14", ctrl: false, alt: false, shift: false, meta: false }
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.settings.voiceMode, "ptt");
  assert.equal(accepted.settings.voice.code, "F14");
  assert.equal(chordsEqual(accepted.settings.toggleCard, accepted.settings.voice), false);
});

test("watched keys include modifiers and both shortcuts", () => {
  const keys = watchedVirtualKeys(normalizeSettings(DEFAULT_SETTINGS));
  for (const vk of [VK.ctrl, VK.alt, VK.shift, VK.lwin, VK.rwin, 0x20, 0x47]) {
    assert.equal(keys.includes(vk), true);
  }
  assert.deepEqual(keys, [...keys].sort((a, b) => a - b));
});

test("settings file round-trips and invalid files fall back to defaults", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "notch-settings-"));
  const filePath = path.join(directory, "settings.json");
  assert.equal(loadSettings(filePath).voiceMode, "toggle");
  const saved = saveSettings(filePath, {
    voiceMode: "ptt",
    inputDeviceId: "mic-1",
    voice: { code: "F13", ctrl: false, alt: false, shift: false, meta: false }
  });
  assert.equal(saved.voiceMode, "ptt");
  assert.deepEqual(loadSettings(filePath).voice, saved.voice);
  fs.writeFileSync(filePath, "{", "utf8");
  assert.equal(loadSettings(filePath).voiceMode, "toggle");
  fs.rmSync(directory, { recursive: true, force: true });
});

test("key watcher script reads key state without executing caller text", () => {
  const source = fs.readFileSync(path.join(__dirname, "key-state.ps1"), "utf8");
  assert.match(source, /GetAsyncKeyState/);
  assert.match(source, /VirtualKeys/);
  assert.doesNotMatch(source, /Invoke-Expression/);
  assert.doesNotMatch(source, /iex /i);
});
