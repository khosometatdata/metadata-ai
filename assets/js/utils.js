export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

export function validatePasswordStrength(password) {
  const value = String(password || "");
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return "Password must contain at least one letter and one number.";
  return "";
}

export function sanitizeTitle(value, max = 100) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function normalizeKeywords(input, max = 50) {
  const raw = Array.isArray(input) ? input : [input];
  const out = [];
  for (const value of raw) {
    for (const part of String(value || "").split(",")) {
      const clean = part.replace(/\s+/g, " ").trim();
      if (!clean) continue;
      const exists = out.some((x) => x.toLowerCase() === clean.toLowerCase());
      if (!exists) out.push(clean);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export function formatBytes(bytes = 0) {
  if (!bytes) return "0 B";
  const units = ["B","KB","MB","GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

export function generateId(prefix = "id") {
  return `${prefix}_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
}

export function csvEscape(value = "") {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatMetadataForClipboard(title, keywords = []) {
  return `Title: ${title}\nKeywords: ${keywords.join(", ")}`;
}

export function showToast(message, type = "info") {
  const existing = document.querySelector(".mf-toast");
  existing?.remove();
  const el = document.createElement("div");
  el.className = "mf-toast";
  el.textContent = String(message || "");
  el.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:9999;max-width:420px;padding:12px 16px;border-radius:8px;background:var(--surface,#fff);color:var(--text-primary,#111);border:1px solid var(--border-color,#ddd);box-shadow:0 8px 24px rgba(0,0,0,.12);";
  if (type === "error") el.style.borderColor = "var(--danger,#dc2626)";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

export async function confirmDialog({title="Confirm", message="", confirmText="Confirm", danger=false} = {}) {
  return window.confirm(`${title}\n\n${message}`);
}
