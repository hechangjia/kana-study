import type {Context,Task} from './model';
import {attachPractice, validId,validScore} from './practice-data';
import {words} from './library-controls';
const key=(id:string)=>'learning-space.practice.'+id;
export function openPractice(t:Task){
 const id=crypto.randomUUID();
 sessionStorage.setItem(key(id),JSON.stringify({target:{id:t.id,planId:t.planId,day:t.day},name:t.name}));
 const url=new URL('./kana.html',location.href);url.hash='practice='+id;location.assign(url);
}
// Only a same-tab ticket created by a task can carry a result. No task names or scores in URLs.
let busy=false;
export async function receivePractice(ctx:Context){
 const id=location.hash.slice('#practice='.length);if(!location.hash.startsWith('#practice=')||!validId(id)||busy)return;
 const w=words(ctx),status=document.querySelector<HTMLElement>('#practice-receipt')!;status.dataset.noI18n='';status.hidden=false;
 function finish(message:string){history.replaceState(null,'','#today');status.replaceChildren(document.createTextNode(message));try{sessionStorage.removeItem(key(id))}catch{/* already committed */}}
 busy=true;
 try{
  const raw=sessionStorage.getItem(key(id));if(!raw){finish(w('No pending practice result in this tab.','此标签页没有待保存的成绩。','このタブに未保存の結果はありません。'));return}
  const ticket=JSON.parse(raw);if(!ticket.target||!validScore(ticket.result)||!Number.isSafeInteger(ticket.at))throw Error('练习结果不完整。');
  await ctx.mutate(s=>{attachPractice(s,ticket.target,id,ticket.result,ticket.at)});
  finish(w('Result saved to ','成绩已附回「','結果を保存：')+ticket.name+w('. Study time unchanged.','」。学习时长不变。','。学習時間は変わりません。'));
 }catch(e){status.replaceChildren(document.createTextNode(String(e)+' '));const retry=document.createElement('button'),cancel=document.createElement('button');retry.textContent=w('Retry','重试','再試行');cancel.textContent=w('Discard result','放弃本次成绩','結果を破棄');retry.onclick=()=>void receivePractice(ctx);cancel.onclick=()=>finish(w('Result discarded.','已放弃本次成绩。','結果を破棄しました。'));status.append(retry,cancel)}finally{busy=false}
}
