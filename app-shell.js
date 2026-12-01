import { supabase, getUserProfile, getUserPreferences, saveUserProfile, saveUserPreferences, signOut } from './supabase-client.js'
import { getCurrentSubscription, getCurrentUsage, getGenerationHistory, deleteGenerationHistory, getPlans, getPaymentHistory, saveGeneration } from './app-data.js'

const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

const style=`
<style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;background:#f5f7f6;color:#17211b}
button,input,select{font:inherit}.app{min-height:100vh}.side{position:fixed;left:0;top:0;bottom:0;width:235px;background:#fff;border-right:1px solid #dfe6e1;padding:20px 14px}.logo{font-size:20px;font-weight:800;padding:8px 10px 22px}.logo b{color:#25834b}.nav{display:grid;gap:4px}.nav button{border:0;background:none;text-align:left;padding:10px 12px;border-radius:7px;color:#526158;cursor:pointer}.nav button:hover,.nav button.active{background:#edf5ef;color:#1f6d3d;font-weight:600}.sep{height:1px;background:#e6ebe7;margin:10px 4px}.body{margin-left:235px}.top{height:64px;background:#fff;border-bottom:1px solid #dfe6e1;display:flex;align-items:center;justify-content:flex-end;padding:0 26px}.top small{color:#68756d}.main{max-width:1180px;margin:auto;padding:28px 26px}.title{margin:0 0 6px;font-size:26px}.muted{color:#68756d}.grid{display:grid;gap:16px}.stats{grid-template-columns:repeat(4,1fr);margin:22px 0}.card{background:#fff;border:1px solid #dfe6e1;border-radius:10px;padding:18px}.card h3{font-size:14px;color:#68756d;margin:0 0 8px}.num{font-size:25px;font-weight:750}.panel{margin-top:18px}.btn{border:0;border-radius:8px;padding:10px 15px;font-weight:600;cursor:pointer}.primary{background:#25834b;color:#fff}.light{background:#edf3ef;color:#245b39}.danger{background:#fff0f0;color:#a12b2b}.actions{display:flex;gap:8px;flex-wrap:wrap}.tablewrap{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{text-align:left;padding:11px 10px;border-bottom:1px solid #e7ece8;font-size:13px;white-space:nowrap}.table th{color:#68756d}.badge{display:inline-block;padding:4px 8px;border-radius:999px;background:#edf3ef;font-size:12px}.empty{padding:25px;text-align:center;color:#68756d;border:1px dashed #ccd6cf;border-radius:8px}.plans{grid-template-columns:repeat(3,1fr)}.price{font-size:25px;font-weight:750;margin:12px 0}.field{margin:15px 0}.field label{display:block;font-size:14px;font-weight:600;margin-bottom:7px}.field input,.field select{width:100%;padding:11px;border:1px solid #ccd6cf;border-radius:8px;background:#fff}.mobile{display:none}@media(max-width:850px){.side{display:none}.body{margin:0}.mobile{display:block}.stats,.plans{grid-template-columns:1fr 1fr}}@media(max-width:560px){.stats,.plans{grid-template-columns:1fr}.main{padding:20px 15px}}
</style>`

let state={profile:null,subscription:null,usage:null}

export async function startApp(root){
  const {data:{session}}=await supabase.auth.getSession()
  if(!session)return false
  const [profile,subscription,usage]=await Promise.all([getUserProfile(),getCurrentSubscription(),getCurrentUsage()])
  state={profile,subscription,usage}
  root.innerHTML=style+`
  <div class="app"><aside class="side"><div class="logo">Meta<b>Forge</b> AI</div>
    <nav class="nav" id="nav">
      <button class="active" data-page="dashboard">Dashboard</button>
      <button data-page="generator">Generate Metadata</button>
      <button data-page="batch">Batch Upload</button>
      <button data-page="history">Generation History</button>
      <button data-page="usage">Usage</button>
      <button data-page="subscription">Subscription</button>
      <button data-page="payments">Payments</button><div class="sep"></div>
      <button data-page="settings">Settings</button><button id="logout">Log out</button>
    </nav></aside>
  <section class="body"><header class="top"><small>${esc(session.user.email)}</small></header><main class="main" id="page"></main></section></div>`
  document.getElementById('logout').onclick=async()=>{await signOut();location.reload()}
  document.getElementById('nav').onclick=e=>{const b=e.target.closest('[data-page]');if(b)page(b.dataset.page)}
  await page('dashboard')
  return true
}

async function page(name){
  document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===name))
  const el=document.getElementById('page');el.innerHTML='<div class="card">Loading...</div>'
  if(name==='dashboard')dashboard(el)
  else if(name==='generator')generator(el)
  else if(name==='batch')batch(el)
  else if(name==='history')await history(el)
  else if(name==='usage')usage(el)
  else if(name==='subscription')await subscription(el)
  else if(name==='payments')await payments(el)
  else if(name==='settings')await settings(el)
}

function dashboard(el){
 const p=state.subscription?.plans,u=state.usage||{},d=new Date().toISOString().slice(0,10),today=u.daily?.[d]||0
 el.innerHTML=`<h1 class="title">Dashboard</h1><p class="muted">Welcome back, ${esc(state.profile?.full_name||'Creator')}.</p>
 <div class="grid stats"><div class="card"><h3>Current Plan</h3><div class="num">${esc(p?.name||state.subscription?.plan_id||'Free')}</div></div>
 <div class="card"><h3>Today's Usage</h3><div class="num">${today}${p?.daily_limit?' / '+p.daily_limit:''}</div></div>
 <div class="card"><h3>Total Images</h3><div class="num">${u.total_images_processed||0}</div></div>
 <div class="card"><h3>Metadata Generated</h3><div class="num">${u.total_metadata_generated||0}</div></div></div>
 <div class="card panel"><h2>Quick Actions</h2><div class="actions"><button class="btn primary" data-go="generator">Generate Metadata</button><button class="btn light" data-go="batch">Batch Upload</button><button class="btn light" data-go="history">View History</button></div></div>`
 el.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>page(b.dataset.go))
}

function generator(el){el.innerHTML=`<h1 class="title">Generate Metadata</h1><p class="muted">Upload one image and generate stock-ready metadata with Gemini.</p><div class="card panel"><div class="field"><label>Image</label><input id="single-image" type="file" accept="image/*"></div><div class="field"><label>Keyword count</label><select id="keyword-count"><option>25</option><option>40</option><option>50</option><option>75</option><option>100</option></select></div><button class="btn primary" id="gen">Generate Metadata</button><p id="genmsg" class="muted"></p><div id="result" class="panel"></div></div>`;
const fileInput=document.getElementById('single-image'),button=document.getElementById('gen'),msg=document.getElementById('genmsg'),result=document.getElementById('result');
button.onclick=async()=>{const file=fileInput.files[0];if(!file){msg.textContent='Select an image first.';return}if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)){msg.textContent='Please select a JPG, PNG, WEBP, or GIF image.';return}
button.disabled=true;msg.textContent='Generating metadata…';result.innerHTML='';
try{const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Your session has expired. Please log in again.');
const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read the image.'));reader.readAsDataURL(file)});
const imageBase64=String(dataUrl).split(',')[1];const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${session.access_token}`},body:JSON.stringify({imageBase64,mimeType:file.type,keywordCount:Number(document.getElementById('keyword-count').value)})});
const payload=await response.json().catch(()=>({}));
if(!response.ok)throw new Error(payload.error||`Generation failed (HTTP ${response.status}).`);
await saveGeneration({filename:file.name,title:payload.title||'',keywords:Array.isArray(payload.keywords)?payload.keywords:[]});
state.usage=await getCurrentUsage();
msg.textContent=`Generated successfully. ${payload.remaining??'—'} generations remaining today.`;
result.innerHTML=`<div class="card"><h2>Title</h2><p>${esc(payload.title||'—')}</p><h2>Keywords</h2><p>${esc((payload.keywords||[]).join(', '))}</p></div>`;
}catch(error){console.error(error);msg.textContent=error.message||'Generation failed.'}finally{button.disabled=false}}}

function batch(el){el.innerHTML=`<h1 class="title">Batch Upload</h1><p class="muted">Process multiple stock images in one workflow.</p><div class="card panel"><div class="field"><label>Images</label><input id="batch" type="file" accept="image/*" multiple></div><p id="count" class="muted">No files selected.</p><button class="btn primary">Start Batch</button></div>`;document.getElementById('batch').onchange=e=>document.getElementById('count').textContent=e.target.files.length+' file(s) selected.'}

async function history(el){const rows=await getGenerationHistory();el.innerHTML=`<h1 class="title">Generation History</h1><p class="muted">Metadata generations saved to Supabase.</p><div class="card panel"><div class="tablewrap">${rows.length?`<table class="table"><thead><tr><th>File</th><th>Title</th><th>Keywords</th><th>Date</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.filename)}</td><td>${esc(r.title||'—')}</td><td>${Array.isArray(r.keywords)?r.keywords.length:0}</td><td>${new Date(r.created_at).toLocaleDateString()}</td><td><button class="btn danger" data-del="${esc(r.id)}">Delete</button></td></tr>`).join('')}</tbody></table>`:'<div class="empty">No generations yet.</div>'}</div></div>`;el.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await deleteGenerationHistory(b.dataset.del);history(el)})}

function usage(el){const u=state.usage||{},entries=Object.entries(u.daily||{}).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,14);el.innerHTML=`<h1 class="title">Usage</h1><p class="muted">Usage data from Supabase.</p><div class="grid stats"><div class="card"><h3>Total Images</h3><div class="num">${u.total_images_processed||0}</div></div><div class="card"><h3>Metadata</h3><div class="num">${u.total_metadata_generated||0}</div></div><div class="card"><h3>Batches</h3><div class="num">${u.batches_completed||0}</div></div><div class="card"><h3>Daily Limit</h3><div class="num">${state.subscription?.plans?.daily_limit??'—'}</div></div></div><div class="card panel"><h2>Recent Daily Usage</h2>${entries.length?`<table class="table"><tbody>${entries.map(([d,v])=>`<tr><td>${esc(d)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No usage recorded.</div>'}</div>`}

async function subscription(el){const plans=await getPlans(),current=state.subscription?.plan_id;el.innerHTML=`<h1 class="title">Subscription</h1><p class="muted">Available MetaForge AI plans.</p><div class="grid plans panel">${plans.map(p=>`<div class="card"><h2>${esc(p.name)}</h2><div class="price">PKR ${esc(p.price_monthly)}</div><p class="muted">Daily: ${p.daily_limit} · Batch: ${p.batch_limit}</p><span class="badge">${current===p.id?'Current plan':'Available'}</span></div>`).join('')}</div>`}

async function payments(el){const rows=await getPaymentHistory();el.innerHTML=`<h1 class="title">Payments</h1><p class="muted">Manual payment requests and review status.</p><div class="card panel">${rows.length?`<table class="table"><thead><tr><th>Plan</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.plan_id)}</td><td>${esc(r.currency)} ${esc(r.amount)}</td><td>${esc(r.method)}</td><td><span class="badge">${esc(r.status)}</span></td><td>${new Date(r.created_at).toLocaleDateString()}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No payment requests yet.</div>'}</div>`}

async function settings(el){const [p,s]=await Promise.all([getUserProfile(),getUserPreferences()]);el.innerHTML=`<h1 class="title">Settings</h1><p class="muted">Account and application preferences.</p><div class="card panel"><h2>Profile</h2><form id="pf"><div class="field"><label>Full name</label><input id="name" value="${esc(p?.full_name||'')}"></div><button class="btn primary">Save Profile</button></form></div><div class="card panel"><h2>Preferences</h2><form id="sf"><div class="field"><label>Theme</label><select id="theme"><option value="light" ${s?.theme==='light'?'selected':''}>Light</option><option value="dark" ${s?.theme==='dark'?'selected':''}>Dark</option></select></div><div class="field"><label>Default keyword count</label><input id="kw" type="number" min="1" max="100" value="${s?.default_keyword_count||25}"></div><button class="btn primary">Save Preferences</button></form></div>`;document.getElementById('pf').onsubmit=async e=>{e.preventDefault();await saveUserProfile({full_name:document.getElementById('name').value.trim()});alert('Profile saved.')};document.getElementById('sf').onsubmit=async e=>{e.preventDefault();await saveUserPreferences({theme:document.getElementById('theme').value,default_keyword_count:Number(document.getElementById('kw').value)});alert('Preferences saved.')}}
