import type {Prop} from './types';
import type {RunState} from './puzzleEngine';
import {eased} from './motion';
export function revealProgress(prop:Prop,state:RunState,now=Date.now()){
 if((state.hiddenOverrides[prop.id]??prop.hidden)&&!state.discoveredIds.includes(prop.id))return 0;
 if(state.revealAmounts?.[prop.id]!==undefined)return state.revealAmounts[prop.id];
 const start=state.revealStarted?.[prop.id];
 const clock=state.actionClock??now;
 return start!==undefined&&prop.reveal?eased((clock-start)/Math.max(100,prop.reveal.durationMs),prop.reveal.easing):1;
}
