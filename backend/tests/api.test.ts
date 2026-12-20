import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture,employee,sampleShift,other,manager,adminUser,demoPassword} from './fixture';
const employeeEmail='employee@waqt.example.com',managerEmail='manager@waqt.example.com';
test('18 route contracts, employee-to-manager workflow and CSV agreement',async t=>{
 const system=fixture('2026-12-16T07:12:00.000Z'), app=system.app;
 t.after(()=>app.close());
 const request=(method:'GET'|'POST'|'PATCH',url:string,token?:string,payload?:object)=>app.inject({method,url,headers:token?{authorization:'Bearer '+token}:{},payload});
 async function login(email:string){const r=await request('POST','/auth/login',undefined,{email,password:demoPassword});assert.equal(r.statusCode,200,r.body);return r.json().accessToken as string}
 const worker=await login(employeeEmail),admin=await login(managerEmail),second=await login('other@waqt.example.com');
 await t.test('registration, recovery, profile, role and request shape',async()=>{
   assert.equal((await request('POST','/auth/register',undefined,{name:'Test',email:'invalid@example.com',password:demoPassword,role:'admin'})).statusCode,400);
   const weak=await request('POST','/auth/register',undefined,{name:'Test',email:'weak@example.com',password:'weakpass'});
   assert.equal(weak.statusCode,400);
   assert.match(weak.json().message,/uppercase/i);
   const r=await request('POST','/auth/register',undefined,{name:'Test',email:'new@example.com',password:demoPassword});
   assert.equal(r.statusCode,200);assert.equal(r.json().requiresConfirmation,true);
   assert.equal((await request('POST','/auth/forgot-password',undefined,{email:employeeEmail})).json().accepted,true);
   const invalid=await request('GET','/auth/me','invalid');
   assert.deepEqual(Object.keys(invalid.json()).sort(),['error','message','statusCode']);
   assert.equal(invalid.statusCode,401);
   assert.equal((await request('GET','/auth/me',admin)).json().role,'manager');
   assert.equal((await request('GET','/shifts',worker)).statusCode,403);
   assert.equal((await request('GET','/reports/export',worker)).statusCode,403);
   assert.equal((await request('GET','/shifts/my?to=2026-02-30',worker)).statusCode,400);
 });
 await t.test('planner, ownership, overlap, edits and cancellation',async()=>{
   assert.equal((await request('GET','/shifts/my',worker)).json().shifts[0].id,sampleShift);
   assert.equal((await request('GET','/shifts/my',second)).json().shifts.length,0);
   const roster=(await request('GET','/shifts?week=2026-12-16',admin)).json().employees as {id:string}[];
   assert.equal(roster.length,3);
   assert.ok(roster.some(person=>person.id===employee));
   const data={user_id:other,planned_start:'2026-12-18T09:00:00+02:00',planned_end:'2026-12-18T17:00:00+02:00',location:'المعادي'};
   const s=await request('POST','/shifts',admin,data);assert.equal(s.statusCode,200,s.body);
   assert.equal((await request('POST','/shifts',admin,data)).statusCode,409);
   assert.equal((await request('PATCH','/shifts/'+s.json().id,admin,{location:'مدينة نصر'})).json().location,'مدينة نصر');
   assert.equal((await request('PATCH','/shifts/'+s.json().id,admin,{cancelled:true})).json().cancelled,true);
   assert.equal((await request('GET','/shifts/my',second)).json().shifts.length,0);
 });
 let id!:string;
 await t.test('clock, two requests at once, break ownership, warning and pagination',async()=>{
   assert.equal((await request('POST','/time-entries/clock-in',worker,{user_id:other})).statusCode,400);
   const [a,b]=await Promise.all([request('POST','/time-entries/clock-in',worker),request('POST','/time-entries/clock-in',worker)]);
   assert.deepEqual([a.statusCode,b.statusCode].sort(),[200,409]);
   const opened=(a.statusCode===200?a:b).json();id=opened.id;
   assert.equal(opened.shift_id,sampleShift);assert.equal(opened.user_id,employee);
   assert.equal((await request('GET','/time-entries/my?from=2026-12-17',worker)).json().active.id,id);
   assert.equal((await request('POST','/time-entries/'+id+'/breaks',second)).statusCode,404);
   system.advance(180);
   const br=await request('POST','/time-entries/'+id+'/breaks',worker);
   assert.equal(br.statusCode,200,br.body);
   assert.equal((await request('POST','/time-entries/'+id+'/breaks',worker)).statusCode,409);
   assert.equal((await request('POST','/time-entries/clock-out',worker)).statusCode,409);
   system.advance(20);const end='/breaks/'+br.json().breaks[0].id+'/end';
   assert.equal((await request('PATCH',end,second)).statusCode,404);
   assert.equal((await request('PATCH',end,worker)).json().breakSeconds,1200);
   assert.equal((await request('PATCH',end,worker)).statusCode,409);
   system.advance(300);
   const out=await request('POST','/time-entries/clock-out',worker);assert.equal(out.json().netSeconds,28800);
   assert.equal(out.json().breakWarning,true);assert.equal(out.json().late,true);
   assert.equal((await request('GET','/time-entries?employeeId='+employee+'&status=pending',admin)).json().total,1);
   assert.equal((await request('GET','/time-entries/my?limit=1&page=2',worker)).json().items.length,0);
 });
 await t.test('manager correction, approval and same report in export',async ()=>{
   const path='/time-entries/'+id;
   const valid={clock_in:'2026-12-16T07:00:00Z',clock_out:'2026-12-16T15:30:00Z',correction_note:'Confirmed at branch'};
   assert.equal((await request('PATCH',path,admin,{...valid,correction_note:' '})).statusCode,400);
   assert.equal((await request('PATCH',path,admin,{...valid,clock_out:'2026-12-16T10:00:00Z'})).statusCode,400);
   assert.equal((await request('PATCH',path,worker,valid)).statusCode,403);
   assert.equal((await request('PATCH',path,admin,valid)).json().status,'corrected');
   assert.equal((await request('PATCH',path+'/approve',admin)).json().status,'approved');
   assert.equal((await request('GET','/time-entries/my',worker)).json().items[0].status,'approved');
   assert.equal((await request('PATCH',path,admin,valid)).statusCode,409);
   for(const period of ['day','week','month']){
     const q='?date=2026-12-16&employeeId='+employee+'&period='+period;
     const json=(await request('GET','/reports/summary'+q,admin)).json();
     assert.equal(json.totals.netSeconds,29400);assert.equal(json.totals.overtimeSeconds,600);assert.equal(json.totals.late,0);
     const csv=await request('GET','/reports/export'+q,admin);
     assert.match(csv.headers['content-type'] as string,/text\/csv/);
     assert.ok(csv.body.includes(',8:10,8.17,0:10,0.17,0,'+employee),csv.body);
     assert.match(csv.headers['content-disposition'] as string,/filename="shiftline-attendance-\w+-\d{4}-\d\d-\d\d_to_\d{4}-\d\d-\d\d\.csv"/);
     assert.ok(csv.body.includes('Generated by,'),csv.body);
     assert.equal(system.exports.at(-1),csv.body);
   }
 });
});

test('HttpOnly cookies, scoped sessions, CSRF enforcement and logout clearing',async t=>{
 const system=fixture('2026-12-16T07:12:00.000Z'),app=system.app;
 t.after(()=>app.close());
 const parseSetCookie=(raw:string|string[]|undefined)=>
   (Array.isArray(raw)?raw:raw?[raw]:[]).map(line=>{
     const [pair,...attrs]=line.split(';').map(p=>p.trim());
     const idx=pair.indexOf('=');
     return {name:pair.slice(0,idx),value:decodeURIComponent(pair.slice(idx+1)),attrs,raw:line};
   });

 const empLogin=await app.inject({
   method:'POST',
   url:'/auth/login',
   headers:{'x-auth-mode':'cookie','x-forwarded-proto':'https'},
   payload:{email:employeeEmail,password:demoPassword},
 });
 assert.equal(empLogin.statusCode,200,empLogin.body);
 assert.deepEqual(empLogin.json().accessToken,undefined);
 assert.deepEqual(empLogin.json().refreshToken,undefined);
 assert.equal(empLogin.json().cookieAuth,true);

 const empCookies=parseSetCookie(empLogin.headers['set-cookie']);
 const empSess=empCookies.find(c=>c.name==='shiftline_session');
 const empRefresh=empCookies.find(c=>c.name==='shiftline_refresh');
 const empCsrf=empCookies.find(c=>c.name==='shiftline_csrf');
 assert.ok(empSess&&empSess.attrs.includes('HttpOnly')&&empSess.attrs.includes('SameSite=Lax')&&empSess.attrs.includes('Secure'));
 assert.ok(empRefresh&&empRefresh.attrs.includes('HttpOnly')&&empRefresh.attrs.includes('SameSite=Lax')&&empRefresh.attrs.includes('Secure')&&empRefresh.attrs.includes('Max-Age=2592000'));
 assert.ok(empCsrf&&!empCsrf.attrs.includes('HttpOnly')&&empCsrf.attrs.includes('SameSite=Lax')&&empCsrf.attrs.includes('Secure'));

 const meRes=await app.inject({url:'/auth/me',headers:{cookie:`shiftline_session=${empSess.value}`}});
 assert.equal(meRes.statusCode,200,meRes.body);
 assert.equal(meRes.json().realtimeToken,undefined);
 const refreshedCsrf=String(meRes.headers['x-csrf-token']??'');
 assert.ok(refreshedCsrf.length>0);

 assert.equal((await app.inject({method:'POST',url:'/time-entries/clock-in',headers:{cookie:`shiftline_session=${empSess.value}; shiftline_csrf=${empCsrf.value}`}})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:'/time-entries/clock-in',headers:{cookie:`shiftline_session=${empSess.value}; shiftline_csrf=${empCsrf.value}`,'x-csrf-token':'wrong'}})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:'/time-entries/clock-in',headers:{origin:'https://evil.example',cookie:`shiftline_session=${empSess.value}; shiftline_csrf=${empCsrf.value}`,'x-csrf-token':empCsrf.value}})).statusCode,403);

 const clockedIn=await app.inject({
   method:'POST',
   url:'/time-entries/clock-in',
   headers:{origin:'http://localhost:5173',cookie:`shiftline_session=${empSess.value}; shiftline_csrf=${empCsrf.value}`,'x-csrf-token':empCsrf.value},
 });
 assert.equal(clockedIn.statusCode,200,clockedIn.body);

 system.expireAccessTokens();
 const expiredCookieHeaders={cookie:`shiftline_session=${empSess.value}; shiftline_refresh=${empRefresh.value}; shiftline_csrf=${empCsrf.value}`};
 const [parallelMe,parallelList]=await Promise.all([
   app.inject({url:'/auth/me',headers:expiredCookieHeaders}),
   app.inject({url:'/time-entries/my',headers:expiredCookieHeaders}),
 ]);
 assert.equal(parallelMe.statusCode,200,parallelMe.body);
 assert.equal(parallelList.statusCode,200,parallelList.body);
 const rotatedCookies=parseSetCookie(parallelMe.headers['set-cookie']);
 const rotatedSess=rotatedCookies.find(c=>c.name==='shiftline_session');
 const rotatedRefresh=rotatedCookies.find(c=>c.name==='shiftline_refresh');
 assert.ok(rotatedSess&&rotatedSess.value!==empSess.value);
 assert.ok(rotatedRefresh&&rotatedRefresh.value!==empRefresh.value);

 system.expireAccessTokens();
 const noCsrfPost=await app.inject({
   method:'POST',
   url:'/time-entries/clock-out',
   headers:{origin:'http://localhost:5173',cookie:`shiftline_session=${rotatedSess.value}; shiftline_refresh=${rotatedRefresh.value}; shiftline_csrf=${empCsrf.value}`},
 });
 assert.equal(noCsrfPost.statusCode,403);

 system.advance(5);
 const validRotatePost=await app.inject({
   method:'POST',
   url:'/time-entries/clock-out',
   headers:{origin:'http://localhost:5173',cookie:`shiftline_session=${rotatedSess.value}; shiftline_refresh=${rotatedRefresh.value}; shiftline_csrf=${empCsrf.value}`,'x-csrf-token':empCsrf.value},
 });
 assert.equal(validRotatePost.statusCode,200,validRotatePost.body);
 const finalCookies=parseSetCookie(validRotatePost.headers['set-cookie']);
 const finalSess=finalCookies.find(c=>c.name==='shiftline_session')!;
 const finalRefresh=finalCookies.find(c=>c.name==='shiftline_refresh')!;
 assert.ok(finalSess&&finalRefresh&&finalSess.value!==rotatedSess.value&&finalRefresh.value!==rotatedRefresh.value);

 const revokedRes=await app.inject({
   url:'/auth/me',
   headers:{cookie:`shiftline_session=expired.invalid.jwt; shiftline_refresh=${empRefresh.value}`},
 });
 assert.equal(revokedRes.statusCode,401);
 const revokedCleared=parseSetCookie(revokedRes.headers['set-cookie']);
 assert.equal(revokedCleared.length,3);
 assert.ok(revokedCleared.every(c=>c.attrs.includes('Max-Age=0')&&c.value===''));

 const admLogin=await app.inject({
   method:'POST',
   url:'/auth/login',
   headers:{'x-auth-mode':'cookie','x-auth-scope':'admin'},
   payload:{email:managerEmail,password:demoPassword},
 });
 assert.equal(admLogin.statusCode,200,admLogin.body);
 const admCookies=parseSetCookie(admLogin.headers['set-cookie']);
 const admSess=admCookies.find(c=>c.name==='shiftline_admin_session');
 const admRefresh=admCookies.find(c=>c.name==='shiftline_admin_refresh');
 const admCsrf=admCookies.find(c=>c.name==='shiftline_admin_csrf');
 assert.ok(admSess&&admRefresh&&admCsrf);

 assert.equal((await app.inject({url:'/auth/me',headers:{'x-auth-scope':'admin',cookie:`shiftline_session=${finalSess.value}`}})).statusCode,401);
 const admMe=await app.inject({url:'/auth/me',headers:{'x-auth-scope':'admin',cookie:`shiftline_admin_session=${admSess.value}`}});
 assert.equal(admMe.statusCode,200,admMe.body);
 assert.equal(admMe.json().realtimeToken,undefined);

 const out=await app.inject({
   method:'POST',
   url:'/auth/logout',
   headers:{origin:'http://localhost:5173',cookie:`shiftline_session=${finalSess.value}; shiftline_refresh=${finalRefresh.value}; shiftline_csrf=${empCsrf.value}`,'x-csrf-token':empCsrf.value},
 });
 assert.equal(out.statusCode,200);
 const cleared=parseSetCookie(out.headers['set-cookie']);
 assert.equal(cleared.length,3);
 assert.ok(cleared.every(c=>c.attrs.includes('Max-Age=0')&&c.value===''));
 assert.equal((await app.inject({url:'/auth/me'})).statusCode,401);
});

test('force-close, audit history, role separation, refresh/logout, idempotency, grace window, overnight shift, and report pending filter', async t => {
 const system = fixture('2026-12-16T22:15:00.000Z', data => {
   data.shifts = [
     // Overnight shift 22:00 Cairo (20:00Z) on Dec 16 -> 06:00 Cairo (04:00Z) on Dec 17.
     {
       id: '10000000-0000-4000-8000-000000000099',
       user_id: other,
       planned_start: '2026-12-16T20:00:00.000Z',
       planned_end: '2026-12-17T04:00:00.000Z',
       location: 'Night Desk',
       cancelled: false,
     },
     // Daytime shift far away (10 hours ahead) should NOT match for employee.
     {
       id: '10000000-0000-4000-8000-000000000088',
       user_id: employee,
       planned_start: '2026-12-17T08:00:00.000Z',
       planned_end: '2026-12-17T16:00:00.000Z',
       location: 'Far Shift',
       cancelled: false,
     },
   ];
 });
 const app = system.app;
 t.after(() => app.close());

 const login = async (email: string) => {
   const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: demoPassword } });
   assert.equal(res.statusCode, 200, res.body);
   return res.json() as { accessToken: string; refreshToken: string; expiresAt: number };
 };

 const worker = await login('employee@waqt.example.com');
 const worker2 = await login('other@waqt.example.com');
 const mgr = await login('manager@waqt.example.com');
 const adm = await login('admin@waqt.example.com');

 // 1. Refresh token returned for mobile & logout revokes server-side.
 assert.ok(worker.refreshToken && worker.refreshToken.length > 0);
 const rotated = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: worker.refreshToken } });
 assert.equal(rotated.statusCode, 200, rotated.body);
 const nextWorker = rotated.json() as { accessToken: string; refreshToken: string };
 assert.notEqual(nextWorker.accessToken, worker.accessToken);

 // 2. Manager never receives realtimeToken in /auth/me.
 const mgrMe = await app.inject({ url: '/auth/me', headers: { authorization: 'Bearer ' + mgr.accessToken } });
 assert.equal(mgrMe.statusCode, 200);
 assert.equal(mgrMe.json().realtimeToken, undefined);

 // 3. /events rejects unauthenticated and employees.
 assert.equal((await app.inject({ url: '/events' })).statusCode, 401);
 assert.equal((await app.inject({ url: '/events', headers: { authorization: 'Bearer ' + nextWorker.accessToken } })).statusCode, 403);

 // 4. Overnight shift matches after Cairo midnight (22:15Z = 00:15 Cairo on Dec 17).
 const nightEntry = await app.inject({
   method: 'POST',
   url: '/time-entries/clock-in',
   headers: { authorization: 'Bearer ' + worker2.accessToken, 'idempotency-key': 'idem-night-1' },
 });
 assert.equal(nightEntry.statusCode, 200, nightEntry.body);
 assert.equal(nightEntry.json().shift_id, '10000000-0000-4000-8000-000000000099');

 // Idempotency replay returns identical response instead of 409.
 const nightReplay = await app.inject({
   method: 'POST',
   url: '/time-entries/clock-in',
   headers: { authorization: 'Bearer ' + worker2.accessToken, 'idempotency-key': 'idem-night-1' },
 });
 assert.equal(nightReplay.statusCode, 200);
 assert.equal(nightReplay.json().id, nightEntry.json().id);

 // 5. Grace window prevents matching a shift 10 hours away.
 const farClock = await app.inject({
   method: 'POST',
   url: '/time-entries/clock-in',
   headers: { authorization: 'Bearer ' + nextWorker.accessToken },
 });
 assert.equal(farClock.statusCode, 200);
 assert.equal(farClock.json().shift_id, null);

 // Start a break on employee's open entry, then manager force-closes both entry & break.
 system.advance(30);
 const withBreak = await app.inject({
   method: 'POST',
   url: `/time-entries/${farClock.json().id}/breaks`,
   headers: { authorization: 'Bearer ' + nextWorker.accessToken },
 });
 assert.equal(withBreak.statusCode, 200);
 system.advance(90);
 const closed = await app.inject({
   method: 'POST',
   url: `/time-entries/${farClock.json().id}/force-close`,
   headers: { authorization: 'Bearer ' + mgr.accessToken },
   payload: { clock_out: '2026-12-17T00:00:00.000Z', correction_note: 'Forgot to clock out' },
 });
 assert.equal(closed.statusCode, 200, closed.body);
 assert.equal(closed.json().status, 'corrected');
 assert.equal(closed.json().breaks[0].end_at, '2026-12-17T00:00:00.000Z');

 const audits = await app.inject({
   url: `/time-entries/${farClock.json().id}/audit`,
   headers: { authorization: 'Bearer ' + mgr.accessToken },
 });
 assert.equal(audits.statusCode, 200);
 assert.equal(audits.json().audits.length, 1);
 assert.equal(audits.json().audits[0].action, 'force_closed');

 // 6. Manager cannot review/approve own entry; admin CAN review manager entry.
 const mgrIn = await app.inject({ method: 'POST', url: '/time-entries/clock-in', headers: { authorization: 'Bearer ' + mgr.accessToken } });
 assert.equal(mgrIn.statusCode, 200);
 system.advance(60);
 const mgrOut = await app.inject({ method: 'POST', url: '/time-entries/clock-out', headers: { authorization: 'Bearer ' + mgr.accessToken } });
 assert.equal(mgrOut.statusCode, 200);

 const selfApprove = await app.inject({ method: 'PATCH', url: `/time-entries/${mgrOut.json().id}/approve`, headers: { authorization: 'Bearer ' + mgr.accessToken } });
 assert.equal(selfApprove.statusCode, 403);
 const admApprove = await app.inject({ method: 'PATCH', url: `/time-entries/${mgrOut.json().id}/approve`, headers: { authorization: 'Bearer ' + adm.accessToken } });
 assert.equal(admApprove.statusCode, 200, admApprove.body);
 assert.equal(admApprove.json().status, 'approved');

 // 7. Reports exclude pending entries by default, include them when includePending=true.
 const pendingSummary = await app.inject({ url: '/reports/summary?period=week&date=2026-12-15&employeeId=' + other, headers: { authorization: 'Bearer ' + adm.accessToken } });
 assert.equal(pendingSummary.json().totals.netSeconds, 0);
 assert.equal(pendingSummary.json().pendingCount, 1);
 const withPending = await app.inject({ url: '/reports/summary?period=week&date=2026-12-15&employeeId=' + other + '&includePending=true', headers: { authorization: 'Bearer ' + adm.accessToken } });
 assert.ok(withPending.json().totals.netSeconds > 0);

 // 8. Server-side logout revokes bearer token.
 const outRes = await app.inject({ method: 'POST', url: '/auth/logout', headers: { authorization: 'Bearer ' + nextWorker.accessToken } });
 assert.equal(outRes.statusCode, 200);
 const afterLogout = await app.inject({ url: '/auth/me', headers: { authorization: 'Bearer ' + nextWorker.accessToken } });
 assert.equal(afterLogout.statusCode, 401);

 assert.ok(manager && adminUser);
});

test('all shift and entry mutations lock on target employee user_id (never manager id or entry:id)', async t => {
 const system = fixture('2026-12-16T07:12:00.000Z');
 const app = system.app;
 t.after(() => app.close());

 const login = async (email: string) => {
   const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: demoPassword } });
   assert.equal(res.statusCode, 200, res.body);
   return res.json().accessToken as string;
 };

 const emp = await login('employee@waqt.example.com');
 const mgr = await login('manager@waqt.example.com');

 const lastLock = () => system.locks.at(-1);

 const shiftRes = await app.inject({
   method: 'POST',
   url: '/shifts',
   headers: { authorization: 'Bearer ' + mgr },
   payload: {
     user_id: other,
     planned_start: '2026-12-18T09:00:00+02:00',
     planned_end: '2026-12-18T17:00:00+02:00',
     location: 'Maadi',
   },
 });
 assert.equal(shiftRes.statusCode, 200, shiftRes.body);
 assert.equal(lastLock(), other);

 const patchShiftRes = await app.inject({
   method: 'PATCH',
   url: `/shifts/${shiftRes.json().id}`,
   headers: { authorization: 'Bearer ' + mgr },
   payload: { location: 'Nasr City' },
 });
 assert.equal(patchShiftRes.statusCode, 200, patchShiftRes.body);
 assert.equal(lastLock(), other);

 const inRes = await app.inject({ method: 'POST', url: '/time-entries/clock-in', headers: { authorization: 'Bearer ' + emp } });
 assert.equal(inRes.statusCode, 200, inRes.body);
 assert.equal(lastLock(), employee);

 const brRes = await app.inject({
   method: 'POST',
   url: `/time-entries/${inRes.json().id}/breaks`,
   headers: { authorization: 'Bearer ' + emp },
 });
 assert.equal(brRes.statusCode, 200, brRes.body);
 assert.equal(lastLock(), employee);

 system.advance(60);
 const forceRes = await app.inject({
   method: 'POST',
   url: `/time-entries/${inRes.json().id}/force-close`,
   headers: { authorization: 'Bearer ' + mgr },
   payload: { clock_out: '2026-12-16T08:12:00.000Z', correction_note: 'Close forgotten shift' },
 });
 assert.equal(forceRes.statusCode, 200, forceRes.body);
 assert.equal(lastLock(), employee);

 const corrRes = await app.inject({
   method: 'PATCH',
   url: `/time-entries/${inRes.json().id}`,
   headers: { authorization: 'Bearer ' + mgr },
   payload: {
     clock_in: '2026-12-16T07:10:00.000Z',
     clock_out: '2026-12-16T08:12:00.000Z',
     correction_note: 'Adjust start',
   },
 });
 assert.equal(corrRes.statusCode, 200, corrRes.body);
 assert.equal(lastLock(), employee);

 const apprRes = await app.inject({
   method: 'PATCH',
   url: `/time-entries/${inRes.json().id}/approve`,
   headers: { authorization: 'Bearer ' + mgr },
 });
 assert.equal(apprRes.statusCode, 200, apprRes.body);
 assert.equal(lastLock(), employee);

 assert.ok(system.locks.every(k => !k.startsWith('entry:')));
 assert.ok(!system.locks.includes(manager));
});
