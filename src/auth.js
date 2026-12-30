const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, VITE_APPLE_SIGN_IN: apple } = import.meta.env

// Without database settings the app still runs, saving to this device only.
export const isConnected = Boolean(url && key)
export const providers = apple === 'true' ? ['google', 'apple'] : ['google']

export async function connect() {
  if (!isConnected) return null
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(url, key)
}
