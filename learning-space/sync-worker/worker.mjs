// One private workspace per deployment. No open registration. Secret set by the operator, never shipped with Pages.
const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
export default {async fetch(req,env){
 const origin=req.headers.get('Origin'),headers={'Cache-Control':'no-store','Vary':'Origin','Content-Type':'application/json'};
 const reply=(code,data)=>new Response(data===undefined?null:JSON.stringify(data),{status:code,headers});
 if(new URL(req.url).pathname!=='/v1/workspace')return reply(404);
 if(origin&&origin!==env.APP_ORIGIN)return reply(403);
 if(origin)headers['Access-Control-Allow-Origin']=origin;
 if(req.method==='OPTIONS'){headers['Access-Control-Allow-Headers']='Authorization,Content-Type,If-Match';headers['Access-Control-Allow-Methods']='GET,PUT,OPTIONS';return reply(204)}
 if(!env.SYNC_TOKEN||env.SYNC_TOKEN.length<32)return reply(503);
 const a=req.headers.get('Authorization')||'';
 const eq=crypto.subtle.timingSafeEqual(await digest(a),await digest('Bearer '+env.SYNC_TOKEN));if(!eq)return reply(401);
 if(req.method==='GET'){const row=await env.DB.prepare('SELECT rev,body FROM workspace WHERE id=1').first();return reply(200,row||{rev:0,body:null})}
 if(req.method!=='PUT')return reply(405);
 const v=req.headers.get('If-Match');if(!v||!/^\d{1,15}$/.test(v))return reply(428);
 const reader=req.body?.getReader();if(!reader)return reply(400);const chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;if((size+=value.byteLength)>1500000){await reader.cancel();return reply(413)}chunks.push(value)}
 const body=await new Blob(chunks).text();try{const state=JSON.parse(body);if(state.version!==3||state.active!==null||!Array.isArray(state.sessions)||!Array.isArray(state.journal))return reply(422)}catch{return reply(422)}
 const stmt=Number(v)===0?env.DB.prepare('INSERT OR IGNORE INTO workspace(id,rev,body) VALUES(1,1,?)').bind(body):env.DB.prepare('UPDATE workspace SET body=?,rev=rev+1 WHERE id=1 AND rev=?').bind(body,Number(v));
 const r=await stmt.run();return r.meta.changes===1?reply(200,{rev:Number(v)+1}):reply(409);
}};
