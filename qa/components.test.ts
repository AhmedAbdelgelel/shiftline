import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {fixture,demoPassword} from '../backend/tests/fixture';
import {cairoDate,cairoInstant} from '../shared/client';

const root=resolve(__dirname,'..');
const dashboard=resolve(root,'dashboard');
const adapter=resolve(root,'qa','native-test-adapter.tsx');
const employee='employee@waqt.example.com',manager='manager@waqt.example.com';
async function wait<T>(fn:()=>T|undefined|null|false):Promise<T>{
 let error:unknown;
 for(let i=0;i<250;i++){
   try{const value=fn();if(value)return value}catch(e){error=e}
   await new Promise(r=>setTimeout(r,12));
 }
 throw new Error('UI state did not appear',error?{cause:error}:undefined);
}
function exact(doc:Document,label:string){return [...doc.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent?.trim()===label)}
test('real dashboard and Expo component trees drive one Fastify employee-to-manager journey',async t=>{
 const server=fixture(cairoInstant(cairoDate(),'09:12'));
 t.after(()=>server.app.close());
 const mobileBundle=await build({
   entryPoints:[resolve(root,'qa','mount-mobile.tsx')],bundle:true,write:false,format:'iife',jsx:'automatic',
   tsconfigRaw:{compilerOptions:{jsx:'react-jsx'}},
   nodePaths:[resolve(root,'node_modules'),resolve(dashboard,'node_modules'),resolve(root,'mobile','node_modules')],
   alias:{
     'react-native':adapter,
     'react-native-safe-area-context':adapter,
     'expo-secure-store':adapter,
     'react-native-svg':adapter,
     'expo-notifications':adapter,
     'expo-constants':adapter
   },
   define:{'process.env.EXPO_PUBLIC_API_URL':'"http://localhost:3000"','process.env.NODE_ENV':'"production"'}
 });
 const dashboardHtml=await readFile(resolve(dashboard,'dist','index.html'),'utf8');
 const src=dashboardHtml.match(/src="([^"]+\.js)"/)?.[1];
 assert.ok(src);
 const webBundle=await readFile(resolve(dashboard,'dist','.'+src),'utf8');
 let downloaded='';
 function mount(code:string){
   const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost:5173',runScripts:'outside-only',pretendToBeVisual:true});
   const w=dom.window;
   const cookies=new Map<string,string>();
   const applySetCookie=(raw:string|string[]|undefined)=>{
     const list=Array.isArray(raw)?raw:raw?[raw]:[];
     for(const item of list){
       const [pair,...attrs]=item.split(';').map(s=>s.trim());
       const idx=pair.indexOf('=');
       if(idx<=0)continue;
       const name=pair.slice(0,idx),val=pair.slice(idx+1);
       if(attrs.some(a=>/^Max-Age=0$/i.test(a))||!val)cookies.delete(name);
       else cookies.set(name,val);
     }
   };
   Object.assign(w,{fetch:async (url:string,opts?:RequestInit)=>{
     const u=new URL(url);
     const reqHeaders:Record<string,string>={...(opts?.headers as Record<string,string>),origin:'http://localhost:5173'};
     if(opts?.credentials==='include'&&cookies.size){
       reqHeaders.cookie=[...cookies.entries()].map(([k,v])=>`${k}=${v}`).join('; ');
     }
     const r=await server.app.inject({url:u.pathname+u.search,method:(opts?.method??'GET') as 'GET'|'POST'|'PATCH',headers:reqHeaders,payload:opts?.body as string|undefined});
     if(opts?.credentials==='include')applySetCookie(r.headers['set-cookie']);
     const resHeaders:Record<string,string>={};
     for(const [k,v] of Object.entries(r.headers))if(k!=='set-cookie'&&typeof v==='string')resHeaders[k]=v;
     return new Response(r.body,{status:r.statusCode,headers:resHeaders});
   }});
   w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
   w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};
   w.Blob=Blob as unknown as typeof w.Blob;
   w.URL.createObjectURL=(blob)=>{void blob.arrayBuffer().then(bytes=>{downloaded=new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes)});return 'blob:http://localhost/dummy'};
   w.URL.revokeObjectURL=()=>{};
   w.HTMLAnchorElement.prototype.click=function(){};
   w.eval(code);
   t.after(()=>w.close());
   function fill(node:HTMLInputElement,v:string){
     const proto=Object.getPrototypeOf(node);
     Object.getOwnPropertyDescriptor(proto,'value')!.set!.call(node,v);
     node.dispatchEvent(new w.Event('input',{bubbles:true}));
     node.dispatchEvent(new w.Event('change',{bubbles:true}));
   }
   const doc=w.document;
   return {doc,fill,tap:async(l:string)=>{const b=await wait(()=>{const b=exact(doc,l);return b&&!b.disabled?b:null});b.click()},
     byId:async(id:string)=>wait(()=>doc.querySelector<HTMLElement>('[data-testid="'+id+'"]')),
     has:async(value:string)=>wait(()=>doc.body.textContent?.includes(value))};
 }
 const phone=mount(mobileBundle.outputFiles[0].text),web=mount(webBundle);
 phone.fill((await phone.byId('email')) as HTMLInputElement,employee);
 phone.fill((await phone.byId('password')) as HTMLInputElement,demoPassword);
 (await phone.byId('auth-submit')).click();
 await phone.tap('Clock In');await phone.has('Working');server.advance(65);
 await phone.tap('Start Break');await phone.has('On Break');server.advance(30);
 await phone.tap('End Break');await phone.has('Working');server.advance(45);
 await phone.tap('Clock Out');await phone.tap('Confirm Clock Out');
 await phone.has('Clocked out and submitted for review.');

 const form=await wait(()=>web.doc.querySelector('form'));
 web.fill(form.querySelector('[name=email]') as HTMLInputElement,employee);
 web.fill(form.querySelector('[name=password]') as HTMLInputElement,demoPassword);
 await web.tap('Sign In');await web.has('Manager access only');
 web.fill(form.querySelector('[name=email]') as HTMLInputElement,manager);
 await web.tap('Sign In');await web.has('Daily Attendance');
 const row=await wait(()=>[...web.doc.querySelectorAll('tr')].find(r=>r.textContent?.includes('Ahmed Mohamed')&&r.textContent?.includes('Pending Review')));
 row.querySelector('button')!.click();
 await web.has('Entry Details');
 await web.tap('Approve Entry');await web.has('Entry approved');
 (await phone.byId('tab-2')).click();await phone.has('Approved');
 const reportLink=await wait(()=>[...web.doc.querySelectorAll('nav button')].find(b=>b.textContent?.includes('Reports')));
 (reportLink as HTMLButtonElement).click();await web.tap('Export CSV');
 await wait(()=>downloaded.includes('Ahmed Mohamed'));
 assert.match(downloaded,/Worked \(H:MM\)/);
 assert.ok(downloaded.includes(',1:50,1.83,'),downloaded);
 assert.equal(server.exports[0],downloaded);
});
