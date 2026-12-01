import { supabase, getSession } from './supabase-client.js'

const requireUser = async () => {
  const session = await getSession()
  if (!session) throw new Error('You must be signed in.')
  return session.user
}

export const getPlans = async ({ enabledOnly = true } = {}) => {
  let query = supabase.from('plans').select('*').order('price_monthly', { ascending: true })
  if (enabledOnly) query = query.eq('enabled', true)
  const { data, error } = await query
  if (error) throw error
  return data || []
}

export const getCurrentSubscription = async () => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*, plans(*)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

export const getCurrentUsage = async () => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('usage')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw error
  return data
}

export const getGenerationHistory = async ({ limit = 50 } = {}) => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('generation_history')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export const deleteGenerationHistory = async (id) => {
  const user = await requireUser()
  const { error } = await supabase
    .from('generation_history')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) throw error
}

export const getPaymentHistory = async ({ limit = 50 } = {}) => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export const createPaymentRequest = async ({ planId, amount, currency = 'PKR', method, paymentReference = '', proofUrl = '' }) => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('payments')
    .insert({
      user_id: user.id,
      plan_id: planId,
      amount,
      currency,
      method,
      payment_reference: paymentReference || null,
      proof_url: proofUrl || null,
      status: 'pending'
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export const saveGeneration = async ({ filename, title = '', keywords = [] }) => {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('generation_history')
    .insert({
      user_id: user.id,
      filename,
      title,
      keywords
    })
    .select()
    .single()
  if (error) throw error
  return data
}
