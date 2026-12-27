const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}})

const getSupabaseUrl=(env)=>env.SUPABASE_URL||env.VITE_SUPABASE_URL
const getSupabaseAnonKey=(env)=>env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY

const supabaseFetch=async(env,path,auth,options={})=>{
  const headers={...(options.headers||{}),authorization:auth,apikey:getSupabaseAnonKey(env),'content-type':'application/json'}
  return fetch(getSupabaseUrl(env)+path,{...options,headers})
}

const getAuthUser=async(env,auth)=>{
  if(!auth.toLowerCase().startsWith('bearer ')) return null
  const response=await fetch(getSupabaseUrl(env)+'/auth/v1/user',{headers:{authorization:auth,apikey:getSupabaseAnonKey(env)}})
  if(!response.ok) return null
  return response.json().catch(()=>null)
}

const toBase64=(bytes)=>{
  let binary=''
  const chunk=0x8000
  for(let i=0;i<bytes.length;i+=chunk) binary+=String.fromCharCode(...bytes.subarray(i,i+chunk))
  return btoa(binary)
}

const fromBase64=(value)=>{
  const binary=atob(value)
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i)
  return bytes
}

const getEncryptionKey=async(env)=>{
  if(!env.GEMINI_KEY_ENCRYPTION_SECRET) throw new Error('Gemini key encryption is not configured')
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.GEMINI_KEY_ENCRYPTION_SECRET))
  return crypto.subtle.importKey('raw',digest,{name:'AES-GCM'},false,['encrypt','decrypt'])
}

const encryptApiKey=async(env,value)=>{
  const key=await getEncryptionKey(env)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(value))
  return 'v1.'+toBase64(iv)+'.'+toBase64(new Uint8Array(ciphertext))
}

const decryptApiKey=async(env,value)=>{
  const parts=String(value||'').split('.')
  if(parts.length!==3||parts[0]!=='v1') throw new Error('Stored Gemini key format is invalid')
  const key=await getEncryptionKey(env)
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(parts[1])},key,fromBase64(parts[2]))
  return new TextDecoder().decode(plaintext)
}

const fetchStoredApiKey=async(env,auth,userId)=>{
  const response=await supabaseFetch(env,'/rest/v1/user_gemini_keys?select=encrypted_key&user_id=eq.'+encodeURIComponent(userId)+'&limit=1',auth)
  if(!response.ok) throw new Error('Could not load saved Gemini API key')
  const rows=await response.json()
  if(!rows?.length) return ''
  return decryptApiKey(env,rows[0].encrypted_key)
}

const saveEncryptedApiKey=async(env,auth,userId,apiKey)=>{
  const encryptedKey=await encryptApiKey(env,apiKey)
  const response=await supabaseFetch(env,'/rest/v1/user_gemini_keys?on_conflict=user_id',auth,{method:'POST',headers:{prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:userId,encrypted_key:encryptedKey,updated_at:new Date().toISOString()})})
  if(!response.ok){const detail=await response.text();throw new Error('Could not save Gemini API key: '+detail.slice(0,300))}
}

const clearStoredApiKey=async(env,auth,userId)=>{
  const response=await supabaseFetch(env,'/rest/v1/user_gemini_keys?user_id=eq.'+encodeURIComponent(userId),auth,{method:'DELETE'})
  if(!response.ok) throw new Error('Could not remove saved Gemini API key')
}

const validateGeminiKey=async(apiKey)=>{
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models?key='+encodeURIComponent(apiKey))
  return response.ok
}

export default {
  async fetch(request, env) {
    if(request.method==='OPTIONS') return json({},204)
    const url=new URL(request.url)

    if(url.pathname==='/api/health'){
      return json({ok:true,geminiConfigured:Boolean(env.GEMINI_API_KEY),supabaseConfigured:Boolean(getSupabaseUrl(env)&&getSupabaseAnonKey(env)),keyEncryptionConfigured:Boolean(env.GEMINI_KEY_ENCRYPTION_SECRET)})
    }

    if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const allowedPaths=['/api/generate','/api/validate-key','/api/save-key','/api/get-key','/api/clear-key']
    if(!allowedPaths.includes(url.pathname)) return json({error:'Not found'},404)
    if(request.method!=='POST') return json({error:'Method not allowed'},405)
    if(!getSupabaseUrl(env)||!getSupabaseAnonKey(env)) return json({error:'Supabase service is not configured'},503)

    const auth=request.headers.get('authorization')||''
    const user=await getAuthUser(env,auth)
    if(!user?.id) return json({error:'Invalid or expired session'},401)

    if(!env.GEMINI_KEY_ENCRYPTION_SECRET&&['/api/save-key','/api/get-key','/api/clear-key','/api/generate'].includes(url.pathname)){
      return json({error:'Gemini key encryption is not configured'},503)
    }

    const body=await request.json().catch(()=>({}))

    if(url.pathname==='/api/get-key'){
      const apiKey=await fetchStoredApiKey(env,auth,user.id)
      return json({ok:true,configured:Boolean(apiKey),model:'gemini-3.1-flash-lite'})
    }

    if(url.pathname==='/api/clear-key'){
      await clearStoredApiKey(env,auth,user.id)
      return json({ok:true})
    }

    if(url.pathname==='/api/validate-key'||url.pathname==='/api/save-key'){
      const apiKey=typeof body.apiKey==='string'?body.apiKey.trim():''
      if(!apiKey) return json({ok:false,error:'Gemini API key is required'},400)
      if(!(await validateGeminiKey(apiKey))) return json({ok:false,error:'Invalid Gemini API key'},400)
      if(url.pathname==='/api/save-key'){
        await saveEncryptedApiKey(env,auth,user.id,apiKey)
        return json({ok:true,model:'gemini-3.1-flash-lite'})
      }
      return json({ok:true,model:'gemini-3.1-flash-lite'})
    }

    const apiKey=await fetchStoredApiKey(env,auth,user.id)
    if(!apiKey) return json({error:'Please add your Gemini API key in API Keys before generating metadata.'},400)

    if(!body.imageBase64||!body.mimeType) return json({error:'imageBase64 and mimeType are required'},400)
    const allowedMimeTypes=['image/jpeg','image/png','image/webp','image/gif']
    if(!allowedMimeTypes.includes(body.mimeType)) return json({error:'Unsupported image type'},400)
    if(typeof body.imageBase64!=='string'||body.imageBase64.length>12_000_000) return json({error:'Image is too large'},400)

    const keywordCount=Math.min(Math.max(Number(body.keywordCount)||25,5),100)
    const titlePrefix=typeof body.prefix==='string'?body.prefix.trim().slice(0,40):''
    const titleSuffix=typeof body.suffix==='string'?body.suffix.trim().slice(0,40):''
    const quotaResponse=await supabaseFetch(env,'/rest/v1/rpc/consume_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})})
    const quotaText=await quotaResponse.text()
    if(!quotaResponse.ok) return json({error:'Quota check failed',detail:quotaText.slice(0,300)},503)
    const quota=JSON.parse(quotaText)
    if(!quota.allowed) return json({error:'Daily generation limit reached',used:quota.used,limit:quota.limit,remaining:quota.remaining},429)

    const prompt='Analyze this stock image and return JSON only. Generate a concise commercial stock-image title and exactly '+keywordCount+' relevant single-word or short-phrase keywords. Avoid brands, copyrighted characters, unsupported claims, duplicates, and keyword stuffing. Return: {\"title\":\"...\",\"keywords\":[\"...\"]}.'
    let response
    try{
      response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key='+encodeURIComponent(apiKey),{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:body.mimeType,data:body.imageBase64}}]}],generationConfig:{responseMimeType:'application/json',temperature:0.4}})
      })
    }catch(error){
      await supabaseFetch(env,'/rest/v1/rpc/refund_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})}).catch(()=>{})
      return json({error:'Generation failed',detail:'Upstream generation request failed'},502)
    }
    if(!response.ok){
      const detail=await response.text();
      await supabaseFetch(env,'/rest/v1/rpc/refund_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})}).catch(()=>{})
      return json({error:'Generation failed',detail:detail.slice(0,500)},502)
    }
    const result=await response.json()
    const text=result?.candidates?.[0]?.content?.parts?.find(p=>p.text)?.text
    if(!text){
      await supabaseFetch(env,'/rest/v1/rpc/refund_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})});
      return json({error:'Generation failed'},502)
    }
    try{
      const parsed=JSON.parse(text)
      if(!parsed.title||!Array.isArray(parsed.keywords)) throw new Error('Invalid metadata')
      const keywords=parsed.keywords.map(String).slice(0,keywordCount)
      if(!keywords.length) throw new Error('No keywords')
      let baseTitle=String(parsed.title).replace(/\s+/g,' ').trim()
      const prefixPart=titlePrefix?titlePrefix+' ':''
      const suffixPart=titleSuffix?' '+titleSuffix:''
      const available=Math.max(1,100-prefixPart.length-suffixPart.length)
      baseTitle=baseTitle.slice(0,available).trim()
      let title=(prefixPart+baseTitle+suffixPart).replace(/\s+/g,' ').trim().slice(0,100).trim()
      return json({title,keywords,remaining:quota.remaining,model:'gemini-3.1-flash-lite'})
    }catch{
      await supabaseFetch(env,'/rest/v1/rpc/refund_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})});
      return json({error:'Generation failed'},502)
    }
  }
}
