export function resolveMirrorDeviceId(outputDeviceId, mirrorOutputDeviceId) {
  const mirror = typeof mirrorOutputDeviceId === "string" ? mirrorOutputDeviceId : "";
  if (!mirror || mirror === outputDeviceId) return "";
  return mirror;
}

export async function applyOutputSink(target, deviceId) {
  if (!target || typeof target.setSinkId !== "function") {
    if (deviceId) throw new Error("This build cannot choose an output device.");
    return;
  }
  await target.setSinkId(deviceId || "");
}
