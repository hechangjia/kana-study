import type {JournalEntry} from './model';
import {journalFile,readNote} from './note-format';
type Handle={name:string;getFile():Promise<File>;createWritable():Promise<{write(s:string):Promise<void>;close():Promise<void>}>};
export function noteBridge(current:()=>JournalEntry,apply:(note:JournalEntry,prior:JournalEntry)=>void){
 const pane=document.createElement('details');pane.innerHTML='<summary>与笔记库交换 Markdown</summary><p>选中一天，再读取一份 .md。只读写你选的文件，不扫描笔记库。可用浏览器还支持写回同一文件。</p>';
 const picker=document.createElement('input');picker.type='file';picker.accept='.md,.markdown,text/markdown';picker.hidden=true;
 const status=document.createElement('p');status.setAttribute('role','status');let file:Handle|null=null,baseline='',boundDay='';
 function button(label:string,fn:()=>Promise<void>){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){if((e as Error).name!=='AbortError')status.textContent=String(e)}};pane.append(b);return b}
 async function accept(f:File,prior:JournalEntry,h:Handle|null){if(f.size>1024*1024)throw Error('文件超过 1 MiB');const raw=await f.text(),note=readNote(raw,prior.day);if(!confirm(`读取 ${f.name} 到 ${prior.day}？将替换此日的编辑内容。`))return;apply(note,prior);file=h;baseline=raw;boundDay=prior.day;save.hidden=!file;status.textContent='已读入：'+f.name}
 let prior:JournalEntry;button('导入 .md',async()=>{prior=current();picker.click()});picker.onchange=async()=>{const f=picker.files?.[0];picker.value='';if(f)try{await accept(f,prior,null)}catch(e){status.textContent=String(e)}};
 const api=window as unknown as {showOpenFilePicker?:(opts:unknown)=>Promise<Handle[]>};
 if(api.showOpenFilePicker)button('关联本地 .md',async()=>{const p=current();const [h]=await api.showOpenFilePicker!({types:[{description:'Markdown',accept:{'text/markdown':['.md','.markdown']}}]});await accept(await h.getFile(),p,h)});
 const save=button('写回关联文件',async()=>{const note=current();if(!file||boundDay!==note.day)throw Error('请先返回关联日期或重新选择文件');if(!confirm('写回 '+file.name+'？'))return;const h=file,f=await h.getFile();if(await f.text()!==baseline)throw Error('文件已在外部修改，未覆盖。请重新关联并核对版本。');const body=journalFile(note),out=await h.createWritable();await out.write(body);await out.close();baseline=body;status.textContent='已写回：'+h.name});save.hidden=true;pane.append(picker,status);return pane;
}
