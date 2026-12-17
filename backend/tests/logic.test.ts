import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cairoDay,periodBounds,conflict} from '../src/time';
import {decorate,defaultRule} from '../src/attendance';
import {cairoInstant,duration,elapsed,expired,client} from '../../shared/client';

test('Cairo boundaries and report periods',()=>{
 assert.equal(cairoDay('2026-12-15T22:12Z'),'2026-12-16');
 assert.equal(cairoInstant('2026-12-16','09:00'),'2026-12-16T07:00:00.000Z');
 assert.equal(cairoInstant('2026-07-16','09:00'),'2026-07-16T06:00:00.000Z');
 assert.throws(()=>cairoInstant('2026-12-16',''),/Enter a valid date and time/);
 assert.deepEqual(periodBounds('2028-02-29','month'),{from:'2028-02-01',to:'2028-02-29'});
 assert.deepEqual(periodBounds('2026-12-16','week'),{from:'2026-12-13',to:'2026-12-19'});
 assert.equal(conflict('2026-12-16T09:00Z','2026-12-16T10:00Z','2026-12-16T10:00Z','2026-12-16T11:00Z'),false);
});

test('client localizes attendance conflicts and malformed responses',async()=>{
 const conflict:typeof fetch=async()=>Response.json({message:'End the running break first'},{status:409});
 await assert.rejects(client('https://api.example.test',null,()=>{},conflict,'ar')('/clock'),/أنهِي الاستراحة/);
 const malformed:typeof fetch=async()=>new Response('<html>Unexpected response</html>',{status:200});
 await assert.rejects(client('https://api.example.test',null,()=>{},malformed)('/clock'),/unexpected response/);
});
test('break deduction and warning at exactly six work hours',()=>{
 const e={id:'e',user_id:'u',shift_id:null,clock_in:'2026-12-16T09:00Z',clock_out:null,status:'pending' as const,corrected_by:null,correction_note:null};
 const breaks=[{id:'b',time_entry_id:'e',start_at:'2026-12-16T12:00Z',end_at:'2026-12-16T12:20Z'}];
 const now='2026-12-16T15:20Z';
 const v=decorate(e,breaks,undefined,now,defaultRule);
 assert.equal(v.breakWarning,true);assert.equal(v.netSeconds,21600);
 assert.equal(decorate(e,breaks,undefined,'2026-12-16T15:19:59Z',defaultRule).breakWarning,false);
 assert.equal(decorate(e,[{...breaks[0],end_at:'2026-12-16T12:30Z'}],undefined,'2026-12-16T15:30Z',defaultRule).breakWarning,false);
 assert.equal(elapsed(v,Date.parse(now)),v.netSeconds);
 assert.equal(duration(v.netSeconds,true),'06:00:00');
 assert.equal(elapsed({...v,breaks:[{...breaks[0],end_at:null}]},Date.parse(now)),10800);
});
test('client expiry and 401 clear protected sessions',async()=>{
 assert.equal(expired({expiresAt:1,accessToken:'token'},1000),true);
 let clears=0,calls=0;
 const fetcher:typeof fetch=async()=>{calls++;return Response.json({message:'Denied'},{status:401})};
 await assert.rejects(client('https://api.example.test',{expiresAt:1,accessToken:'expired'},()=>clears++,fetcher)('/auth/me'));
 assert.equal(calls,0);
 await assert.rejects(client('https://api.example.test',{expiresAt:Math.floor(Date.now()/1000)+3600,accessToken:'bad'},()=>clears++,fetcher)('/auth/me'),/Denied/);
 assert.equal(clears,2);
});
