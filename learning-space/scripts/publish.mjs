import {cp,access} from 'node:fs/promises';
await access(new URL('../dist/sw.js',import.meta.url));await cp(new URL('../dist/',import.meta.url),new URL('../../space/',import.meta.url),{recursive:true});
