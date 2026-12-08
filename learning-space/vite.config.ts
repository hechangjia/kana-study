import {defineConfig} from 'vite';
import {practicePage} from './scripts/practice-page.mjs';
export default defineConfig({base:'./',build:{outDir:'dist',emptyOutDir:true},plugins:[{
 name:'local-kana-entry',
 configureServer(server){server.middlewares.use(async(req,res,next)=>{if(req.url?.split('?')[0]!=='/kana.html')return next();try{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(await practicePage(true))}catch(e){next(e)}})},
 async generateBundle(){this.emitFile({type:'asset',fileName:'kana.html',source:await practicePage()})}
}]});
