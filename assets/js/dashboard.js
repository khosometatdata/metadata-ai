import { getUserPreferences, saveUserPreferences } from "../../supabase-client.js";
import { getActiveSession, logoutUser } from "./auth.js";
import { logoutAdmin } from "./admin-auth.js";
import { escapeHtml } from "./utils.js";

let cachedPreferences = null;

function getCachedTheme(userId) {
  try { return localStorage.getItem(`mf_theme_${userId}`) || "light"; } catch { return "light"; }
}

export async function applyTheme(userId) {
  let theme = userId ? getCachedTheme(userId) : (localStorage.getItem("mf_public_theme") || "light");
  document.documentElement.setAttribute("data-theme", theme);
  if (userId) {
    cachedPreferences = await getUserPreferences().catch(()=>null);
    theme = cachedPreferences?.theme || theme;
    try { localStorage.setItem(`mf_theme_${userId}`, theme); } catch {}
    document.documentElement.setAttribute("data-theme", theme);
  }
  return theme;
}

export async function toggleTheme(userId) {
  const current=document.documentElement.getAttribute("data-theme")||"light";
  const next=current==="light"?"dark":"light";
  document.documentElement.setAttribute("data-theme",next);
  if(userId) {
    cachedPreferences={...(cachedPreferences||{}),theme:next};
    try { localStorage.setItem(`mf_theme_${userId}`, next); } catch {}
    await saveUserPreferences(cachedPreferences).catch(()=>{});
  } else localStorage.setItem("mf_public_theme",next);
}

export function renderSecurityBanner(){return ""}

export function renderPublicNavbar(activePage=""){
  const session=getActiveSession();
  return `<header class="navbar"><div class="container navbar-inner"><a href="index.html" class="brand-mark"><span class="brand-logo">M</span><span>MetaForge AI</span></a><nav class="nav-links"><a href="index.html" class="${activePage==="index"?"active":""}">Home</a><a href="pricing.html" class="${activePage==="pricing"?"active":""}">Pricing</a><a href="index.html#how-it-works">How It Works</a><a href="index.html#faq">FAQ</a></nav><div class="nav-actions"><button id="mf-theme-toggle" class="btn btn-ghost btn-sm" type="button">Theme</button>${session?'<a href="dashboard.html" class="btn btn-primary btn-sm">Dashboard</a>':'<a href="login.html" class="btn btn-secondary btn-sm">Log In</a><a href="register.html" class="btn btn-primary btn-sm">Start Free</a>'}</div></div></header>`;
}

export function renderCustomerSidebar(activeKey="overview",session=null){
  const items=[["overview","Overview","dashboard.html"],["generator","Generate Metadata","generator.html"],["batch","Batch Upload","batch-upload.html"],["history","Generation History","history.html"],["api-keys","API Keys","api-keys.html"],["subscription","My Subscription","subscription.html"],["usage","Usage Statistics","usage.html"],["settings","Profile Settings","settings.html"],["support","Help & Support","index.html#faq"]];
  return `<aside class="sidebar" id="mf-sidebar"><div><a href="index.html" class="brand-mark" style="padding:4px 8px;"><span class="brand-logo">M</span><span>MetaForge AI</span></a>${session?`<div style="padding:8px 10px;margin-top:8px;font-size:.78rem;color:var(--text-muted);border-bottom:1px solid var(--border-color);">${escapeHtml(session.email)}</div>`:""}<nav class="sidebar-nav">${items.map(([key,label,href])=>`<a href="${href}" class="sidebar-link ${activeKey===key?"active":""}">${label}</a>`).join("")}</nav></div><div style="display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--border-color);"><button id="mf-theme-toggle" class="btn btn-secondary btn-sm">Toggle Theme</button><button id="mf-logout-btn" class="btn btn-ghost btn-sm" style="color:var(--danger);">Logout</button></div></aside>`;
}

export function renderAdminSidebar(activeKey="admin"){
  const items=[["admin","Admin Overview","admin-dashboard.html"],["users","Customers","admin-users.html"],["models","AI Models","admin-models.html"],["subscriptions","Subscriptions","admin-subscriptions.html"],["plans","Plans & Limits","admin-plans.html"],["payments","Payments","admin-payments.html"],["settings","Admin Settings","admin-settings.html"]];
  return `<aside class="sidebar admin-sidebar-accent" id="mf-sidebar"><div><a href="admin-dashboard.html" class="brand-mark" style="padding:4px 8px;"><span class="brand-logo">A</span><span>MetaForge AI Admin</span></a><nav class="sidebar-nav">${items.map(([key,label,href])=>`<a href="${href}" class="sidebar-link ${activeKey===key?"active":""}">${label}</a>`).join("")}</nav></div><div><button id="mf-admin-logout" class="btn btn-ghost btn-sm" style="color:var(--danger);">Admin Logout</button></div></aside>`;
}

export function bindShellEvents(userId=null,isAdmin=false){
  const themeBtn=document.getElementById("mf-theme-toggle");
  if(themeBtn)themeBtn.addEventListener("click",()=>toggleTheme(userId));

  document.querySelectorAll("#mf-sidebar a.sidebar-link").forEach(link=>{
    link.addEventListener("pointerenter",()=>{
      const href=link.getAttribute("href");
      if(href&&!document.querySelector(`link[rel="prefetch"][href="${href}"]`)){
        const prefetch=document.createElement("link");
        prefetch.rel="prefetch";
        prefetch.href=href;
        document.head.appendChild(prefetch);
      }
    },{passive:true});
  });

  const mobile=document.getElementById("mf-mobile-menu"),sidebar=document.getElementById("mf-sidebar");
  if(mobile&&sidebar)mobile.addEventListener("click",()=>sidebar.classList.toggle("open"));
  const logout=document.getElementById("mf-logout-btn");
  if(logout)logout.addEventListener("click",async()=>{await logoutUser();location.href="login.html"});
  const adminLogout=document.getElementById("mf-admin-logout");
  if(adminLogout)adminLogout.addEventListener("click",async()=>{await logoutAdmin();location.href="admin-login.html"});
}
