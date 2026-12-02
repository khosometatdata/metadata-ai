import { APP_CONFIG } from "./config.js";
import { formatMetadataForClipboard as formatClipboard } from "./utils.js";

export function validateImageFile(file) {
  if (!file) return { valid:false, error:"Please select an image." };
  const allowed = ["image/jpeg","image/png","image/webp","image/gif"];
  if (!allowed.includes(file.type)) return { valid:false, error:"Unsupported image type. Please use JPG, JPEG, PNG, or WEBP." };
  if (file.size > APP_CONFIG.maxFileSizeMB * 1024 * 1024) {
    return { valid:false, error:`Image exceeds the ${APP_CONFIG.maxFileSizeMB} MB limit.` };
  }
  return { valid:true };
}

export function formatMetadataForClipboard(title, keywords) {
  return formatClipboard(title, keywords);
}
