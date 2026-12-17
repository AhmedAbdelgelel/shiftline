import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Pool} from 'pg';
import {buildApp} from '../src/app';
import {postgres,supabase} from '../src/supabase';
import {cairoDate,cairoInstant} from '../../shared/client';
function required(name:string){const v=process.env[name];if(!v)throw new Error('Set '+name+' for a disposable Supabase project');return v}
test('seeded Supabase Auth, RLS, attendance workflow and private Storage',async t=>{
 if(process.env.WAQT_TEST_PROFILE!=='disposable')throw new Error('Use only a disposable seeded project, then set WAQT_TEST_PROFILE=disposable');
 const url=required('SUPABASE_URL'),key=required('SUPABASE_ANON_KEY'),password=required('SEED_PASSWORD');
 const pool=new Pool({connectionString:required('DATABASE_URL')});
 const deps=supabase({url,key,resetRedirect:required('RESET_REDIRECT_URL')});
 let minutes=0;const clock=Date.parse(cairoInstant(cairoDate(),'09:12'));
 const app=buildApp({...deps,db:postgres(pool),now:()=>new Date(clock+60000*minutes).toISOString()});
 t.after(async()=>{await app.close();await pool.end()});
 async function login(email:string){
   const r=await app.inject({method:'POST',url:'/auth/login',payload:{email,password}});
   assert.equal(r.statusCode,200,r.body);return {authorization:'Bearer '+r.json().accessToken};
 }
 const employee=await login('employee@waqt.example.com'),admin=await login('manager@waqt.example.com');
 const profile=(await app.inject({url:'/auth/me',headers:employee})).json();
 assert.equal(profile.role,'employee');assert.ok(profile.avatarUrl);
 assert.equal((await fetch(profile.avatarUrl)).status,200);
 const profiles=await fetch(url+'/rest/v1/profiles?select=id',{headers:{...employee,apikey:key}}).then(r=>r.json());
 assert.deepEqual(profiles,[{id:profile.id}]);
 const before=(await app.inject({url:'/time-entries/my?from='+cairoDate(),headers:employee})).json();
 assert.ok(!before.active&&!before.items.length,'Seed account must begin with no attendance today');
 const open=await app.inject({method:'POST',url:'/time-entries/clock-in',headers:employee});assert.equal(open.statusCode,200,open.body);
 const id:string=open.json().id;
 const writeGate=await fetch(url+'/rest/v1/time_entries?id=eq.'+id,{method:'PATCH',headers:{...employee,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})});
 assert.equal(writeGate.status,403);
 minutes+=60;
 const br=await app.inject({method:'POST',url:'/time-entries/'+id+'/breaks',headers:employee});assert.equal(br.statusCode,200,br.body);
 minutes+=30;
 const ended=await app.inject({method:'PATCH',url:'/breaks/'+br.json().breaks[0].id+'/end',headers:employee});assert.equal(ended.statusCode,200,ended.body);
 minutes+=60;
 const closed=await app.inject({method:'POST',url:'/time-entries/clock-out',headers:employee});assert.equal(closed.json().netSeconds,7200,closed.body);
 const review=await app.inject({method:'PATCH',url:'/time-entries/'+id+'/approve',headers:admin});assert.equal(review.json().status,'approved',review.body);
 const exported=await app.inject({url:'/reports/export?period=day&date='+cairoDate()+'&employeeId='+profile.id,headers:admin});
 assert.equal(exported.statusCode,200,exported.body);assert.ok(exported.body.includes(',2:00,2.00,'));
 const adminProfile=(await app.inject({url:'/auth/me',headers:admin})).json();
 const listing={prefix:adminProfile.id,limit:100};
 const files=await fetch(url+'/storage/v1/object/list/reports',{method:'POST',headers:{...admin,apikey:key,'Content-Type':'application/json'},body:JSON.stringify(listing)}).then(r=>r.json());
 assert.ok(Array.isArray(files)&&files.some(x=>x.name.endsWith('.csv')));
});
