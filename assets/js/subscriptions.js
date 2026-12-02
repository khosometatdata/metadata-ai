import { getCurrentSubscription, getCurrentUsage } from "../../app-data.js";
import { getSession, supabase } from "../../supabase-client.js";

function normalizeSubscription(row) {
  const plan = row?.plans || {};
  return {
    id: row?.id,
    userId: row?.user_id,
    planId: row?.plan_id || plan.id || "free",
    planName: plan.name || "Free",
    status: row?.status || "active",
    effectiveStatus: row?.status || "active",
    dailyLimit: Number(plan.daily_limit ?? 0),
    batchLimit: Number(plan.batch_limit ?? 0),
    historyLimit: Number(plan.history_limit ?? 0),
    startDate: row?.start_date || null,
    expiryDate: row?.expiry_date || null
  };
}

export async function getUserSubscription() {
  return normalizeSubscription(await getCurrentSubscription());
}

export async function getUserUsage() {
  const row = await getCurrentUsage();
  const today = new Date().toISOString().slice(0,10);
  return {
    totalImagesProcessed: Number(row?.total_images_processed ?? 0),
    totalMetadataGenerated: Number(row?.total_metadata_generated ?? 0),
    batchesCompleted: Number(row?.batches_completed ?? 0),
    todayCount: Number(row?.daily?.[today] ?? 0),
    daily: row?.daily || {}
  };
}

export async function checkGenerationQuota(count = 1) {
  const sub = await getUserSubscription();
  const usage = await getUserUsage();
  const remaining = Math.max(0, sub.dailyLimit - usage.todayCount);
  return remaining >= count
    ? {allowed:true,remaining:remaining-count}
    : {allowed:false,remaining,reason:"Daily generation limit reached."};
}

export async function recordGenerationUsage() {
  return true;
}

export async function getPlans(enabledOnly = true) {
  let query = supabase.from("plans").select("*").order("price_monthly",{ascending:true});
  if (enabledOnly) query = query.eq("enabled",true);
  const {data,error}=await query;
  if(error) throw error;
  return data || [];
}

export async function assignSubscription(userId, planId, extra = {}) {
  const session = await getSession();
  if (!session) throw new Error("You must be signed in.");
  const {data,error}=await supabase.from("subscriptions").insert({
    user_id:userId,
    plan_id:planId,
    status:"active",
    start_date:new Date().toISOString(),
    assigned_by:session.user.id,
    ...extra
  }).select("*, plans(*)").single();
  if(error) throw error;
  return normalizeSubscription(data);
}
export async function getAllPlans() {
  return getPlans(false);
}
