import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Configure them in Cloudflare Pages.')
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '')

export const initializeSupabase = async () => {
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error) {
    console.error('Supabase session error:', error)
    return false
  }
  if (!session) return true

  const migrations = []
  const profile = localStorage.getItem('userProfile')
  if (profile) {
    try {
      migrations.push(supabase.from('profiles').upsert({
        id: session.user.id,
        ...JSON.parse(profile),
        updated_at: new Date().toISOString()
      }))
    } catch (e) {
      console.error('Profile migration error:', e)
    }
  }

  const appState = localStorage.getItem('appState')
  if (appState) {
    try {
      migrations.push(supabase.from('user_preferences').upsert({
        id: session.user.id,
        ...JSON.parse(appState),
        updated_at: new Date().toISOString()
      }))
    } catch (e) {
      console.error('App state migration error:', e)
    }
  }

  if (migrations.length) {
    const results = await Promise.all(migrations)
    results.forEach(result => {
      if (result.error) console.error('Supabase migration error:', result.error)
    })
  }
  return true
}

export const getUserProfile = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
  if (error) {
    console.error('Error fetching profile:', error)
    return null
  }
  return data
}

export const saveUserProfile = async (profileData) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  const { error } = await supabase.from('profiles').upsert({
    id: session.user.id,
    ...profileData,
    updated_at: new Date().toISOString()
  })
  if (error) {
    console.error('Error saving profile:', error)
    return false
  }
  return true
}

export const getUserPreferences = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const { data, error } = await supabase.from('user_preferences').select('*').eq('id', session.user.id).maybeSingle()
  if (error) {
    console.error('Error fetching preferences:', error)
    return null
  }
  return data
}

export const saveUserPreferences = async (preferences) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  const { error } = await supabase.from('user_preferences').upsert({
    id: session.user.id,
    ...preferences,
    updated_at: new Date().toISOString()
  })
  if (error) {
    console.error('Error saving preferences:', error)
    return false
  }
  return true
}

export const getAppData = async (key) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const { data, error } = await supabase.from('app_data').select('value').eq('id', session.user.id).eq('key', key).maybeSingle()
  if (error) {
    console.error('Error fetching app data:', error)
    return null
  }
  return data?.value ?? null
}

export const saveAppData = async (key, value) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  const { error } = await supabase.from('app_data').upsert({
    id: session.user.id,
    key,
    value: typeof value === 'object' ? value : { value },
    updated_at: new Date().toISOString()
  })
  if (error) {
    console.error('Error saving app data:', error)
    return false
  }
  return true
}

export const subscribeToUserData = async (callback) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null

  const channel = supabase
    .channel('user-data-' + session.user.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: 'id=eq.' + session.user.id }, () => getUserProfile().then(callback))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_preferences', filter: 'id=eq.' + session.user.id }, () => getUserPreferences().then(callback))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_data', filter: 'id=eq.' + session.user.id }, () => callback({ type: 'app_data_changed' }))
    .subscribe()

  return () => supabase.removeChannel(channel)
}

export default supabase
