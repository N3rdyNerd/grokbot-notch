import test from "node:test";
import assert from "node:assert/strict";
import { createTalkGate } from "./talk-gate.js";
import { resolveMirrorDeviceId } from "./audio-routing.js";

test("push-to-talk drops audio until the key is held, then commits on release", () => {
  const gate = createTalkGate({ held: false, socketOpen: true });
  assert.equal(gate.onAudioFrame(), "drop");

  const press = gate.setHeld(true);
  assert.deepEqual(press, { interrupt: true, commit: false });
  assert.equal(gate.onAudioFrame(), "send");
  assert.equal(gate.onAudioFrame(), "send");

  const release = gate.setHeld(false);
  assert.deepEqual(release, { interrupt: false, commit: true });
  assert.equal(gate.onAudioFrame(), "drop");
});

test("a release with no audio does not commit an empty turn", () => {
  const gate = createTalkGate({ held: true, socketOpen: true });
  assert.deepEqual(gate.setHeld(false), { interrupt: false, commit: false });
});

test("audio captured before the socket opens is committed when the key is already up", () => {
  const gate = createTalkGate({ held: true, socketOpen: false });
  assert.equal(gate.onAudioFrame(), "queue");
  assert.deepEqual(gate.setHeld(false), { interrupt: false, commit: false });
  assert.deepEqual(gate.setSocketOpen(true), { flush: true, commit: true });
  assert.equal(gate.onAudioFrame(), "drop");
});

test("audio captured before the socket opens keeps streaming when the key is still held", () => {
  const gate = createTalkGate({ held: true, socketOpen: false });
  assert.equal(gate.onAudioFrame(), "queue");
  assert.deepEqual(gate.setSocketOpen(true), { flush: true, commit: false });
  assert.equal(gate.onAudioFrame(), "send");
  assert.deepEqual(gate.setHeld(false), { interrupt: false, commit: true });
});

test("holding again interrupts and starts a fresh utterance", () => {
  const gate = createTalkGate({ held: false, socketOpen: true });
  gate.setHeld(true);
  gate.onAudioFrame();
  gate.setHeld(false);
  const again = gate.setHeld(true);
  assert.deepEqual(again, { interrupt: true, commit: false });
  assert.deepEqual(gate.setHeld(false), { interrupt: false, commit: false });
});

test("repeated hold updates do not interrupt twice", () => {
  const gate = createTalkGate({ held: true, socketOpen: true });
  assert.deepEqual(gate.setHeld(true), { interrupt: false, commit: false });
});

test("mirror output is skipped when it is blank or the same device as the main speakers", () => {
  assert.equal(resolveMirrorDeviceId("headset", "cable"), "cable");
  assert.equal(resolveMirrorDeviceId("headset", "headset"), "");
  assert.equal(resolveMirrorDeviceId("headset", ""), "");
  assert.equal(resolveMirrorDeviceId("", "cable"), "cable");
});
