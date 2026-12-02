import { getUserSubscription, getUserUsage } from "./subscriptions.js";
import { getGenerationHistory } from "../../app-data.js";

export async function getUsageSummary() {
  const [sub,usage,history]=await Promise.all([getUserSubscription(),getUserUsage(),getGenerationHistory({limit:100})]);
  const days=[];
  for(let i=6;i>=0;i--){
    const d=new Date();
    d.setHours(0,0,0,0);
    d.setDate(d.getDate()-i);
    const key=d.toISOString().slice(0,10);
    days.push({date:key,label:d.toLocaleDateString(undefined,{weekday:"short"}),count:Number(usage.daily?.[key]||0)});
  }
  return {sub,usage,remainingToday:Math.max(0,sub.dailyLimit-usage.todayCount),last7Days:days,historyCount:history.length};
}
