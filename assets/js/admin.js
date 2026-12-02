import { supabase, getSession } from "../../supabase-client.js";

async function requireAdmin(){const s=await getSession();if(!s) throw new Error("Authentication required.");const p=await supabase.from("profiles").select("role").eq("id",s.user.id).single();if(p.error) throw p.error;if(p.data?.role!=="admin") throw new Error("Administrator access required.");return s;}

export async function getAdminDashboardStats(){
  await requireAdmin();
  const [{data:profiles,error:e1},{data:subs,error:e2},{data:plans,error:e3},{data:payments,error:e4},{data:usage,error:e5}]=await Promise.all([
    supabase.from("profiles").select("id,status,role"),
    supabase.from("subscriptions").select("id,status,plan_id"),
    supabase.from("plans").select("id"),
    supabase.from("payments").select("id,status"),
    supabase.from("usage").select("total_metadata_generated")
  ]);
  if(e1||e2||e3||e4||e5) throw (e1||e2||e3||e4||e5);
  const customers=(profiles||[]).filter(p=>p.role==="customer");
  return {
    totalCustomers:customers.length,
    activeCustomers:customers.filter(p=>p.status==="active").length,
    freeCount:(subs||[]).filter(s=>s.plan_id==="free"&&s.status==="active").length,
    proCount:(subs||[]).filter(s=>s.plan_id==="pro"&&s.status==="active").length,
    premiumCount:(subs||[]).filter(s=>s.plan_id==="premium"&&s.status==="active").length,
    totalGenerations:(usage||[]).reduce((n,u)=>n+Number(u.total_metadata_generated||0),0),
    activeSubs:(subs||[]).filter(s=>s.status==="active").length,
    expiredSubs:(subs||[]).filter(s=>s.status==="expired").length,
    pendingPayments:(payments||[]).filter(p=>p.status==="pending").length
  };
}

export async function setUserAccountStatus(userId,status){
  await requireAdmin();
  const {data,error}=await supabase.from("profiles").update({status,updated_at:new Date().toISOString()}).eq("id",userId).select().single();
  if(error) throw error; return data;
}

export async function assignManualSubscription(userId,planId,extra={}){
  await requireAdmin();
  const {data,error}=await supabase.from("subscriptions").insert({user_id:userId,plan_id:planId,status:"active",start_date:new Date().toISOString(),assigned_by:(await getSession()).user.id,...extra}).select("*, plans(*)").single();
  if(error) throw error; return data;
}

export async function revokeUserSubscription(userId){
  await requireAdmin();
  const {data,error}=await supabase.from("subscriptions").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("user_id",userId).eq("status","active").select().single();
  if(error) throw error; return data;
}

export async function reviewPaymentRecord(id,status,adminNote=""){
  await requireAdmin();
  const {data,error}=await supabase.from("payments").update({status,admin_note:adminNote,reviewed_by:(await getSession()).user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).select().single();
  if(error) throw error; return data;
}

export async function updatePlanDefinition(planId,patch){
  await requireAdmin();
  const {data,error}=await supabase.from("plans").update(patch).eq("id",planId).select().single();
  if(error) throw error; return data;
}

export async function createDemoPendingPayment(data){
  await requireAdmin();
  const {data:row,error}=await supabase.from("payments").insert({...data,status:"pending"}).select().single();
  if(error) throw error; return row;
}
