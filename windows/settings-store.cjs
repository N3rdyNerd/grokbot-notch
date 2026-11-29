const fs = require("node:fs");
const path = require("node:path");
const { DEFAULT_SETTINGS, normalizeSettings } = require("./shortcuts.cjs");

function loadSettings(filePath) {
  try {
    return normalizeSettings(JSON.parse(fs.readFileSync(filePath, "utf8")));
  } catch {
    return normalizeSettings(DEFAULT_SETTINGS);
  }
}

function saveSettings(filePath, settings) {
  const normalized = normalizeSettings(settings);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
  fs.renameSync(temporaryPath, filePath);
  return normalized;
}

module.exports = { loadSettings, saveSettings };
