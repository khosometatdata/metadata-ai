import { getSession, getUserPreferences, saveUserPreferences, supabase } from "../../supabase-client.js";
import { APP_CONFIG } from "./config.js";

const LEGACY_KEY_STORAGE="metaforge_gemini_api_key";
const FIXED_MODEL="gemini-3.1-flash-lite";

const apiRequest=async(path,options={})=>{
  const session=await getSession();
  if(!session) throw new Error("Authentication required.");
  return fetch(APP_CONFIG.apiBase+path,{
    ...options,
    headers:{
      "content-type":"application/json",
      "authorization":"Bearer "+session.access_token,
      ...(options.headers||{})
    }
  });
};

export async function getUserGeminiConfig(){
  const preferences=await getUserPreferences().catch(()=>null);
  let configured=false;
  try{
    const response=await apiRequest("/get-key",{method:"POST",body:"{}"});
    const payload=await response.json().catch(()=>({}));
    configured=Boolean(response.ok&&payload.configured);

    const legacyKey=localStorage.getItem(LEGACY_KEY_STORAGE)||"";
    if(!configured&&legacyKey){
      const migrate=await apiRequest("/save-key",{method:"POST",body:JSON.stringify({apiKey:legacyKey})});
      if(migrate.ok){
        localStorage.removeItem(LEGACY_KEY_STORAGE);
        configured=true;
      }
    }
  }catch{}
  return {...preferences,primaryKey:configured?"saved":"",hasPrimaryKey:configured,secondaryKey:"",primary:{...(preferences?.primary||{}),selectedModel:FIXED_MODEL},secondary:{...(preferences?.secondary||{}),selectedModel:FIXED_MODEL}};
}

export async function saveUserKeySlot(_slot,key){
  const value=String(key||"").trim();
  if(!value) throw new Error("API key is required.");
  const response=await apiRequest("/save-key",{method:"POST",body:JSON.stringify({apiKey:value})});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok) throw new Error(payload.error||"API key validation failed.");
  localStorage.removeItem(LEGACY_KEY_STORAGE);
  return {ok:true,model:FIXED_MODEL};
}

export async function clearUserKeySlot(){
  const response=await apiRequest("/clear-key",{method:"POST",body:"{}"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok) throw new Error(payload.error||"Could not remove API key.");
  localStorage.removeItem(LEGACY_KEY_STORAGE);
  return {ok:true};
}

export async function setUserModelSelection(){
  const session=await getSession();if(!session) throw new Error("Authentication required.");
  const preferences=await getUserPreferences()||{};
  const next={...preferences,default_model:FIXED_MODEL,primary:{...(preferences.primary||{}),selectedModel:FIXED_MODEL}};
  await saveUserPreferences(next);return next;
}

export async function validateAndDiscoverForKey(key){
  const value=String(key||"").trim();
  if(!value) return {ok:false,error:"API key is required."};
  const response=await apiRequest("/validate-key",{method:"POST",body:JSON.stringify({apiKey:value})});
  const payload=await response.json().catch(()=>({}));
  return response.ok?{ok:true,model:FIXED_MODEL}:{ok:false,error:payload.error||"Invalid API key."};
}

async function toBase64(file){
  const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||""));reader.onerror=reject;reader.readAsDataURL(file);});
  const comma=dataUrl.indexOf(",");
  return comma>=0?dataUrl.slice(comma+1):dataUrl;
}

export async function generateImageMetadata({file,keywordTarget=APP_CONFIG.defaultKeywordTarget,prefix="",suffix=""}){
  const session=await getSession();if(!session) throw new Error("Authentication required.");
  const imageBase64=await toBase64(file);
  const response=await fetch(APP_CONFIG.apiBase+"/generate",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer "+session.access_token},
    body:JSON.stringify({imageBase64,mimeType:file.type,keywordCount:keywordTarget,prefix:String(prefix||"").trim(),suffix:String(suffix||"").trim()})
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(payload.error||"Generation failed.");
  return {title:String(payload.title||""),keywords:Array.isArray(payload.keywords)?payload.keywords.map(String):[],remaining:payload.remaining,usedKey:"Your saved API key",model:FIXED_MODEL};
}

export async function getAdminGeminiPolicy(){
  const {data,error}=await supabase.from("app_data").select("value").eq("id","00000000-0000-0000-0000-000000000000").eq("key","gemini_policy").maybeSingle();
  if(error) throw error;return data?.value||{model:FIXED_MODEL,mode:"automatic"};
}

export async function saveAdminGeminiPolicy(policy){
  const session=await getSession();if(!session) throw new Error("Authentication required.");
  const {error}=await supabase.from("app_data").upsert({id:"00000000-0000-0000-0000-000000000000",key:"gemini_policy",value:policy,updated_at:new Date().toISOString()});
  if(error) throw error;return policy;
}
