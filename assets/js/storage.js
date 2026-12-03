const PREFIX = "metaforge_ui_";
const THUMB_DB = "metaforge_thumbnails";
const THUMB_STORE = "thumbnails";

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

function openThumbDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(THUMB_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(THUMB_STORE)) db.createObjectStore(THUMB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open thumbnail storage."));
  });
}

function makeThumbnail(dataUrl, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Could not create thumbnail."));
    img.src = dataUrl;
  });
}

async function putThumbnail(name, value) {
  const db = await openThumbDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(THUMB_STORE, "readwrite");
    tx.objectStore(THUMB_STORE).put(value, String(name));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Could not save thumbnail."));
  });
  db.close();
  return value;
}

async function readThumbnail(name) {
  const db = await openThumbDb();
  const value = await new Promise((resolve, reject) => {
    const tx = db.transaction(THUMB_STORE, "readonly");
    const request = tx.objectStore(THUMB_STORE).get(String(name));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not read thumbnail."));
  });
  db.close();
  return value;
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
  async getThumbnail(name) {
    if (!name) return null;
    try {
      return await readThumbnail(name);
    } catch {
      return null;
    }
  },
  async saveThumbnail(name, value) {
    if (!name || !value) return null;
    try {
      const dataUrl = String(value);
      const thumbnail = await makeThumbnail(dataUrl);
      return await putThumbnail(name, thumbnail);
    } catch {
      try {
        return await putThumbnail(name, String(value));
      } catch {
        return null;
      }
    }
  },
  async deleteThumbnail(name) {
    if (!name) return;
    try {
      const db = await openThumbDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(THUMB_STORE, "readwrite");
        tx.objectStore(THUMB_STORE).delete(String(name));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error("Could not delete thumbnail."));
      });
      db.close();
    } catch {}
  }
};

export default storage;
