import type {State} from './model';
// Export real completed intervals, not a solid block spanning a pause. UID is stable on re-export.
const escape=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
const stamp=(n:number)=>new Date(n).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
const encoder=new TextEncoder();function fold(s:string){let line='',len=0,out='';for(const ch of s){const bytes=encoder.encode(ch).length;if(len+bytes>75){out+=line+'\r\n';line=' ';len=1}line+=ch;len+=bytes}return out+line}
export function calendar(s:State,now=Date.now()){const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Learning Space//Study sessions//EN','CALSCALE:GREGORIAN'];for(const r of s.sessions)r.intervals.forEach(([a,b],i)=>{if(stamp(a)===stamp(b))return;rows.push('BEGIN:VEVENT','UID:'+encodeURIComponent(r.id)+'.'+i+'@learning-space','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(a),'DTEND:'+stamp(b),'SUMMARY:'+escape(r.name),'END:VEVENT')});rows.push('END:VCALENDAR');return rows.map(fold).join('\r\n')+'\r\n'}
