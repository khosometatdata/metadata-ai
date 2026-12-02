const PREFIX = "metaforge_ui_";

export const STORAGE_KEYS = {
  SETTINGS: "settings",
  BRAND: "brand"
};

function key(name) {
  return PREFIX + name;
}

function readJson(name, fallback) {
  try {
    const raw = localStorage.getItem(key(name));
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  localStorage.setItem(key(name), JSON.stringify(value));
}

export const storage = {
  read(name, fallback) {
    return readJson(name, fallback);
  },
  write(name, value) {
    writeJson(name, value);
  },
  getBrandName() {
    return localStorage.getItem(key(STORAGE_KEYS.BRAND)) || "MetaForge AI";
  },
  setBrandName(name) {
    const clean = String(name || "").trim();
    if (clean) localStorage.setItem(key(STORAGE_KEYS.BRAND), clean);
  },
  async getThumbnail() {
    return null;
  },
  async saveThumbnail() {
    return null;
  }
};

export default storage;
