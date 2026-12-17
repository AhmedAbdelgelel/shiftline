import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fixture,demoPassword,employee,sampleShift} from '../backend/tests/fixture';
import {cairoDate,cairoInstant,move} from '../shared/client';
import {launch,mount} from './browserHarness';

test('team timeline and employee layouts',async t=>{
 const day=cairoDate(),at=(time:string)=>cairoInstant(day,time);
 const server=fixture(at('14:26'),data=>{
   const add=(name:string,location:string,start:string,end:string,clockIn?:string,out?:string,pause?:string,resume?:string)=>{
     const user_id=name==='Ahmed Mohamed'?employee:randomUUID();
     const shift_id=user_id===employee?sampleShift:randomUUID(),id=randomUUID();
     if(user_id!==employee){
       data.profiles.push({name,id:user_id,role:'employee',weekly_target_hours:40,avatar_path:null});
       data.shifts.push({id:shift_id,user_id,location,planned_start:at(start),planned_end:at(end),cancelled:false});
     }
     if(!clockIn)return;
     data.time_entries.push({id,user_id,shift_id,clock_in:at(clockIn),clock_out:out?at(out):null,status:'pending',corrected_by:null,correction_note:null});
     if(pause)data.breaks.push({id:randomUUID(),time_entry_id:id,start_at:at(pause),end_at:resume?at(resume):null});
   };
   add('Ahmed Mohamed','Maadi','09:00','17:00','09:12',undefined,'12:20','12:50');
   add('Yasmin Adel','New Cairo','08:00','16:00','08:00',undefined,'14:05');
   add('Omar Hassan','Nasr City','07:00','14:00','07:00','14:03','10:30','11:00');
   add('Laila Ibrahim','Maadi','12:00','19:00');
   add('Karim Tarek','Zamalek','16:00','22:00');
   for(const offset of [1,2,4]){
     const date=move(day,offset);
     data.shifts.push({id:randomUUID(),user_id:employee,location:'New Cairo',planned_start:cairoInstant(date,'09:00'),planned_end:cairoInstant(date,'17:00'),cancelled:false});
   }
 });
 t.after(()=>server.app.close());
 const browser=await launch();
 t.after(()=>browser.close());
 for(const mobile of [true,false]){
   const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:960},isMobile:mobile,hasTouch:mobile});
   page.setDefaultTimeout(8000);
   await page.clock.setFixedTime(new Date(at('14:26')));
   await page.route('https://**/*',route=>route.abort());
   const errors=await mount(page,server,mobile?resolve(__dirname,'test-results/expo-web'):resolve(__dirname,'../dashboard/dist'));
   const snap=async(name:string)=>{
     await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
     await page.screenshot({path:resolve(__dirname,'test-results',process.env.SHOTS||'screens',name+'.png'),fullPage:true,animations:'disabled'});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
   };
   if(!mobile){
     await page.getByLabel('Email').waitFor();
     await snap('manager-login');
     await page.getByLabel('Email').fill('manager@waqt.example.com');
     await page.getByLabel('Password',{exact:true}).fill(demoPassword);
     await page.getByRole('button',{name:'Sign In'}).click();
     await page.getByRole('row').filter({hasText:'Karim Tarek'}).waitFor();
     await page.locator('.team-table .plan-track').first().waitFor();
     const checkTicks=async()=>assert.ok(await page.locator('.hour-scale span:visible').evaluateAll(labels=>{
       const bounds=labels.map(x=>x.getBoundingClientRect());
       return bounds.length>=2&&bounds.every((r,i)=>!i||r.left>=bounds[i-1].right+2);
     }));
     await checkTicks();
     await page.getByText(/Since 14:05/).waitFor();
     await snap('team');
     await page.getByRole('tab',{name:/Late & Absent/}).click();
     assert.equal(await page.locator('.team-table tbody tr').count(),2);
     await page.getByRole('tab',{name:/All/}).click();
     await page.mouse.move(0,0);
     await page.getByRole('button',{name:/switch to dark theme/i}).click();
     await page.getByRole('button',{name:'العربية',exact:true}).click();
     await page.locator('.team-table .plan-track').first().waitFor();
     await snap('team-rtl');
     await page.getByRole('button',{name:'EN',exact:true}).click();
     await page.getByRole('button',{name:/switch to light theme/i}).click();
     await page.setViewportSize({width:820,height:1100}); await checkTicks(); await snap('tablet');
     await page.setViewportSize({width:390,height:844}); await snap('compact');
     await page.setViewportSize({width:320,height:680}); await snap('narrow');
     await page.setViewportSize({width:1440,height:960});
     await page.getByRole('button',{name:'List',exact:true}).click(); await snap('list');
     await page.getByRole('button',{name:'Timeline',exact:true}).click();
     await page.getByRole('searchbox').fill('Zamalek');
     assert.equal(await page.getByRole('row').filter({hasText:'Karim Tarek'}).count(),1);
     await page.getByRole('searchbox').fill('');
     for(const [i,name] of ['records','planner','reports'].entries()){
       await page.getByRole('navigation').getByRole('button').nth(i+1).click();
       await page.locator('tbody:visible').first().waitFor();
       await snap(name);
     }
   }else{
     await page.getByTestId('email').waitFor(); await snap('login');
     await page.getByTestId('email').fill('employee@waqt.example.com');
     await page.getByTestId('password').fill(demoPassword);
     await page.getByTestId('auth-submit').click();
     await page.getByTestId('clock-out').waitFor();
     for(const width of [390,320,430]){
       await page.setViewportSize({width,height:width===320?680:844});
       for(const [i,name] of ['clock','shifts','history','profile'].entries()){
         await page.getByTestId('tab-'+i).click();
         await page.getByText(['Clock Out','Maadi','09:12','Send Test Reminder'][i],{exact:i!==2}).first().waitFor();
         await snap(name+width);
       }
       if(width===320){
         await page.getByRole('button',{name:'Switch to dark theme'}).first().click();
         await page.getByRole('button',{name:'AR',exact:true}).first().click();
         for(let i=0;i<4;i++){await page.getByTestId('tab-'+i).click(); await snap('rtl'+i);}
         await page.getByRole('button',{name:'EN',exact:true}).first().click();
       }
     }
   }
   assert.deepEqual(errors,[]);
 }
});

