// Isolated demo transport for the Snack preview only. No network or real accounts.
import {cairoDate,cairoInstant,move,elapsed,type Entry} from '../shared/client';
let signedIn=false;
const entries:Entry[]=[];
const today=cairoDate();
const shifts=[0,1,3,4].map(n=>({
 id:String(n),user_id:'demo',location:n?'New Cairo':'Maadi',cancelled:false,
 planned_start:cairoInstant(move(today,n),'09:00'),planned_end:cairoInstant(move(today,n),'17:00')
}));
const profile={id:'demo',role:'employee',name:'Ahmed Mohamed',weekly_target_hours:40,
 avatarUrl:null,breakRule:{min_work_minutes:360,required_break_minutes:30}};
export async function previewFetch(input:string){
 const [path,search]=input.replace('https://preview.invalid','').split('?');
 const now=new Date().toISOString();
 const response=(value:unknown,status=200)=>({ok:status===200,status,json:async()=>JSON.parse(JSON.stringify(value))});
 if(path==='/auth/login'){signedIn=true;return response({accessToken:'demo',expiresAt:Math.floor(Date.now()/1000)+3600});}
 if(path==='/auth/logout'){signedIn=false;return response({});}
 if(!signedIn)return response({message:'Demo only. Use the prefilled sign-in form.'},401);
 if(path==='/auth/me')return response(profile);
 if(path==='/shifts/my')return response({shifts});
 const active=entries.find(x=>!x.clock_out)??null;
 if(path==='/time-entries/my'){
   const q=new URLSearchParams(search);
   const items=entries.filter(e=>{const date=cairoDate(new Date(e.clock_in));return date>=(q.get('from')||'')&&date<=(q.get('to')||today)});
   if(active)active.netSeconds=elapsed(active,Date.now());
   return response({active,items,total:items.length,serverTime:now});
 }
 if(path==='/time-entries/clock-in'&&!active){
   const item:Entry={id:String(Date.now()),user_id:'demo',shift_id:'0',clock_in:now,clock_out:null,status:'pending',breaks:[],netSeconds:0,breakSeconds:0,overtimeSeconds:0,late:false,breakWarning:false,correction_note:null};
   entries.unshift(item);
   return response(item);
 }
 if(!active)return response({},409);
 if(path.endsWith('/breaks')) active.breaks.push({id:String(Date.now()),start_at:now,end_at:null});
 if(path.endsWith('/end')){
   const rest=active.breaks.find(b=>!b.end_at);
   if(rest){rest.end_at=now;active.breakSeconds+=Math.floor((Date.now()-Date.parse(rest.start_at))/1000);}
 }
 if(path.endsWith('/clock-out')){active.netSeconds=elapsed(active,Date.now());active.clock_out=now;}
 return response(active);
}
