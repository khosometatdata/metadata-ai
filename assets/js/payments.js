import { getPaymentHistory, createPaymentRequest } from "../../app-data.js";
import { getSession, supabase } from "../../supabase-client.js";

function normalize(row){
  return {
    id:row.id,userId:row.user_id,planId:row.plan_id,amount:Number(row.amount||0),currency:row.currency||"PKR",
    method:row.method||"",paymentReference:row.payment_reference||"",proofUrl:row.proof_url||"",
    status:row.status||"pending",adminNote:row.admin_note||"",reviewedAt:row.reviewed_at,createdAt:row.created_at
  };
}
export async function getUserPayments(){return (await getPaymentHistory({limit:100})).map(normalize);}
export async function createUserPayment(data){return createPaymentRequest(data);}
export async function getAllPayments(){
  const {data,error}=await supabase.from("payments").select("*, plans(name), profiles(email,full_name)").order("created_at",{ascending:false}).limit(500);
  if(error) throw error;
  return (data||[]).map(normalize);
}
export async function updatePayment(id,patch){
  const session=await getSession(); if(!session) throw new Error("Authentication required.");
  const {data,error}=await supabase.from("payments").update(patch).eq("id",id).select().single();
  if(error) throw error; return normalize(data);
}
