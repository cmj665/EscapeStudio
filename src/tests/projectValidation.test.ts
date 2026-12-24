import {expect,it} from 'vitest';
import {createProject} from '../domain/projects';
import {validateProject} from '../domain/projectValidation';
import {analyzeReachability} from '../domain/reachability';
import {makeRoom} from '../domain/scene';

it('normal example reachable and unchanged',()=>{
 const p=createProject(true),before=structuredClone(p),result=validateProject(p);

 expect(result.reachability.status).toBe('reachable');
 expect(result.issues.filter(i=>i.severity==='ERROR')).toEqual([]);
 expect(p).toEqual(before);
});
it('identifies invalid references, container cycles and isolated rooms',()=>{
 const p=createProject(true),room=makeRoom(p.id);p.rooms.push(room);
 p.props[0].parentId=p.props[1].id;p.props[1].parentId=p.props[0].id;
 p.props[2].roomId='missing';p.props[3].assetId='missing';
 p.puzzles[0].effects!.push({type:'GrantItem',targetId:'missing'});
 const result=validateProject(p);for(const rule of ['hierarchy','room-ref','asset','effect-reference','isolated'])expect(result.issues.some(i=>i.rule===rule)).toBe(true);
});
it('self locked key prevents goal but alternative reward makes key available',()=>{
 const p=createProject(true),keyPuzzle=p.puzzles.find(q=>q.answerConfig.type==='key')!;
 if(keyPuzzle.answerConfig.type!=='key')throw Error();
 const keyId=keyPuzzle.answerConfig.keyId;const key=p.props.find(x=>x.id===keyId)!;
 key.parentId=keyPuzzle.propId;key.placementType='inside';
 const result=validateProject(p);expect(result.issues.some(i=>i.title==='钥匙自锁')).toBe(true);
 const first=p.puzzles.find(q=>q.answerConfig.type==='number')!;
 first.effects!.push({type:'GrantItem',targetId:key.id});
 expect(analyzeReachability(p).items).toContain(key.id);
 expect(validateProject(p).issues.some(i=>i.title==='钥匙自锁')).toBe(false);
});

it('closed prerequisite cycle is unreachable, with a start alternative it is reachable',()=>{
 const p=createProject(true),a=p.nodes.find(n=>n.entityId===p.puzzles[0].id)!,b=p.nodes.find(n=>n.entityId===p.puzzles[1].id)!,start=p.nodes.find(n=>n.type==='start')!;
 p.edges.push({id:'cycle-a',source:a.id,target:b.id,kind:'prerequisite'},{id:'cycle-b',source:b.id,target:a.id,kind:'prerequisite'},{id:'goal-requires-a',source:a.id,target:p.nodes.find(n=>n.entityId===p.puzzles.at(-1)!.id)!.id,kind:'prerequisite'});
 expect(analyzeReachability(p).status).toBe('unreachable');
 a.gate='ANY';p.edges.push({id:'alternative',source:start.id,target:a.id,kind:'prerequisite'});
 expect(analyzeReachability(p).status).toBe('reachable');
});
it('hints and optional props do not prevent goal, dynamic resets and consumption are warnings',()=>{
 const p=createProject(true);
 p.edges.push({id:'hint',source:p.nodes.at(-1)!.id,target:p.nodes.find(n=>n.type==='puzzle')!.id,kind:'hint'});
 p.props.find(x=>x.assetId==='button')!.reset={mode:'auto',delayMs:500};
 const r=validateProject(p);
 expect(r.reachability.status).toBe('reachable');
 expect(r.issues.some(i=>i.rule==='reset-risk'&&i.severity==='WARNING')).toBe(true);
 expect(r.issues.some(i=>i.rule==='dynamic-risk')).toBe(true);
});
it('missing goals and invalid A/B configurations are reported',()=>{
 const p=createProject(true);p.nodes=p.nodes.filter(n=>n.type!=='end');
 p.puzzles.forEach(q=>q.effects=q.effects?.filter(e=>e.type!=='CompleteGame'));
 p.props.find(x=>x.assetId==='passage')!.reveal!.target={position:{x:0,y:0,z:0},yaw:0};
 const r=validateProject(p);
 expect(r.issues.some(i=>i.rule==='goal')).toBe(true);
 expect(r.issues.some(i=>i.rule==='hidden-pose')).toBe(true);
});

it('explicit PuzzleSolved conditions detect cycles and Any fallback escapes them',()=>{
 const p=createProject(true),a=p.puzzles[0],b=p.puzzles[1];
 a.conditions={type:'PuzzleSolved',targetId:b.id};b.conditions={type:'PuzzleSolved',targetId:a.id};
 expect(validateProject(p).issues.some(i=>i.rule==='blocked-cycle'&&i.puzzleId===a.id)).toBe(true);
 a.conditions={type:'Any',children:[a.conditions,{type:'RoomVisited',targetId:p.entryRoomId!}]};
 expect(validateProject(p).issues.some(i=>i.rule==='blocked-cycle')).toBe(false);
});
it('budget exhaustion reports unknown rather than an unreachable proof',()=>{
 const p=createProject(true);
 expect(analyzeReachability(p,1).status).toBe('unknown');
});
