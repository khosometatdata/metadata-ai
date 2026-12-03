import { getGenerationHistory, deleteGenerationHistory, saveGeneration } from "../../app-data.js";
import { getSession, supabase } from "../../supabase-client.js";
import storage from "./storage.js";

function normalize(row) {
  return {
    id:row.id,
    userId:row.user_id,
    filename:row.filename || "",
    title:row.title || "",
    keywords:Array.isArray(row.keywords) ? row.keywords : [],
    createdAt:row.created_at,
    thumbKey:row.id
  };
}

export async function getUserHistory() {
  const rows = await getGenerationHistory({limit:100});
  return rows.map(normalize);
}

export async function addHistoryRecord({filename,title="",keywords=[],thumbDataUrl=""}) {
  const record = await saveGeneration({filename,title,keywords});
  if (thumbDataUrl) {
    await storage.saveThumbnail(record.id, thumbDataUrl);
    if (filename) await storage.saveThumbnail(filename, thumbDataUrl);
  }
  return record;
}

export async function getHistoryThumbnail(record) {
  if (!record) return null;
  return storage.getThumbnail(record.thumbKey || record.id)
    || storage.getThumbnail(record.filename);
}

export async function deleteHistoryRecord(id) {
  await deleteGenerationHistory(id);
  await storage.deleteThumbnail(id);
  return true;
}

export async function clearUserHistory() {
  const session = await getSession();
  if (!session) throw new Error("You must be signed in.");
  const {data,error}=await supabase.from("generation_history").select("id,filename").eq("user_id",session.user.id);
  if(error) throw error;
  const {error:deleteError}=await supabase.from("generation_history").delete().eq("user_id",session.user.id);
  if(deleteError) throw deleteError;
  await Promise.all((data||[]).flatMap(row => [storage.deleteThumbnail(row.id), storage.deleteThumbnail(row.filename)]));
  return true;
}

export function exportHistoryToCsv(records=[]) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines=["filename,title,keywords,date"];
  for (const r of records) {
    lines.push([esc(r.filename),esc(r.title),esc((r.keywords||[]).join(", ")),esc(r.createdAt)].join(","));
  }
  const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download="metaforge-history.csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
