import {fixture} from './fixture';
if(process.env.NODE_ENV!=='test')throw new Error('The fixture server is for tests only');
const {app}=fixture();
app.listen({port:3000,host:'127.0.0.1'}).catch(e=>{console.error(e.message);process.exitCode=1});
