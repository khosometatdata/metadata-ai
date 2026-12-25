import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://heerkmxmexmewvtscivp.supabase.co"
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_6QLCt4lzRmJygnitq8qz1Q_LSE8nbef"

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Configure them in Cloudflare Pages.')
}

export const supabase = createClient(supabaseUrl || 'https://placeholder.invalid', supabaseAnonKey || 'placeholder')

export const getSession = async () => {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

export const getUserProfile = async () => {
  const session = await getSession()
  if (!session) return null
  const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
  if (error) throw error
  return data
}

export const saveUserProfile = async (profileData) => {
  const session = await getSession()
  if (!session) throw new Error('You must be signed in.')
  const { data, error } = await supabase.from('profiles').upsert({
    id: session.user.id,
    email: session.user.email,
    ...profileData,
    updated_at: new Date().toISOString()
  }).select().single()
  if (error) throw error
  return data
}

export const getUserPreferences = async () => {
  const session = await getSession()
  if (!session) return null
  const { data, error } = await supabase.from('user_settings').select('*').eq('user_id', session.user.id).maybeSingle()
  if (error) throw error
  return data
}

export const saveUserPreferences = async (preferences) => {
  const session = await getSession()
  if (!session) throw new Error('You must be signed in.')
  const { data, error } = await supabase.from('user_settings').upsert({
    user_id: session.user.id,
    ...preferences,
    updated_at: new Date().toISOString()
  }).select().single()
  if (error) throw error
  return data
}

export const getAppData = async (key) => {
  const session = await getSession()
  if (!session) return null
  const { data, error } = await supabase.from('app_data').select('value').eq('id', session.user.id).eq('key', key).maybeSingle()
  if (error) throw error
  return data?.value ?? null
}

export const saveAppData = async (key, value) => {
  const session = await getSession()
  if (!session) throw new Error('You must be signed in.')
  const { error } = await supabase.from('app_data').upsert({
    id: session.user.id,
    key,
    value: typeof value === 'object' ? value : { value },
    updated_at: new Date().toISOString()
  })
  if (error) throw error
  return true
}

export const signUp = async ({ email, password, fullName }) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin }
  })
  if (error) throw error
  return data
}

export const signIn = async ({ email, password }) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export const resetPassword = async (email) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  })
  if (error) throw error
}

export const initializeSupabase = async () => {
  try {
    await getSession()
    return true
  } catch (error) {
    console.error('Supabase initialization error:', error)
    return false
  }
}

export const subscribeToUserData = async (callback) => {
  const session = await getSession()
  if (!session) return null
  const channel = supabase.channel('user-data-' + session.user.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: 'id=eq.' + session.user.id }, () => getUserProfile().then(callback))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_settings', filter: 'user_id=eq.' + session.user.id }, () => getUserPreferences().then(callback))
    .subscribe()
  return () => supabase.removeChannel(channel)
}

export default supabase
