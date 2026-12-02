# MetaForge AI: Production SaaS Roadmap

**Goal**: Convert the localStorage-based MVP into a fully working, production-ready SaaS deployed on Cloudflare Pages, GitHub, and Supabase (free tier). 

**Current State**: 
- Plain JavaScript frontend (no framework)
- Data stored in localStorage (client-side only)
- Offline-only, no user accounts, no persistence across devices

**Target Stack**:
- **Frontend**: Plain JS deployed to Cloudflare Pages
- **Backend/Auth/DB**: Supabase (free tier) - Authentication, PostgreSQL, Storage
- **Version Control**: GitHub
- **Edge Network**: Cloudflare Workers/D Pages for API routing

---

## Phase 1: Project Setup & Repository

### 1.1 GitHub Repository
- Initialize public repo: `metaforge-ai`
- Add `.gitignore` for `node_modules`, `.env`, `dist/`
- Set up branch protection (main)
- Enable GitHub Pages (optional, from Cloudflare deployment)

### 1.2 Supabase Project
- Create free Supabase project at [supabase.com](https://supabase.com)
- Note: Free tier includes:
  - 500MB database
  - 1GB file storage
  - Auth with email confirmations
  - 10k row limit for some features
- Get `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- Set up Tables: `profiles`, `user_preferences`, `app_data`
- Set up Auth settings (email sign-up, social auth if needed)

### 1.3 Cloudflare Configuration
- Cloudflare account (free tier)
- Set up Wrangler CLI for Workers
- Configure D1 database (SQLite on edge) OR use Supabase PostgreSQL exclusively
- Set up KV storage for caching if needed

---

## Phase 2: Supabase Backend Setup

### 2.1 Database Schema Migration from localStorage

**Current localStorage keys** (inferred from "Both" - user profiles + app data):
- `userProfile` - user onboarding/data
- `appState` - application state
- `metadata` - project metadata

**Supabase Tables**:

```sql
-- profiles table: user onboarding and preferences
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- user_preferences table: per-user settings  
CREATE TABLE user_preferences (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  theme TEXT DEFAULT 'light',
  language TEXT DEFAULT 'en',
  notifications BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- app_data table: application-specific content
CREATE TABLE app_data (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  key TEXT NOT NULL,
  value JSONB,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE(user_id_key, key)
);
```

### 2.2 Row Level Security (RLS) Policies
- Enable RLS on all tables
- Policies: users can only CRUD their own data (`auth.uid()` = user id)
- Public read for certain app data if needed

### 2.3 Supabase Storage (if needed for files/avatars)
- Create storage bucket `avatars`
- Set public read policy for avatar images
- Set upload policy for authenticated users

---

## Phase 3: Frontend Migration (Plain JS)

### 3.1 Environment Variables
Create `.env.example` (NOT `.env` committed to git):
```
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3.2 Database Service Layer (Plain JS)
Create `src/lib/supabase.js`:
```javascript
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
```

### 3.3 Auth Integration
- Replace localStorage `getItem`/`setItem` with Supabase Auth
- Sign up/sign in forms use `supabase.auth.signInWithPassword`
- Session management via `supabase.auth.getSession()`
- On auth state change, sync data to/from Supabase

### 3.4 Data Migration Functions
Create utility functions to migrate from localStorage to Supabase on first run:

```javascript
// migrate-localstorage.js
export const migrateData = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return
  
  const localUser = localStorage.getItem('userProfile')
  const localPrefs = localStorage.getItem('appState')
  
  if (localUser) {
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: session.user.id, ...JSON.parse(localUser) })
    if (error) console.error('Migration error:', error)
  }
  
  if (localPrefs) {
    const { error } = await supabase
      .from('user_preferences')
      .upsert({ id: session.user.id, ...JSON.parse(localPrefs) })
    if (error) console.error('Migration error:', error)
  }
}
```

### 3.5 Replace localStorage Calls
Search-and-replace all `localStorage.xxx` with Supabase calls:
- `localStorage.setItem('key', val)` → `supabase.from('table').upsert({key: val, userId: session.user.id})`
- `localStorage.getItem('key')` → `supabase.from('table').select('*').eq('userId', session.user.id).single()`
- `localStorage.removeItem('key')` → `supabase.from('table').delete().eq('userId', session.user.id)`

### 3.6 Offline-First Strategy
- Use Supabase realtime subscriptions for live updates
- Implement offline cache with IndexedDB fallback (via `idb` library or `localforage`)
- Queue changes when offline, sync when back online

---

## Phase 4: Cloudflare Deployment

### 4.1 Cloudflare Pages Setup
- Connect GitHub repo to Cloudflare Pages
- Framework: "Vite" (since plain JS)
- Build command: `vite build`
- Publish directory: `dist`
- Set environment variables in Cloudflare dashboard

### 4.2 Cloudflare Workers (Optional API Layer)
If need backend API beyond Supabase:
- Create `src/workers/api.js` 
- Or use Cloudflare D1 for local SQLite database
- Deploy with: `npx wrangler pages deploy`

### 4.3 Domain & HTTPS
- Configure custom domain in Cloudflare
- Enable HTTPS automatic certificate
- Set up DNS records

---

## Phase 5: GitHub Actions & CI/CD

### 5.1 GitHub Workflows
Create `.github/workflows/deploy.yml`:
```yaml
name: Deploy to Cloudflare Pages

on:
  push:
    branches: [main]
  pull_request:

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run build
      - uses: cloudflare/pages-action@v1
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          projectName: metaforge-ai
          directory: dist
```

### 5.2 Secrets Setup
- `CLOUDFLARE_API_TOKEN` - from Cloudflare profile
- `CLOUDFLARE_ACCOUNT_ID` - from Cloudflare dashboard
- `VITE_SUPABASE_URL` - GitHub repo secrets
- `VITE_SUPABASE_ANON_KEY` - GitHub repo secrets

---

## Phase 6: Data Migration & Testing

### 6.1 User Migration Script
One-time script to migrate existing localStorage users:
```javascript
// run-migration.js
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
)

// Read from localStorage (would need to be adapted for script)
// Then upsert into Supabase tables
```

### 6.2 Testing Checklist
- [ ] New user sign up works
- [ ] Profile data persists across devices
- [ ] Preferences (theme, etc.) persist
- [ ] App data saves and loads correctly
- [ ] Auth state persists on refresh
- [ ] Offline mode works (basic)
- [ ] Data doesn't leak between users
- [ ] Supabase RLS policies work correctly

### 6.3 Free Tier Limits Monitoring
- Track database storage usage
- Monitor auth monthly active users
- Watch file storage bucket size
- Set up Supabase alerts if available

---

## Phase 7: Launch Checklist

### 7.1 Pre-Launch
- [ ] All env vars configured in Cloudflare and GitHub
- [ ] RLS policies tested with multiple users
- [ ] Custom domain HTTPS verified
- [ ] Backup Supabase database exported
- [ ] Error monitoring (Sentry or Cloudflare Error Logging)
- [ ] Terms of Service and Privacy Policy pages

### 7.2 Launch
- [ ] Cloudflare Pages production URL verified
- [ ] Supabase project on paid plan if exceeding free tier (or optimize)
- [ ] GitHub repo archived or kept active
- [ ] User onboarding flow tested end-to-end

### 7.3 Post-Launch
- [ ] Monitor Supabase usage metrics weekly
- [ ] Collect user feedback on new persistence
- [ ] Plan scaling strategy if needed
- [ ] Consider features: email confirmations, password reset, etc.

---

## Quick Start Summary

1. **Fork/clone** the repo
2. `npm install @supabase/supabase-js` (or add to package.json)
3. Create `.env` with Supabase keys (gitignored)
4. Run `migrateData()` on first auth
5. `npm run build` then deploy to Cloudflare Pages
6. Set GitHub secrets for CI/CD

**Estimated timeline**: 1-2 weeks for MVP production version
**Free tier costs**: $0 (Supabase free, Cloudflare free, GitHub free)

---
*Roadmap created for MetaForge AI localStorage → Cloudflare+Supabase production migration.*
