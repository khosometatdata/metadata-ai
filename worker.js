const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}})

const supabaseFetch=async(env,path,auth,options={})=>{
  const headers={...(options.headers||{}),authorization:auth,apikey:env.SUPABASE_ANON_KEY,'content-type':'application/json'}
  return fetch(env.SUPABASE_URL+path,{...options,headers})
}

const verifySession=async(env,auth)=>{
  if(!auth.toLowerCase().startsWith('bearer ')) return false
  const response=await fetch(env.SUPABASE_URL+'/auth/v1/user',{headers:{authorization:auth,apikey:env.SUPABASE_ANON_KEY}})
  return response.ok
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return json({},204)
    const url=new URL(request.url)

    if (url.pathname === '/api/health') {
      return json({ok:true,geminiConfigured:Boolean(env.GEMINI_API_KEY),supabaseConfigured:Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY)})
    }

    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (!['/api/generate','/api/validate-key'].includes(url.pathname)) return json({error:'Not found'},404)
    if (request.method !== 'POST') return json({error:'Method not allowed'},405)
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({error:'Supabase service is not configured'},503)

    const auth=request.headers.get('authorization') || ''
    if (!(await verifySession(env,auth))) return json({error:'Invalid or expired session'},401)

    const body=await request.json().catch(()=>null)
    if (!body) return json({error:'Invalid request body'},400)

    const apiKey=typeof body.apiKey==='string' ? body.apiKey.trim() : ''
    if (!apiKey) return json({error:'Gemini API key is required'},400)

    if (url.pathname === '/api/validate-key') {
      const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models?key='+encodeURIComponent(apiKey))
      if (!response.ok) return json({ok:false,error:'Invalid Gemini API key'},400)
      return json({ok:true,model:'gemini-3.1-flash-lite'})
    }

    if (!body.imageBase64 || !body.mimeType) return json({error:'imageBase64 and mimeType are required'},400)
    const allowedMimeTypes=['image/jpeg','image/png','image/webp','image/gif']
    if (!allowedMimeTypes.includes(body.mimeType)) return json({error:'Unsupported image type'},400)
    if (typeof body.imageBase64 !== 'string' || body.imageBase64.length > 12_000_000) return json({error:'Image is too large'},400)

    const keywordCount=Math.min(Math.max(Number(body.keywordCount)||25,5),100)
    const quotaResponse=await supabaseFetch(env,'/rest/v1/rpc/consume_generation_quota',auth,{method:'POST',body:JSON.stringify({p_count:1})})
    const quotaText=await quotaResponse.text()
    if(!quotaResponse.ok) return json({error:'Quota check failed',detail:quotaText.slice(0,300)},503)
    const quota=JSON.parse(quotaText)
    if(!quota.allowed) return json({error:'Daily generation limit reached',used:quota.used,limit:quota.limit,remaining:quota.remaining},429)

    const prompt='Analyze this stock image and return JSON only. Generate a concise commercial stock-image title and exactly '+keywordCount+' relevant single-word or short-phrase keywords. Avoid brands, copyrighted characters, unsupported claims, duplicates, and keyword stuffing. Return: {"title":"...","keywords":["..."]}.'
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key='+encodeURIComponent(apiKey),{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:body.mimeType,data:body.imageBase64}}]}],generationConfig:{responseMimeType:'application/json',temperature:0.4}})
    })
    if(!response.ok){const detail=await response.text();return json({error:'Gemini request failed',detail:detail.slice(0,500)},502)}
    const result=await response.json()
    const text=result?.candidates?.[0]?.content?.parts?.find(p=>p.text)?.text
    if(!text)return json({error:'Gemini returned no metadata'},502)
    try{
      const parsed=JSON.parse(text)
      if(!parsed.title || !Array.isArray(parsed.keywords)) throw new Error('Invalid metadata')
      const keywords=parsed.keywords.map(String).slice(0,keywordCount)
      if(!keywords.length) throw new Error('No keywords')
      return json({title:String(parsed.title),keywords,remaining:quota.remaining,model:'gemini-3.1-flash-lite'})
    }catch{return json({error:'Gemini returned invalid metadata'},502)}
  }
}
