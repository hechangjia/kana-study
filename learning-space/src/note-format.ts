import type {JournalEntry} from './model';
// Optional front matter: use a JSON array (also valid YAML) to preserve spaces in tags.
export function journalFile(e:JournalEntry){return `---\nlearning-space: journal-v1\ndate: ${e.day}\ntags: ${JSON.stringify(e.tags)}\n---\n${e.body}`}
export function readNote(text:string,day:string):JournalEntry{
 text=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');if(text.length>1024*1024)throw Error('文件超过 1 MiB');
 const m=/^---\nlearning-space: journal-v1\ndate: (\d{4}-\d\d-\d\d)\ntags: (.*)\n---\n/.exec(text);
 if(!m&&text.startsWith('---\nlearning-space:'))throw Error('文件头无效');
 const tags=m?JSON.parse(m[2]):[];if(m&&m[1]!==day)throw Error('文件日期不同，请先切换到 '+m[1]);
 if(!Array.isArray(tags)||tags.length>40||tags.some(t=>typeof t!=='string'||!t.trim()||t.length>100)||new Set(tags).size!==tags.length)throw Error('标签无效');
 return {day,tags,body:m?text.slice(m[0].length):text};
}
