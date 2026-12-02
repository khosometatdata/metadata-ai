import { getSession, getUserPreferences, saveUserPreferences, supabase } from "../../supabase-client.js";
import { APP_CONFIG } from "./config.js";

export async function getUserGeminiConfig() {
  const preferences = await getUserPreferences().catch(() => null);
  return {
    primaryKey:"",
    secondaryKey:"",
    primary:{selectedModel:"gemini-3.1-flash-lite"},
    secondary:{selectedModel:"gemini-3.1-flash-lite"},
    ...(preferences || {})
  };
}

export async function saveUserKeySlot(_slot,_key) {
  return {ok:false,error:"Client-side Gemini API keys are disabled in production. MetaForge uses the secure server Gemini endpoint."};
}

export async function setUserModelSelection(_slot,_model) {
  const session=await getSession();
  if(!session) throw new Error("Authentication required.");
  const preferences=await getUserPreferences() || {};
  const next={...preferences,default_model:"gemini-3.1-flash-lite"};
  await saveUserPreferences(next);
  return next;
}

export async function validateAndDiscoverForKey() {
  return {ok:false,error:"Model discovery through client API keys is disabled in production."};
}

export async function getAdminGeminiPolicy() {
  const {data,error}=await supabase.from("app_data").select("value").eq("id","00000000-0000-0000-0000-000000000000").eq("key","gemini_policy").maybeSingle();
  if(error) throw error;
  return data?.value || {model:"gemini-3.1-flash-lite",mode:"automatic"};
}

export async function saveAdminGeminiPolicy(policy) {
  const session=await getSession();
  if(!session) throw new Error("Authentication required.");
  const {error}=await supabase.from("app_data").upsert({id:"00000000-0000-0000-0000-000000000000",key:"gemini_policy",value:policy,updated_at:new Date().toISOString()});
  if(error) throw error;
  return policy;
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
    headers:{"content-type":"application/json","authorization":"Bearer " + session.access_token},
    body:JSON.stringify({imageBase64,mimeType:file.type,keywordCount:keywordTarget})
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(payload.error || "Generation failed.");
  return {title:String(payload.title||""),keywords:Array.isArray(payload.keywords)?payload.keywords.map(String):[],remaining:payload.remaining,usedKey:"Secure server",model:"gemini-3.1-flash-lite"};
}
