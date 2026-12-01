/**
 * @file Supabase client configuration for MetaForge AI
 *
 * This replaces localStorage with Supabase for backend persistence,
 * authentication, and database storage.
 *
 * Free tier limits (Supabase):
 * - 500MB database storage
 * - 1GB file storage
 * - 10k rows for some operations
 * - Email auth with confirmations
 */

import { createClient } from '@supabase/supabase-js'

// These should be set as environment variables, NOT committed to git
// VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY should be set in:
// - Cloudflare Pages dashboard -> Settings -> Environment Variables
// - GitHub repo secrets -> Settings -> Secrets and variables -> Actions

export const supabase = createClient(
  // @ts-ignore - injected by Vite env replacement
  import.meta.env.VITE_SUPABASE_URL,
  // @ts-ignore - injected by Vite env replacement
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

/**
 * Initialize Supabase and migrate any existing localStorage data
 * Call this on app startup, once per user
 */
export const initializeSupabase = async () => {
  // Get current session
  const { data: { session }, error: sessionError } = await supabase.auth.getSession()

  if (sessionError) {
    console.error('Supabase session error:', sessionError)
    return false
  }

  if (!session) {
    // No user signed in yet - nothing to migrate
    return true
  }

  // Migrate localStorage data to Supabase
  const migrationPromises = []

  // Migrate user profile if exists in localStorage
  const localUserProfile = localStorage.getItem('userProfile')
  if (localUserProfile) {
    migrationPromises.push(
      supabase
        .from('profiles')
        .upsert({
          id: session.user.id,
          ...JSON.parse(localUserProfile),
          updated_at: new Date().toISOString()
        })
        .then(() => {
          // Optionally remove localStorage after successful migration
          // localStorage.removeItem('userProfile')
        })
        .catch(err => console.error('Profile migration error:', err))
    )
  }

  // Migrate app state/preferences if exists
  const localAppState = localStorage.getItem('appState')
  if (localAppState) {
    migrationPromises.push(
      supabase
        .from('user_preferences')
        .upsert({
          id: session.user.id,
          ...JSON.parse(localAppState),
          updated_at: new Date().toISOString()
        })
        .then(() => {
          // localStorage.removeItem('appState')
        })
        .catch(err => console.error('App state migration error:', err))
    )
  }

  // Migrate any other localStorage data keys
  const localKeys = Object.keys(localStorage)
    .filter(key => !['userProfile', 'appState'].includes(key))

  for (const key of localKeys) {
    const value = localStorage.getItem(key)
    if (value) {
      migrationPromises.push(
        supabase
          .from('app_data')
          .upsert({
            id: session.user.id,
            key,
            value: JSON.parse(value),
            updated_at: new Date().toISOString()
          })
          .catch(err => console.error(`Migration error for key ${key}:`, err))
      )
    }
  }

  // Wait for all migrations to complete
  if (migrationPromises.length > 0) {
    await Promise.all(migrationPromises)
    console.log('Supabase initialization complete, migrated', migrationPromises.length, 'data sets')
  }

  return true
}

/**
 * Get user profile from Supabase
 */
export const getUserProfile = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .single()

  if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
    console.error('Error fetching profile:', error)
  }

  return data || null
}

/**
 * Save user profile to Supabase
 */
export const saveUserProfile = async (profileData) => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return false

  const { error } = await supabase
    .from('profiles')
    .upsert({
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

/**
 * Get user preferences from Supabase
 */
export const getUserPreferences = async () => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return null

  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('id', session.user.id)
    .single()

  if (error && error.code !== 'PGRST116') {
    console.error('Error fetching preferences:', error)
  }

  return data || null
}

/**
 * Save user preferences to Supabase
 */
export const saveUserPreferences = async (preferences) => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return false

  const { error } = await supabase
    .from('user_preferences')
    .upsert({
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

/**
 * Get app data by key for a specific user
 */
export const getAppData = async (key) => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return null

  const { data, error } = await supabase
    .from('app_data')
    .select('value')
    .eq('id', session.user.id)
    .eq('key', key)
    .single()

  if (error && error.code !== 'PGRST116') {
    console.error(`Error fetching app data key ${key}:`, error)
  }

  return data?.value || null
}

/**
 * Save app data for a specific user
 */
export const saveAppData = async (key, value) => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return false

  const { error } = await supabase
    .from('app_data')
    .upsert({
      id: session.user.id,
      key,
      value: typeof value === 'object' ? value : { value },
      updated_at: new Date().toISOString()
    })

  if (error) {
    console.error(`Error saving app data key ${key}:`, error)
    return false
  }

  return true
}

/**
 * Subscribe to realtime changes for user data
 * Call this to get live updates without polling
 */
export const subscribeToUserData = (callback) => {
  const { data: { session} } = await supabase.auth.getSession()
  if (!session) return null

  // Subscribe to profiles changes
  const profileSubscription = supabase
    .from('profiles')
    .on('*', { schema: 'public' }, () => {
      // Re-fetch profile data
      getUserProfile().then(callback)
    })
    .subscribe()

  // Subscribe to preferences changes
  const prefsSubscription = supabase
    .from('user_preferences')
    .on('*', { schema: 'public' }, () => {
      getUserPreferences().then(callback)
    })
    .subscribe()

  // Subscribe to app_data changes
  const appDataSubscription = supabase
    .from('app_data')
    .on('*', { schema: 'public' }, () => {
      // Could fetch specific keys or do a general refresh
      callback({ type: 'app_data_changed' })
    })
    .subscribe()

  return () => {
    profileSubscription.unsubscribe()
    prefsSubscription.unsubscribe()
    appDataSubscription.unsubscribe()
  }
}

export default supabase