// Push-to-talk turn gate. The microphone forwards audio only while the key is
// held. Releasing the key commits the turn once some audio exists. Frames that
// arrive before the realtime socket is open stay queued for that decision.

export function createTalkGate({ held = false, socketOpen = false } = {}) {
  let isHeld = Boolean(held);
  let isOpen = Boolean(socketOpen);
  let pending = false;

  return {
    setHeld(next) {
      const heldNext = Boolean(next);
      if (heldNext === isHeld) return { interrupt: false, commit: false };
      isHeld = heldNext;
      if (isHeld) {
        pending = false;
        return { interrupt: true, commit: false };
      }
      if (!pending || !isOpen) return { interrupt: false, commit: false };
      pending = false;
      return { interrupt: false, commit: true };
    },

    setSocketOpen(open) {
      isOpen = Boolean(open);
      if (!isOpen || !pending) return { flush: false, commit: false };
      if (!isHeld) {
        pending = false;
        return { flush: true, commit: true };
      }
      return { flush: true, commit: false };
    },

    onAudioFrame() {
      if (!isHeld) return "drop";
      pending = true;
      return isOpen ? "send" : "queue";
    }
  };
}
