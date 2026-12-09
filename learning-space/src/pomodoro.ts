import type {State} from './model.ts';
// The saved round is the source of truth. Rest has a timestamp, never a learning interval.
export function pendingRound(s:State){const r=s.sessions.at(-1);return !s.active && r?.restMinutes && !r.restClosed ? r : undefined}
export function startRest(s:State,id:string,now:number){const r=pendingRound(s);if(r?.id===id && r.restAt===undefined)r.restAt=now}
export function closeRound(s:State,id:string){const r=pendingRound(s);if(r?.id===id)r.restClosed=true}
