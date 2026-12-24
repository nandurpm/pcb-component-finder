import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { demoProject } from './demo.mjs';
import { reportHtml } from './report.mjs';

const fullViewportCss = '<style id="render-full-viewport">html,body{width:100%;min-height:100%;margin:0}body{min-height:100vh}main,.wrap,.app,.container{max-width:none;box-sizing:border-box}@media(max-width:640px){body{min-width:0;overflow-x:hidden}}</style>';
export function demoResponse(method, pathname) {
  if (method !== 'GET' && method !== 'HEAD') return {status:405,type:'text/plain',body:'Method not allowed'};
  if (pathname === '/' || pathname === '/pcb-component-finder.html') return {status:200,type:'text/html; charset=utf-8',body:reportHtml(demoProject,{demoOnly:true}).replace('</head>',`${fullViewportCss}</head>`)};
  if (pathname === '/pcb-demo-project.json') return {status:200,type:'application/json; charset=utf-8',body:JSON.stringify(demoProject,null,2)+'\n'};
  return {status:404,type:'text/plain',body:'Report asset not found'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4080),host=process.env.RENDER==='true'?'0.0.0.0':'127.0.0.1';
  createServer((request,response)=>{
    const result=demoResponse(request.method,new URL(request.url||'/','http://localhost').pathname);
    response.writeHead(result.status,{'Content-Type':result.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(result.status===405?{Allow:'GET, HEAD'}:{})});
    response.end(request.method==='HEAD'?undefined:result.body);
  }).listen(port,host,()=>console.log(JSON.stringify({port,mode:'synthetic-demo-report-host'})));
}
