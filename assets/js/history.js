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

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function freepikEscape(value) {
  return String(value ?? "").replace(/"/g, '""');
}

function downloadCsv(filename, content) {
  const blob=new Blob(["\\ufeff",content],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function exportStockCsv(records=[], site="shutterstock") {
  const rows=Array.isArray(records)?records:[];
  const safeSite=String(site).toLowerCase();

  if(safeSite==="freepik"){
    const lines=["filename;title;tags;is_ai;people_count"];
    for(const r of rows){
      const tags=(r.keywords||[]).map(String).join(", ");
      lines.push([
        freepikEscape(r.filename),
        freepikEscape(r.title),
        freepikEscape(tags),
        "no",
        "0"
      ].join(";"));
    }
    downloadCsv("metaforge-freepik.csv",lines.join("\n"));
    return;
  }

  if(safeSite==="adobe"){
    const lines=["Filename,Title,Keywords,Category,Releases"];
    for(const r of rows){
      const keywords=(r.keywords||[]).map(String).slice(0,49).join(", ");
      lines.push([
        csvEscape(r.filename),
        csvEscape(String(r.title||"").slice(0,200)),
        csvEscape(keywords),
        csvEscape("3"),
        csvEscape("")
      ].join(","));
    }
    downloadCsv("metaforge-adobe-stock.csv",lines.join("\n"));
    return;
  }

  const lines=["Filename,Description,Keywords,Categories,Editorial,Mature content,illustration"];
  for(const r of rows){
    const keywords=(r.keywords||[]).map(String).join(",");
    lines.push([
      csvEscape(r.filename),
      csvEscape(r.title),
      csvEscape(keywords),
      csvEscape(""),
      csvEscape("no"),
      csvEscape("no"),
      csvEscape("no")
    ].join(","));
  }
  downloadCsv("metaforge-shutterstock.csv",lines.join("\n"));
}

export function exportHistoryToCsv(records=[]) {
  exportStockCsv(records,"shutterstock");
}
