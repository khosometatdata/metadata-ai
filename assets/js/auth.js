import { supabase, getSession, getUserProfile, signUp, signIn, signOut } from "../../supabase-client.js";
import { isValidEmail, validatePasswordStrength } from "./utils.js";

let cachedSession = null;
let cachedProfile = null;

const initial = await getSession().catch(() => null);
cachedSession = initial;
if (initial) cachedProfile = await getUserProfile().catch(() => null);

supabase.auth.onAuthStateChange((_event, session) => {
  cachedSession = session;
  if (!session) cachedProfile = null;
});

export function getActiveSession() {
  if (!cachedSession) return null;
  return {
    userId: cachedSession.user.id,
    email: cachedSession.user.email || "",
    name: cachedProfile?.full_name || cachedSession.user.user_metadata?.full_name || "",
    status: cachedProfile?.status || "active",
    createdAt: cachedSession.user.created_at
  };
}

export function requireAuth(redirectTo = "login.html") {
  const session = getActiveSession();
  if (!session) {
    window.location.href = redirectTo;
    return null;
  }
  if (session.status === "suspended") {
    signOut().catch(() => {});
    window.location.href = `${redirectTo}?suspended=1`;
    return null;
  }
  return session;
}

export async function registerUser({name, email, password}) {
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanName.length < 2) return {ok:false,error:"Please enter your full name (at least 2 characters)."};
  if (!isValidEmail(cleanEmail)) return {ok:false,error:"Please enter a valid email address."};
  const pwError = validatePasswordStrength(password);
  if (pwError) return {ok:false,error:pwError};
  try {
    const data = await signUp({email:cleanEmail,password,fullName:cleanName});
    cachedSession = data.session || null;
    return {ok:true,userId:data.user?.id || null,session:data.session};
  } catch (error) {
    return {ok:false,error:error.message || "Registration failed."};
  }
}

export async function loginUser({email,password}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) return {ok:false,error:"Enter a valid email address."};
  if (!password) return {ok:false,error:"Password is required."};
  try {
    const data = await signIn({email:cleanEmail,password});
    cachedSession = data.session;
    cachedProfile = await getUserProfile().catch(() => null);
    if (cachedProfile?.status === "suspended") {
      await signOut().catch(() => {});
      cachedSession = null;
      return {ok:false,error:"This account is suspended. Contact the administrator."};
    }
    return {ok:true,user:data.user};
  } catch (error) {
    return {ok:false,error:error.message || "Invalid email or password."};
  }
}

export async function logoutUser() {
  await signOut().catch(() => {});
  cachedSession = null;
  cachedProfile = null;
}

export async function updateProfileName(userId, newName) {
  const clean = String(newName || "").trim();
  if (clean.length < 2) return {ok:false,error:"Name must be at least 2 characters."};
  if (getActiveSession()?.userId !== userId) return {ok:false,error:"You are not allowed to update this profile."};
  try {
    const {error} = await supabase.from("profiles").update({full_name:clean,updated_at:new Date().toISOString()}).eq("id",userId);
    if (error) throw error;
    cachedProfile = {...cachedProfile,full_name:clean};
    return {ok:true};
  } catch (error) {
    return {ok:false,error:error.message || "Could not update profile."};
  }
}

export async function updateDemoPassword(_userId, currentPassword, newPassword) {
  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) return {ok:false,error:pwErr};
  try {
    const {error:verifyError} = await supabase.auth.signInWithPassword({email:getActiveSession()?.email || "",password:currentPassword});
    if (verifyError) return {ok:false,error:"Current password does not match."};
    const {error} = await supabase.auth.updateUser({password:newPassword});
    if (error) throw error;
    return {ok:true};
  } catch (error) {
    return {ok:false,error:error.message || "Could not update password."};
  }
}
