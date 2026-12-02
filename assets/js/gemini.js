import { getSession, getUserPreferences } from "../../supabase-client.js";
import { APP_CONFIG } from "./config.js";

export async function getUserGeminiConfig() {
  const preferences = await getUserPreferences().catch(() => null);
  return {
    primaryKey:"",
    secondaryKey:"",
    primary:{selectedModel:"gemini-3.1-flash-lite"},
    secondary:{selectedModel:"gemini-3.1-flash-lite"},
    ...preferences
  };
}

async function toBase64(file) {
  const dataUrl = await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result||""));
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
  const comma=dataUrl.indexOf(",");
  return comma>=0 ? dataUrl.slice(comma+1) : dataUrl;
}

export async function generateImageMetadata({file,keywordTarget=APP_CONFIG.defaultKeywordTarget}) {
  const session=await getSession();
  if(!session) throw new Error("Authentication required.");
  const imageBase64=await toBase64(file);
  const response=await fetch(APP_CONFIG.apiBase + "/generate",{
    method:"POST",
    headers:{
      "content-type":"application/json",
      "authorization":"Bearer " + session.access_token
    },
    body:JSON.stringify({imageBase64,mimeType:file.type,keywordCount:keywordTarget})
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(payload.error || "Generation failed.");
  return {
    title:String(payload.title||""),
    keywords:Array.isArray(payload.keywords)?payload.keywords.map(String):[],
    remaining:payload.remaining,
    usedKey:"Secure server",
    model:"gemini-3.1-flash-lite"
  };
}
