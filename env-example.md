# Environment Variables for MetaForge AI

## Required Environment Variables

Create a `.env` file in the project root (gitignored) with the following variables:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key

# Optional: Cloudflare Configuration
# CLOUDFLARE_API_TOKEN=your-cloudflare-api-token
# CLOUDFLARE_ACCOUNT_ID=your-cloudflare-account-id

# Optional: Feature flags
VITE_FEATURE_X=enabled
```

## Where to Get These Values

### Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a free project
2. Navigate to **Project Settings** → **API**
3. Copy the **Project URL** → `VITE_SUPABASE_URL`
4. Click **'Copy anon public'** → `VITE_SUPABASE_ANON_KEY`

### Cloudflare (for deployment)
1. Go to [cloudflare.com](https://cloudflare.com) and log in
2. Go to **My Profile** → **API Tokens** → **Generate Token**
3. Give it permission: **Account > Workers > Edit**
4. Copy the token → `CLOUDFLARE_API_TOKEN`
5. Your Account ID is shown in the dashboard → `CLOUDFLARE_ACCOUNT_ID`

## Important Notes

### ⚠️ Never Commit `.env` to Git!
The `.env` file contains sensitive keys and must never be committed to version control.

Create a `.gitignore` entry:
```
.env
node_modules/
dist/
```

### Development vs Production
- **Development**: Use `npm run dev` or `vite` directly
- **Production**: Environment variables are set in the deployment platform:
  - Cloudflare Pages: Dashboard → Settings → Environment Variables
  - GitHub Actions: Repository → Settings → Secrets and variables → Actions

### Local Development
1. Copy `.env.example` to `.env`
2. Fill in your Supabase values
3. Run `npm run dev` (or `vite`)
4. The app will connect to your Supabase project

### Supabase Free Tier Limits to Be Aware Of
- **Database**: 500MB storage, ~10k rows for simple operations
- **File Storage**: 1GB bucket limit
- **Auth**: Email confirmations included, social auth may require upgrade
- **Realtime**: Included in free tier
- **Functions**: 2/functions, 125ms max runtime, 50MB memory

### Rotating Keys
If you suspect your Supabase keys have been compromised:
1. Go to Supabase Project Settings → API
2. Click **'Reset anon key'**
3. Update `VITE_SUPABASE_ANON_KEY` in all environments
4. Redeploy the application