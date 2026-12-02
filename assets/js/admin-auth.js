import { supabase, getSession, getUserProfile, signIn, signOut } from "../../supabase-client.js";

let cachedSession=await getSession().catch(()=>null);
let cachedProfile=cachedSession ? await getUserProfile().catch(()=>null) : null;

supabase.auth.onAuthStateChange((_event,session)=>{cachedSession=session;if(!session) cachedProfile=null;});

export function getAdminSession(){
  if(!cachedSession || cachedProfile?.role!=="admin") return null;
  return {userId:cachedSession.user.id,email:cachedSession.user.email||"",name:cachedProfile.full_name||"",role:"admin"};
}

export function requireAdminAuth(redirectTo="admin-login.html"){
  const session=getAdminSession();
  if(!session){window.location.href=redirectTo;return null;}
  return session;
}

export async function loginAdmin(email,password){
  try{
    const data=await signIn({email:String(email||"").trim().toLowerCase(),password});
    cachedSession=data.session;
    cachedProfile=await getUserProfile();
    if(cachedProfile?.role!=="admin"){await signOut();cachedSession=null;cachedProfile=null;return {ok:false,error:"This account is not an administrator."};}
    return {ok:true,user:data.user};
  }catch(error){return {ok:false,error:error.message||"Admin login failed."};}
}

export async function logoutAdmin(){await signOut().catch(()=>{});cachedSession=null;cachedProfile=null;}
