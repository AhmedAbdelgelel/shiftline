// Generate a self-contained preview from the current mobile screens, without reading .env.
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const out=path.join(__dirname,'test-results','snack');
fs.mkdirSync(out,{recursive:true});
const source=fs.readFileSync(path.resolve(__dirname,'../mobile/App.tsx'),'utf8')
 .replace("const [email, setEmail] = useState('')","const [email, setEmail] = useState('employee@waqt.example.com')")
 .replace("const [password, setPassword] = useState('')","const [password, setPassword] = useState('Preview123!')")
 .replaceAll(', fetch,',', previewFetch,')
 .replace('const API = resolveApiBase();',"const API = 'https://preview.invalid';");
const build=esbuild.buildSync({
 stdin:{contents:"import {previewFetch} from '../qa/snack-transport';\n"+source,loader:'tsx',resolveDir:path.resolve(__dirname,'../mobile')},
 bundle:true,packages:'external',write:false,format:'esm',jsx:'transform',target:'es2020',
 tsconfigRaw:{compilerOptions:{jsx:'react'}},
 define:{'process.env.EXPO_PUBLIC_SUPABASE_URL':'undefined','process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY':'undefined'},
 minifyIdentifiers:true,minifySyntax:true,legalComments:'none'
});
const code=build.outputFiles[0].text;
fs.writeFileSync(path.join(out,'App.js'),'// Shiftline UI preview with local demo data. No real sign-in.\n'+code);
console.log('Preview bytes',code.length);
if(process.argv.includes('--serve')){
 require('node:http').createServer((req,res)=>{
   if(req.url!=='/'){res.writeHead(404);return res.end();}
   res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
   res.end(fs.readFileSync(path.join(out,'App.js')));
 }).listen(47821,'127.0.0.1',()=>console.log('Preview source on http://127.0.0.1:47821/'));
}
