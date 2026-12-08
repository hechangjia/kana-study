import type {State} from './model.ts';
export const words=(s:State)=>(zh:string,en:string,ja:string)=>({zh,en,ja})[s.prefs.lang];
export function timeText(s:State,ms:number){
  const l=words(s);
  if(ms>0 && ms<60000)return `${Math.max(1,Math.round(ms/1000))}${l(' 秒',' s','秒')}`;
  const n=Math.floor(ms/60000), h=Math.floor(n/60);
  return (h?h+l(' 小时',' h','時間'):'')+(!h||n%60?(h?l(' ',' ',''):'')+n%60+l(' 分钟',' min','分'):'');
}
