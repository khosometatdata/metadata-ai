import { storage, STORAGE_KEYS } from "./storage.js";
import { getActiveSession, logoutUser } from "./auth.js";
import { escapeHtml } from "./utils.js";

export function applyTheme(userId) {
  const settings = storage.read(STORAGE_KEYS.SETTINGS, {users:{}});
  const theme = userId && settings.users?.[userId]?.theme ? settings.users[userId].theme : (localStorage.getItem("mf_public_theme") || "light");
  document.documentElement.setAttribute("data-theme", theme);
}

export function toggleTheme(userId) {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  const next = current === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("mf_public_theme", next);
  if (userId) {
    const settings = storage.read(STORAGE_KEYS.SETTINGS, {users:{}});
    settings.users[userId] ||= {};
    settings.users[userId].theme = next;
    storage.write(STORAGE_KEYS.SETTINGS, settings);
  }
}

export function renderSecurityBanner() { return ""; }

export function renderPublicNavbar(activePage = "") {
  const brand = storage.getBrandName();
  const session = getActiveSession();
  return `
    <header class="navbar">
      <div class="container navbar-inner">
        <a href="index.html" class="brand-mark"><span class="brand-logo">M</span><span>${escapeHtml(brand)}</span></a>
        <nav class="nav-links" aria-label="Primary Navigation">
          <a href="index.html" class="${activePage === "index" ? "active" : ""}">Home</a>
          <a href="pricing.html" class="${activePage === "pricing" ? "active" : ""}">Pricing</a>
          <a href="index.html#how-it-works">How It Works</a>
          <a href="index.html#faq">FAQ</a>
        </nav>
        <div class="nav-actions">
          <button id="mf-theme-toggle" class="btn btn-ghost btn-sm" type="button">Theme</button>
          ${session ? '<a href="dashboard.html" class="btn btn-primary btn-sm">Dashboard</a>' : '<a href="login.html" class="btn btn-secondary btn-sm">Log In</a><a href="register.html" class="btn btn-primary btn-sm">Start Free</a>'}
        </div>
      </div>
    </header>`;
}

export function renderCustomerSidebar(activeKey = "overview", session = null) {
  const brand = storage.getBrandName();
  const navItems = [
    {key:"overview",label:"Overview",href:"dashboard.html"},
    {key:"generator",label:"Generate Metadata",href:"generator.html"},
    {key:"batch",label:"Batch Upload",href:"batch-upload.html"},
    {key:"history",label:"Generation History",href:"history.html"},
    {key:"api-keys",label:"API Keys",href:"api-keys.html"},
    {key:"subscription",label:"My Subscription",href:"subscription.html"},
    {key:"usage",label:"Usage Statistics",href:"usage.html"},
    {key:"settings",label:"Profile Settings",href:"settings.html"},
    {key:"support",label:"Help & Support",href:"index.html#faq"}
  ];
  return `
    <aside class="sidebar" id="mf-sidebar">
      <div>
        <a href="index.html" class="brand-mark" style="padding:4px 8px;"><span class="brand-logo">M</span><span>${escapeHtml(brand)}</span></a>
        ${session ? `<div style="padding:8px 10px;margin-top:8px;font-size:0.78rem;color:var(--text-muted);border-bottom:1px solid var(--border-color);">${escapeHtml(session.email)}</div>` : ""}
        <nav class="sidebar-nav" aria-label="Customer Workspace">
          ${navItems.map(item => `<a href="${item.href}" class="sidebar-link ${activeKey === item.key ? "active" : ""}">${item.label}</a>`).join("")}
        </nav>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--border-color);">
        <button id="mf-theme-toggle" class="btn btn-secondary btn-sm" type="button">Toggle Theme</button>
        <button id="mf-logout-btn" class="btn btn-ghost btn-sm" type="button" style="color:var(--danger);">Logout</button>
      </div>
    </aside>`;
}

export function renderAdminSidebar() {
  return `<aside class="sidebar admin-sidebar-accent" id="mf-sidebar"><div><a href="admin-dashboard.html" class="brand-mark" style="padding:4px 8px;"><span class="brand-logo">A</span><span>MetaForge AI Admin</span></a><nav class="sidebar-nav"><a href="admin-dashboard.html" class="sidebar-link">Admin Overview</a><a href="admin-users.html" class="sidebar-link">Customers</a><a href="admin-models.html" class="sidebar-link">Gemini Models</a><a href="admin-subscriptions.html" class="sidebar-link">Subscriptions</a><a href="admin-plans.html" class="sidebar-link">Plans & Limits</a><a href="admin-payments.html" class="sidebar-link">Payments</a><a href="admin-settings.html" class="sidebar-link">Admin Settings</a></nav></div><div><button id="mf-admin-logout" class="btn btn-ghost btn-sm" type="button" style="color:var(--danger);">Admin Logout</button></div></aside>`;
}

export function bindShellEvents(userId = null, isAdmin = false) {
  const themeBtn = document.getElementById("mf-theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", () => toggleTheme(userId));
  const mobileBtn = document.getElementById("mf-mobile-menu");
  const sidebar = document.getElementById("mf-sidebar");
  if (mobileBtn && sidebar) mobileBtn.addEventListener("click", () => sidebar.classList.toggle("open"));
  const logoutBtn = document.getElementById("mf-logout-btn");
  if (logoutBtn) logoutBtn.addEventListener("click", async () => { await logoutUser(); window.location.href = "login.html"; });
  const adminLogoutBtn = document.getElementById("mf-admin-logout");
  if (adminLogoutBtn) adminLogoutBtn.addEventListener("click", async () => { localStorage.removeItem("metaforge_admin_session"); window.location.href = "admin-login.html"; });
}
