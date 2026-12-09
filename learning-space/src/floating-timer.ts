// Presentation only: the opener owns timestamps, reconciliation, and all persistence.
type PiPHost = Window & {documentPictureInPicture?:{requestWindow(options:{width:number;height:number}):Promise<Window>}};
const api=()=>(window as PiPHost).documentPictureInPicture;
export const supportsFloatingTimer=()=>window.isSecureContext && window.top===window && typeof api()?.requestWindow==='function';
let view:{win:Window;face:HTMLElement;caption:HTMLElement}|undefined, opening=false;
export async function toggleFloatingTimer(){
  if(opening)return;
  if(view&&!view.win.closed){view.win.close();return}
  const host=api();if(!host)throw Error('Unavailable');
  opening=true;let win:Window|undefined;
  try{
    win=await host.requestWindow({width:300,height:150});
    const doc=win.document,style=doc.createElement('style');
    style.textContent=`:root{color-scheme:light;background:#fffefa;color:#222f2c;font:1rem system-ui,sans-serif}:root[data-theme=dark]{color-scheme:dark;background:#202824;color:#e8eee8}body{margin:0;min-height:100vh;display:grid;align-content:center;justify-items:center;gap:.2rem;text-align:center}strong{font-size:clamp(2rem,min(18vw,48vh),5rem);font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}small{padding:0 .5rem}`;
    const face=doc.createElement('strong'),caption=doc.createElement('small');face.setAttribute('role','timer');doc.head.append(style);doc.body.append(face,caption);view={win,face,caption};
    win.addEventListener('pagehide',()=>{if(view?.win===win)view=undefined},{once:true});
  }catch(e){win?.close();throw e}finally{opening=false}
}
export function paintFloatingTimer(time:string,status:string,label:string,lang:string){
  if(!view||view.win.closed)return;
  const {win,face,caption}=view,doc=win.document;
  if(face.textContent!==time)face.textContent=time;if(caption.textContent!==status)caption.textContent=status;
  if(doc.title!==label){doc.title=label;face.setAttribute('aria-label',label)}
  if(doc.documentElement.lang!==lang)doc.documentElement.lang=lang;
  const theme=document.documentElement.dataset.theme||'light';if(doc.documentElement.dataset.theme!==theme)doc.documentElement.dataset.theme=theme;
}
export const floatingIsOpen=()=>!!view&&!view.win.closed;
