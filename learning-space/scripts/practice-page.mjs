import {readFile} from 'node:fs/promises';
// A separate entry in the existing PWA scope. Build from the original drill, not a fork.
export async function practicePage(dev=false){
 const root=new URL('../../',import.meta.url),get=name=>readFile(new URL(name,root),'utf8');
 let html=await get('drill.html');
 for(const m of [...html.matchAll(/<link rel="stylesheet" href="([\w.-]+)(?:\?[^"]*)?">/g)]){
  const css=await get(m[1]);html=html.replace(m[0],()=>`<style>${css}</style>`);
 }
 const scripts=[];
 for(const m of [...html.matchAll(/<script src="([\w.-]+)(?:\?[^"]*)?" defer><\/script>/g)]){
  let js=await get(m[1]);
  if(m[1]==='data.js'){
   const {characters}=JSON.parse(js.trim().replace(/^window\.KANA_DATA = /,'').replace(/;$/,''));
   const fields=['char','hira','romaji','displayRomaji','script','group','row','col','rowLabel','id','gif','audio','audioCredit','audioAlternative','audioAlternativeProvider','audioAlternativeCredit','audioReading'];
   const compact=characters.map(item=>Object.fromEntries(fields.filter(k=>item[k]!==undefined).map(k=>[k,item[k]])));
   js='window.KANA_DATA='+JSON.stringify({characters:compact})+';';
  }
  scripts.push(`<script>${js.replace(/<\/script/gi,'<\\/script')}</script>`);html=html.replace(m[0],'');
 }
 // The packaged page keeps its own fragment navigation and local task return address.
 html=html.replace(/href="(index\.html|sources\.html|favicon\.svg)"/g,(_,f)=>`href="${dev?'https://kana.662613.xyz/':'../'}${f}"`).replaceAll('href="drill.html"','href="kana.html"').replaceAll('href="space/"','href="./"');
 scripts.splice(1,0,`<script>for(const k of window.KANA_DATA.characters)for(const field of ['gif','audio','audioAlternative'])if(k[field])k[field]=${JSON.stringify(dev?'https://kana.662613.xyz/':'../')}+k[field];</script>`);
 html=html.replace('只附回本轮题数，不增加时长。','只附回本轮题数，不增加时长。离线可认读；可在学习空间设置中下载发音和笔顺。');
 return html.replace(/^[\t ]+(?=\r?$)/gm,'').replace('</body>',()=>scripts.join('\n')+'</body>');
}
