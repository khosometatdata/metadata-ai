# MetaForge AI: Production Deployment Guide

## Overview
This document provides the complete roadmap and implementation details for migrating the MetaForge AI MVP from a localStorage-only prototype to aroduction-ready SaaS deployed on Cloudflare, GitHub, and Supabase (all free tier).

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    USER'S BROWSER                            │
│  ┌─────────────┐  HTTPS              ┌────────────────────┐ │
│  │  Vite/React │  ──────────────────▶│  Cloudflare Pages  │ │
│  │  Frontend   │                      │  (Static Hosting)  │ │
│  └─────────────┘                      └────────────────────┘ │
│          ▲                               │                    │
│          │                               │                    │
│  ┌─────────────────────┐              │                    │
│  │  Supabase JavaScript │              │                    │
│  │  Client Library     │              ▼                    │
│  │  (supabase-js)      │         ┌────────────────────┐ │
│  └─────────────────────┘         │   Supabase Cloud   │ │
│          ▲                      │   (PostgreSQL + Auth)│ │
│          │                      └────────────────────┘ │
│  ┌─────────────────────┐              │                    │
│  │  IndexedDB / idb     │              │                    │
│  │  (Offline Cache)     │              │                    │
│  └─────────────────────┘              │                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Prerequisites & Setup

### 1. Create Supabase Project
1. Go to [supabase.com](https://supabase.com) and sign up (free)
2. Click **"New Project"**
3. Choose a name (e.g., `metaforge-ai`)
4. Select a region closest to your users
5. Set a database password (save this!)
6. Wait for project provisioning (takes ~2 minutes)

### 2. Set Up GitHub Repository
```bash
# Or create via GitHub website
git init
git add .
git commit -m "Initial commit: MetaForge AI SaaS structure"
git branch -M main
git remote add origin git@github.com:your-username/metaforge-ai.git
git push -u origin main
```

### 3. Create Cloudflare Account
1. Go to [cloudflare.com](https://cloudflare.com) and sign up (free)
2. Verify your email
3. Add your domain (or use `*.pages.dev` subdomain)

---

## Step-by-Step Implementation

### Step 1: Install Dependencies
```bash
npm install @supabase/supabase-js idb
# Or add to existing package.json
```

### Step 2: Configure Environment Variables

Create `.env` file (gitignored):
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

**Never commit `.env` to git!** It's in `.gitignore`.

### Step 3: Initialize the Application

The `supabase-client.js` file handles:
- Creating the Supabase client
- Migrating existing localStorage data on first run
- Setting up auth state management
- Providing utility functions for CRUD operations

```javascript
// Import and initialize on app start
import { supabase, initializeSupabase } from './supabase-client.js'

// Call once on startup
await initializeSupabase()
```

### Step 4: Build and Deploy

```bash
npm run build
# This creates the dist/ directory
```

#### Deploy to Cloudflare Pages

**Option A: Using Wrangler CLI**
```bash
# Install wrangler
npm install -D wrangler

# Login to Cloudflare
npx wrangler login

# Deploy
npx wrangler pages deploy dist/
```

**Option B: Using Cloudflare Dashboard**
1. Go to [cloudflare.com/pages](https://cloudflare.com/pages)
2. Click "Create a project"
3. Connect your GitHub repository
4. Set build settings:
   - Framework: Vite
   - Build Command: `npm run build`
   - Publish Directory: `dist`
5. Click "Deploy"

**Option C: Using GitHub Actions** (already created)
- The `.github/workflows/deploy.yml` file is set up
- Add secrets in GitHub repo:
  - `CLOUDFLARE_API_TOKEN` 
  - `CLOUDFLARE_ACCOUNT_ID`
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
- Push to `main` branch to trigger auto-deploy

---

## Database Schema

Run these SQL commands in the Supabase SQL Editor:

```sql
-- 1. Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Create profiles table (user onboarding data)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- 3. Create user_preferences table (settings/preferences)
CREATE TABLE IF NOT EXISTS user_preferences (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  theme TEXT DEFAULT 'light',
  language TEXT DEFAULT 'en',
  notifications BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- 4. Create app_data table (application-specific key-value data)
CREATE TABLE IF NOT EXISTS app_data (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  key TEXT NOT NULL,
  value JSONB,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE (id, key)
);

-- 5. Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_data ENABLE ROW LEVEL SECURITY;

-- 6. Create RLS policies (users can only access their own data)
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view own preferences" ON user_preferences
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own preferences" ON user_preferences
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own app_data" ON app_data
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can view own app_data" ON app_data
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own app_data" ON app_data
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can delete own app_data" ON app_data
  FOR DELETE USING (auth.uid() = id);
```

---

## Free Tier Limits & Monitoring

### Supabase Free Tier
| Resource | Limit | Monitoring |
|----------|-------|------------|
| Database Storage | 500MB | Supabase Dashboard → Storage |
| File Storage | 1GB | Supabase Dashboard → Storage |
| Auth Monthly Actives | ~10k/month | Supabase Dashboard → Auth |
| Realtime Connections | Included | Supabase Dashboard → Realtime |
| Database Rows | No hard limit | Monitor performance |

### Cloudflare Free Tier
| Resource | Limit |
|----------|-------|
| Pages Sites | Unlimited |
| Bandwidth | 100GB/month |
| Functions | 100,000/month |

### GitHub Free Tier
| Resource | Limit |
|----------|-------|
| Private Repos | Unlimited (with limitations) |
| CI/CD Minutes | 2,000/minute |
| Packages | Unlimited |

### When to Consider Paid Upgrades
- Exceeding 500MB database storage
- More than 10k monthly active auth users
- Need for always-warm functions (>125ms runtime)
- Advanced features: edge caching, row-level security at scale

---

## Migration from localStorage

### One-Time Migration Script

If you have existing users with localStorage data, run this script once:

```javascript
// migration.js - Run this script (not in production)
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
)

async function migrate() {
  // Get all sessions/users (this is a simplified example)
  const { data: sessions } = await supabase.auth.admin.listUsers()
  
  for (const user of sessions.users) {
    // Check if they have localStorage data (would need server-side access)
    // For demo purposes, we'll just set up new users with empty profiles
    
    const { error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        full_name: user.user_metadata?.full_name || '',
        avatar_url: user.user_metadata?.avatar_url || '',
        updated_at: new Date().toISOString()
      })
    
    if (error) console.error(`Migration error for ${user.id}:`, error)
  }
  
  console.log('Migration complete')
}

migrate()
```

### Ongoing Sync Strategy
1. **On app start**: `initializeSupabase()` migrates any localStorage data
2. **Real-time updates**: Use Supabase subscriptions for live data
3. **Offline support**: IndexedDB via `idb` library caches changes locally
4. **Queue system**: Queue offline changes, sync when back online

---

## User Flow

### 1. First-Time User
1. User visits the Cloudflare Pages URL
2. App loads and calls `initializeSupabase()`
3. User sees authentication screen (Sign Up / Sign In)
4. User signs up with email/password
5. `initializeSupabase()` migrates any localStorage preferences if present
6. User is redirected to the main app dashboard
7. All data is now persisted in Supabase

### 2. Returning User
1. User visits the URL
2. App checks Supabase auth state
3. If session exists, user is automatically logged in
4. Profile and preferences are loaded from Supabase
5. App resumes exactly where user left off (on any device)

### 3. Data Persistence
- **Profile data** (name, avatar) → `profiles` table
- **Preferences** (theme, language) → `user_preferences` table  
- **App state/data** → `app_data` table (key-value JSON)
- **All data** is user-specific (RLS ensures data isolation)

---

## Customization & Features

### Adding New Features

#### Adding a New Setting
1. Add column to `user_preferences` table in Supabase
2. Update `supabase-client.js` with get/save functions
3. Add UI in the main app component

#### Storing App Data
```javascript
// Save
await saveAppData('lastOpenedPage', 'dashboard')

// Get
const lastPage = await getAppData('lastOpenedPage') // Returns 'dashboard'
```

#### Using Realtime Features
```javascript
// Subscribe to changes across all users (or specific channel)
const channel = supabase.channel('metaforge-updates')

channel.on('postgres', { table: 'profiles' }, (payload) => {
  console.log('Profile changed:', payload)
})

channel.subscribe()
```

### Theme Example
```javascript
// In preferences table: theme = 'light' | 'dark'

// CSS uses preference
document.documentElement.classList.toggle('dark', 
  prefs.theme === 'dark')
```

---

## Troubleshooting

### Common Issues

#### 1. "Supabase: Could not find module"
- **Fix**: Run `npm install @supabase/supabase-js`
- Ensure `supabase-client.js` is imported before use

#### 2. "auth.signInWithPassword is not a function"
- **Fix**: Check that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set correctly
- Ensure you're using the latest supabase-js v2 syntax

#### 3. "RLS policy restricts access"
- **Fix**: Go to Supabase Dashboard → SQL Editor and run the schema commands
- Ensure RLS is ENABLED on all tables

#### 4. Deployment fails on Cloudflare
- **Fix**: Check that `dist/` directory exists from `npm run build`
- Verify Cloudflare Pages build settings match your framework
- Check environment variables are set in Cloudflare dashboard

#### 5. Data not persisting across devices
- **Fix**: Ensure user is signed in on each device
- Check that `initializeSupabase()` is called on app start
- Verify RLS policies are correctly set up

#### 5. Exceeding free tier limits
- **Fix**: Supabase offers paid plans starting at $25/month
- Cloudflare offers paid plans for higher bandwidth
- Optimize queries and reduce stored data

---

## Security Best Practices

### 1. NeverExpose Secret Keys
- `VITE_SUPABASE_ANON_KEY` is safe to embed in frontend (it's read-only)
- Never use `SERVICE_ROLE_KEY` in frontend code
- Keep secret keys in environment variables only

### 2. RLS Policies Are Critical
- Always test with multiple user accounts
- Verify users can't access other users' data
- Use `auth.uid()` in all policies

### 3. HTTPS Everywhere
- Cloudflare Pages provides automatic HTTPS
- Ensure all API calls use `https://`
- Redirect HTTP to HTTPS

### 4. Input Validation
- Validate all user inputs on the frontend
- Don't trust data from Supabase without validation
- Sanitize any data displayed in the UI

### 5. Rate Limiting
- Supabase has built-in rate limiting
- Don't make excessive API calls in loops
- Use caching where appropriate

---

## Checklist Before Launch

### ✅ Pre-Launch Checklist
- [ ] Supabase project created and configured
- [ ] Database schema SQL run successfully
- [ ] RLS policies enabled and tested
- [ ] Environment variables set in Cloudflare/GitHub
- [ ] GitHub repo initialized with code
- [ ] Cloudflare Pages deployment tested
- [ ] Custom domain configured (if using own domain)
- [ ] HTTPS verified and working
- [ ] Error handling tested
- [ ] Browser compatibility tested (Chrome, Firefox, Safari)
- [ ] Mobile responsiveness verified
- [ ] Terms of Service and Privacy Policy pages created
- [ ] Backup Supabase database exported
- [ ] Sentry or error monitoring configured
- [ ] Free tier limits understood and monitored

### ✅ Launch Checklist
- [ ] Production URL verified
- [ ] First user sign-up flow tested
- [ ] Data persistence verified across devices
- [ ] Profile editing works
- [ ] Preferences persist (theme, etc.)
- [ ] Sign out / sign in flow works
- [ ] Offline mode basic functionality tested
- [ ] Mobile menu/navigation works
- [ ] Accessibility basics checked (contrast, alt text, etc.)

### ✅ Post-Launch Checklist
- [ ] Monitor Supabase usage metrics (first week)
- [ ] Collect user feedback on new persistence
- [ ] Check for any RLS policy vulnerabilities
- [ ] Plan scaling strategy if needed
- [ ] Set up regular database backups
- [ ] Schedule feature updates based on feedback

---

## Cost Summary (Free Tier)

| Service | Monthly Cost | Key Limits |
|---------|-------------|------------|
| Supabase | $0 | 500MB DB, 1GB Files, ~10k auth users |
| Cloudflare Pages | $0 | 100GB bandwidth, unlimited sites |
| GitHub | $0 | 2,000 CI/min, unlimited repos |
| **Total** | **$0** | **Production-ready SaaS** |

**If you exceed free tier limits**, expect:
- Supabase: ~$25/month for Pro plan
- Cloudflare: ~$20/month for Pro plan
- Still very affordable for a side project or startup!

---

## Getting Help

### Resources
- **Supabase Docs**: [supabase.com/docs](https://supabase.com/docs)
- **Supabase Discord**: [discord.gg/supabase](https://discord.gg/supabase)
- **Cloudflare Docs**: [developers.cloudflare.com](https://developers.cloudflare.com)
- **Vite Docs**: [vitejs.dev](https://vitejs.dev)
- **This Project**: See `PRODUCTION-DEPLOYMENT-GUIDE.md` for details

### When to Upgrade
Consider upgrading when:
- You exceed 500MB database storage
- You need more than 10k monthly active auth users
- You need always-warm Cloudflare Functions
- You need advanced features (row-level security at scale, edge caching)

For a solo project or small team, the free tier is usually sufficient for months or even years of development.

---
*Generated: 2026-12-01*
*MetaForge AI SaaS Production Deployment Guide*

<!-- Cloudflare deployment trigger: 2026-12-26 -->
