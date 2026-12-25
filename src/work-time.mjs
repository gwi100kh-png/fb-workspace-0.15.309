// Activity summaries only: never record keys, page text, URLs or cookies.
export class WorkTime {
 constructor({clock=()=>Date.now(),report,version,runId,notify=()=>{},snapshot=()=>({running:false,signature:''}),changed=()=>{}}){Object.assign(this,{clock,report,version,runId,notify,snapshot,changed});this.human=0;this.progress=0;this.signature='';this.seq=0;this.started=clock();this.lastTick=0;this.warned=false;this.busy=false;this.stopped=false;this.status='Подключение…';}
 input(){this.human=this.clock();}
 reset(){this.human=0;this.progress=0;this.signature='';this.lastTick=0;}
 mode(){const now=this.clock();let s;try{s=this.snapshot();}catch{s={running:false,signature:''};}if(s.running&&s.signature!==this.signature){this.progress=now;this.signature=s.signature;}if(!s.running)this.signature='';if(s.running&&this.progress&&now-this.progress<900000)return 'automation';if(this.human&&now-this.human<900000)return 'manual';return 'idle';}
 async tick(){if(this.busy||this.stopped)return;this.busy=true;const now=this.clock();if(this.lastTick&&now-this.lastTick>90000)this.reset();this.lastTick=now;const mode=this.mode();try{await this.report({runId:this.runId,seq:++this.seq,mode,version:this.version});this.status=mode==='idle'?'Простой':mode==='automation'?'Автоматизация':'Работа';}catch{this.status='Нет связи';}finally{this.busy=false;this.changed();}if(mode==='idle'&&now-this.started>=900000&&!this.warned){this.warned=true;this.notify();}if(mode!=='idle')this.warned=false;}
 start(){void this.tick();this.timer=setInterval(()=>void this.tick(),60000);this.timer.unref?.();}
 stop(){this.stopped=true;clearInterval(this.timer);}
}

