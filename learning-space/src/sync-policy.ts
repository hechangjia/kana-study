// Base is the last identical state acknowledged by both devices. Missing remote after pairing is not an empty vault.
export function direction(base:string|null,local:string,remote:string|null){
 if(remote===local)return 'equal';
 if(remote===null)return base===null?'push':'conflict';
 if(base===null)return 'conflict';
 return remote===base?'push':local===base?'pull':'conflict';
}
