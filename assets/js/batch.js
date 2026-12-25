import { generateImageMetadata } from "./gemini.js";

export class BatchController {
  constructor(options={}){
    this.options=options;
    this.items=[];
    this.paused=false;
    this.running=false;
  }
  setItems(items=[]){this.items=items;}
  pause(){this.paused=true;}
  resume(){this.paused=false;}
  async generateOne(item){
    item.status="Processing"; item.error=null; this.emitItem(item);
    try{
      const result=await generateImageMetadata({file:item.file,keywordTarget:this.options.keywordTarget||25,prefix:this.options.prefix||"",suffix:this.options.suffix||""});
      item.title=result.title;
      item.keywords=result.keywords;
      item.status="Completed";
      this.emitItem(item,{newlyCompleted:true});
      return true;
    }catch(error){
      item.status="Failed";
      item.error=error.message||"Generation failed.";
      this.emitItem(item);
      return false;
    }
  }
  async generateAll(){
    if(this.running) return;
    this.running=true; this.paused=false;
    const pending=this.items.filter(item=>item.status!=="Completed");
    pending.forEach(item=>{item.status="Processing";item.error=null;this.emitItem(item);});
    const concurrency=3;
    let completed=0, failed=0;
    for(let i=0;i<pending.length;i+=concurrency){
      const chunk=pending.slice(i,i+concurrency);
      const results=await Promise.all(chunk.map(item=>this.generateOne(item)));
      completed+=results.filter(Boolean).length;
      failed+=results.length-results.filter(Boolean).length;
      this.emitProgress(completed,failed);
    }
    this.emitProgress(completed,failed);
    this.running=false;
    this.options.onComplete?.();
  }
  async regenerateSingle(id){
    const item=this.items.find(x=>x.id===id);
    if(item) await this.generateOne(item);
  }
  async retryFailed(){
    for(const item of this.items.filter(x=>x.status==="Failed")) await this.generateOne(item);
  }
  emitItem(item,meta={}){this.options.onItemUpdate?.(item,meta);}
  emitProgress(completed,failed){
    const total=this.items.length;
    const remaining=Math.max(0,total-completed-failed);
    const pct=total?Math.round(((completed+failed)/total)*100):0;
    this.options.onProgress?.({total,completed,failed,remaining,pct});
  }
}
