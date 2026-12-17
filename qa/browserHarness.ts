import {resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import type {fixture} from '../backend/tests/fixture';
const webOrigin='http://localhost:5173';
const launch=()=>chromium.launch({executablePath:process.env.WAQT_CHROMIUM,headless:true,args:['--disable-gpu','--disable-crash-reporter']});
type Fixture=ReturnType<typeof fixture>;
async function mount(page:Page,server:Fixture,dist:string){
 const pageErrors:string[]=[];
 const jar=new Map<string,{value:string;httpOnly:boolean}>();
 page.on('pageerror',e=>pageErrors.push(e.message));
 await page.route(webOrigin+'/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname==='/'||pathname==='/index.html')return route.fulfill({path:resolve(dist,'index.html'),contentType:'text/html; charset=utf-8'});
    if(/^\/(?:assets|_expo)\/(?:[\w.-]+\/)*[\w.-]+\.(?:js|css|png|woff2?)$/.test(pathname)){
      return route.fulfill({path:resolve(dist,'.'+pathname)});
    }
    return route.fulfill({status:404,body:''});
 });
 await page.route('http://localhost:3000/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   const reqHeaders:Record<string,string>={...req.headers()};
   if(jar.size&&req.method()!=='OPTIONS'){
     reqHeaders.cookie=[...jar.entries()].map(([k,v])=>`${k}=${v.value}`).join('; ');
   }
   const response=await server.app.inject({url:url.pathname+url.search,method:req.method() as 'GET'|'POST'|'PATCH'|'OPTIONS',headers:reqHeaders,payload:req.postData()??undefined});
   const setCookieRaw=response.headers['set-cookie'];
   const cookieLines=Array.isArray(setCookieRaw)?setCookieRaw:typeof setCookieRaw==='string'?[setCookieRaw]:[];
   for(const line of cookieLines){
     const [pair,...attrs]=line.split(';').map(part=>part.trim());
     const idx=pair.indexOf('=');
     if(idx<=0)continue;
     const name=pair.slice(0,idx),val=pair.slice(idx+1);
     const httpOnly=attrs.some(attr=>/^HttpOnly$/i.test(attr));
     if(attrs.some(attr=>/^Max-Age=0$/i.test(attr))||!val){
       jar.delete(name);
       await page.context().clearCookies({name});
     }else{
       jar.set(name,{value:val,httpOnly});
       await page.context().addCookies([{name,value:val,url:'http://localhost:3000/',httpOnly,sameSite:'Lax'}]);
     }
   }
   const responseHeaders:Record<string,string>={};
   for(const [k,v] of Object.entries(response.headers))if(k!=='set-cookie'&&typeof v==='string'&&k!=='content-length')responseHeaders[k]=v;
   await route.fulfill({status:response.statusCode,headers:responseHeaders,body:response.body});
 });
 await page.goto(webOrigin);
 return pageErrors;
}

export {webOrigin,launch,mount};
