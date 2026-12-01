/**
 * @file Main entry point for MetaForge AI
 *
 * Initializes the application, sets up Supabase authentication,
 * and starts the app after data synchronization.
 */

import { supabase } from './supabase-client.js'
import { initializeSupabase } from './supabase-client.js'
import { getUserProfile, getUserPreferences } from './supabase-client.js'

// Global app state
let appState = {
  user: null,
  profile: null,
  preferences: null,
  initialized: false
}

/**
 * Check if user is authenticated and set up the app
 */
const bootstrap = async () => {
  try {
    // Initialize Supabase and migrate any localStorage data
    const migrated = await initializeSupabase()
    if (!migrated) {
      console.error('Failed to initialize Supabase')
      showAuthScreen()
      return
    }

    // Get current session
    const { data: { session} } = await supabase.auth.getSession()

    if (session) {
      // User is already signed in - fetch their data
      appState.user = session.user

      // Fetch profile and preferences in parallel
      const [profile, preferences] = await Promise.all([
        getUserProfile(),
        getUserPreferences()
      ])

      appState.profile = profile
      appState.preferences = preferences

      // Set up realtime subscriptions for live updates
      setupRealtimeSubscriptions()

      // Start the main application
      startApp()
    } else {
      // No signed-in user - show authentication screen
      showAuthScreen()
    }
  } catch (error) {
    console.error('Error during bootstrap:', error)
    showErrorScreen(error)
  }
}

/**
 * Set up Supabase Realtime subscriptions
 */
const setupRealtimeSubscriptions = () => {
  // Listen for auth state changes
  supabase.auth.onAuthStateChange((event, session) => {
    console.log('Auth state changed:', event, session?.user?.id || null)

    if (event === 'SIGNED_OUT') {
      appState.user = null
      appState.profile = null
      appState.preferences = null
      // Could redirect to login page
    } else if (event === 'SIGNED_IN') {
      // Re-bootstrap after re-auth
      bootstrap()
    }
  })

  // Subscribe to data changes (optional - for collaborative features)
  const unsubscribe = supabase
    .from('profiles')
    .on('*', { schema: 'public' }, (payload) => {
      console.log('Profile changed:', payload)
      // Re-fetch and update UI
      getUserProfile().then(profile => {
        appState.profile = profile
        // Update UI here
      })
    })
    .subscribe()

  // Return unsubscribe function for cleanup
  return unsubscribe
}

/**
 * Show authentication screen (sign up / sign in)
 */
const showAuthScreen = () => {
  const root = document.getElementById('root')
  if (!root) return

  root.innerHTML = `
    <div class="auth-screen min-vh-100 bg-gradient-to-b from-blue-50 via-indigo-100 to-purple-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-xl shadow-lg p-8 max-w-md w-full box-border">
        <h1 class="text-2xl font-bold text-gray-900 mb-6 text-center">MetaForge AI</h1>

        <p class="text-gray-600 text-sm mb-8 text-center">A smart metadata management platform</p>

        <div class="space-y-4">
          <button
            id="signInBtn"
            class="w-full bg-indigo-600 text-white py-3 rounded-xl font-medium hover:bg-indigo-700 transition-colors">
            Sign In with Email
          </button>
          <button
            id="signUpBtn"
            class="w-full bg-gray-200 text-gray-700 py-3 rounded-xl font-medium hover:bg-gray-300 transition-colors">
            Sign Up with Email
          </button>
        </div>

        <p class="text-center text-sm text-gray-500 mt-6">
          By continuing, you agree to our <a href="#" class="underline text-indigo-600">Terms of Service</a> and <a href="#" class="underline text-indigo-600">Privacy Policy</a>
        </p>
      </div>
    </div>
  `

  // Set up event listeners
  document.getElementById('signInBtn').addEventListener('click', async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'email',
      options: {
        email: { domain: 'example.com' }  // Configure as needed
      }
    })
    if (error) console.error('Sign in error:', error)
  })

  document.getElementById('signUpBtn').addEventListener('click', async () => {
    const { data, error } = await supabase.auth.signUp({
      email: 'user@example.com',  // Should come from form input
      password: 'password123',      // Should come from form input
      email: 'true'                 // Send email confirmation
    })
    if (error) console.error('Sign up error:', error)
  })
}

/**
 * Show error screen
 */
const showErrorScreen = (error) => {
  const root = document.getElementById('root')
  if (!root) return

  root.innerHTML = `
    <div class="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 m-4 rounded">
      <p>Error: ${error.message || 'Unknown error'}</p>
      <p class="small">Please refresh the page and try again.</p>
    </div>
  `
}

/**
 * Start the main application after authentication
 */
const startApp = () => {
  console.log('Starting MetaForge AI app...')
  console.log('User:', appState.user?.email)
  console.log('Profile:', appState.profile)
  console.log('Preferences:', appState.preferences)

  // Here you would render the main app UI
  // For now, just show a basic dashboard
  const root = document.getElementById('root')
  if (!root) return

  root.innerHTML = `
    <div class="app-container">
      <header class="app-header">
        <h2 class="text-xl font-medium">Welcome, ${appState.profile?.full_name || appState.user?.email?.split('@')[0] || 'User'}</h2>
      </header>
      <main class="app-main p-6">
        <p class="text-gray-700">MetaForge AI is running with Supabase persistence.</p>
        <p>Theme: ${appState.preferences?.theme || 'light'}</p>
        <p>Data is now persisted in the cloud ✓</p>
      </main>
    </div>
  `
}

// Wait for DOMContentLoaded before bootstrapping
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap)
} else {
  bootstrap()
}