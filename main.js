import { supabase, signUp, signIn, signOut, resetPassword, getUserProfile, getUserPreferences } from './supabase-client.js'

const root = document.getElementById('root')

const esc = (value = '') => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const message = (text, type = 'info') => {
  const el = document.getElementById('auth-message')
  if (!el) return
  el.textContent = text
  el.className = `auth-message ${type}`
}

const styles = `
<style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f6f8f7;color:#17211b}
.auth-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
.auth-card{width:100%;max-width:440px;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:32px;box-shadow:0 8px 30px rgba(20,40,28,.08)}
.brand{text-align:center;margin-bottom:28px}.brand h1{margin:0;font-size:28px}.brand p{margin:8px 0 0;color:#68756d;font-size:14px}
.form-group{margin:16px 0}.form-group label{display:block;font-size:14px;font-weight:600;margin-bottom:7px}.form-group input{width:100%;padding:12px;border:1px solid #ccd6cf;border-radius:8px;font-size:15px;outline:none}.form-group input:focus{border-color:#25834b;box-shadow:0 0 0 3px rgba(37,131,75,.1)}
.btn{width:100%;border:0;border-radius:8px;padding:12px 16px;font-size:15px;font-weight:600;cursor:pointer}.btn-primary{background:#25834b;color:#fff}.btn-primary:hover{background:#1d6d3e}.btn-secondary{background:#eef3ef;color:#245b39;margin-top:10px}
.auth-links{display:flex;justify-content:space-between;margin-top:18px;font-size:14px}.auth-links a{color:#25834b;text-decoration:none}
.auth-message{display:none;padding:10px 12px;border-radius:8px;margin-bottom:16px;font-size:14px}.auth-message.info,.auth-message.success{display:block;background:#edf8f0;color:#23633a}.auth-message.error{display:block;background:#fff0f0;color:#a12b2b}
.dashboard{min-height:100vh;background:#f6f8f7}.topbar{background:#fff;border-bottom:1px solid #e2e8e4;padding:16px 24px;display:flex;justify-content:space-between;align-items:center}.topbar strong{font-size:20px}.dashboard-main{max-width:1100px;margin:0 auto;padding:32px 24px}.welcome{background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:28px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:18px}.card{background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:20px}.card small{color:#68756d}.logout{width:auto;padding:9px 14px}
@media(max-width:700px){.cards{grid-template-columns:1fr}.auth-card{padding:24px}}
</style>`

const authScreen = (mode = 'login') => {
  const login = mode === 'login'
  const register = mode === 'register'
  const forgot = mode === 'forgot'
  root.innerHTML = styles + `
  <div class="auth-wrap"><div class="auth-card">
    <div class="brand"><h1>MetaForge AI</h1><p>AI-powered metadata for your stock images</p></div>
    <div id="auth-message" class="auth-message"></div>
    ${forgot ? `
      <form id="forgot-form">
        <div class="form-group"><label>Email address</label><input id="email" type="email" required placeholder="you@example.com"></div>
        <button class="btn btn-primary" type="submit">Send Reset Email</button>
      </form>
      <div class="auth-links"><a href="#" id="back-login">Back to login</a></div>
    ` : `
      <form id="auth-form">
        ${register ? '<div class="form-group"><label>Full name</label><input id="name" required minlength="2" placeholder="Your name"></div>' : ''}
        <div class="form-group"><label>Email address</label><input id="email" type="email" required placeholder="you@example.com"></div>
        <div class="form-group"><label>Password</label><input id="password" type="password" required minlength="8" placeholder="At least 8 characters"></div>
        <button class="btn btn-primary" type="submit">${login ? 'Log In' : 'Create Account'}</button>
      </form>
      <div class="auth-links">
        <a href="#" id="forgot-link">Forgot password?</a>
        <a href="#" id="mode-link">${login ? 'Create account' : 'Already have an account?'}</a>
      </div>
    `}
  </div></div>`

  if (forgot) {
    document.getElementById('forgot-form').addEventListener('submit', async e => {
      e.preventDefault()
      try { await resetPassword(document.getElementById('email').value); message('Password reset email sent. Check your inbox.', 'success') }
      catch (err) { message(err.message || 'Unable to send reset email.', 'error') }
    })
    document.getElementById('back-login').onclick = e => { e.preventDefault(); authScreen('login') }
    return
  }

  document.getElementById('forgot-link').onclick = e => { e.preventDefault(); authScreen('forgot') }
  document.getElementById('mode-link').onclick = e => { e.preventDefault(); authScreen(login ? 'register' : 'login') }

  document.getElementById('auth-form').addEventListener('submit', async e => {
    e.preventDefault()
    const email = document.getElementById('email').value.trim().toLowerCase()
    const password = document.getElementById('password').value
    try {
      if (register) {
        const name = document.getElementById('name').value.trim()
        if (name.length < 2) throw new Error('Please enter your full name.')
        const result = await signUp({ email, password, fullName: name })
        if (result.session) {
          window.location.reload()
        } else {
          message('Account created. Please check your email to verify your account, then log in.', 'success')
        }
      } else {
        await signIn({ email, password })
        window.location.reload()
      }
    } catch (err) {
      message(err.message || 'Authentication failed.', 'error')
    }
  })
}

const dashboard = async session => {
  const [profile, preferences] = await Promise.all([getUserProfile(), getUserPreferences()])
  root.innerHTML = styles + `
  <div class="dashboard">
    <header class="topbar"><strong>MetaForge AI</strong><button id="logout" class="btn btn-secondary logout">Log out</button></header>
    <main class="dashboard-main">
      <section class="welcome"><h1>Welcome, ${esc(profile?.full_name || session.user.email)}</h1><p>Your Supabase account is connected successfully.</p></section>
      <div class="cards">
        <div class="card"><strong>Account</strong><p><small>${esc(session.user.email)}</small></p></div>
        <div class="card"><strong>Plan</strong><p><small>Free</small></p></div>
        <div class="card"><strong>Theme</strong><p><small>${esc(preferences?.theme || 'light')}</small></p></div>
      </div>
    </main>
  </div>`
  document.getElementById('logout').onclick = async () => { await signOut(); window.location.reload() }
}

async function bootstrap() {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) await dashboard(session)
    else authScreen('login')
  } catch (error) {
    root.innerHTML = styles + `<div class="auth-wrap"><div class="auth-card"><h2>Configuration error</h2><p>${esc(error.message)}</p></div></div>`
  }
}

bootstrap()
