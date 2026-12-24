import type {Condition, Effect, Project, Puzzle, Prop} from './types';
import {initialRun, conditionMet} from './puzzleEngine';
import {objectCapabilities} from './interactionCapabilities';
import {connectionKinds} from './map';

export interface Reachability {
  status: 'reachable' | 'unreachable' | 'unknown';
  rooms: string[];
  items: string[];
  puzzles: string[];
  activated: string[];
  nodes: string[];
  evidence: Record<string,string>;
  risks: string[];
  rounds: number;
}

/** Monotone relaxation: retain positive facts, ignore destructive effects and geometry.
 * A missing fact at a fixed point is stronger evidence than a reachable fact.
 */
export function analyzeReachability(project: Project, budget = 200): Reachability {
  const state = initialRun(project);
  const evidence: Record<string,string> = {};
  const risks = new Set<string>();
  const stories = new Set<string>();
  let changed = false;
  const add = (list: string[], id: string, why: string) => {
    if (!list.includes(id)) { list.push(id); evidence[id] ??= why; changed = true; }
  };
  const meets = (condition?: Condition): boolean => {
    if (!condition) return true;
    if (condition.type === 'All') return condition.children.every(meets);
    if (condition.type === 'Any') return condition.children.some(meets);
    if (condition.type === 'StoryReached') return stories.has(condition.targetId);
    return conditionMet(condition,state);
  };
  const effects = (list: Effect[], why: string) => {
    for (const effect of list) {
      if (effect.type === 'CompleteGame') {
        if (!state.completed) { state.completed = true; changed = true; evidence.goal = why; }
        continue;
      }
      if (!('targetId' in effect)) continue;
      const id = effect.targetId;
      switch(effect.type) {
        case 'UnlockObject': case 'UnlockPassage': add(state.unlockedIds,id,why); break;
        case 'OpenObject': add(state.openedIds,id,why); break;
        case 'RevealObject':
          if (state.hiddenOverrides[id] !== false) { state.hiddenOverrides[id] = false; changed = true; }
          if (project.props.find(p=>p.id===id)?.reveal?.afterReveal==='open') add(state.openedIds,id,why);
          break;
        case 'GrantItem': add(state.inventoryIds,id,why); break;
        case 'ActivateMechanism': add(state.activatedIds,id,why); break;
        case 'UnlockRoom': add(state.unlockedRoomIds,id,why); break;
        case 'AdvanceStory': if (!stories.has(id)) { stories.add(id); changed = true; } break;
        case 'MoveObject': risks.add('家具及面板运动的真实空间安全性需要玩家测试'); break;
        default: risks.add('存在消耗或可逆状态，分析保留历史可获得事实');
      }
    }
  };
  const accessible = new Set<string>();
  const unsafeHierarchy = (prop: Prop) => {
    const seen = new Set([prop.id]);
    let parent = prop.parentId;
    while (parent) {
      if (seen.has(parent)) return true;
      seen.add(parent);
      const p = project.props.find(x=>x.id===parent);
      if (!p) return true;
      parent = p.parentId;
    }
    return false;
  };
  const safeProps = project.props.filter(p=>!unsafeHierarchy(p));
  const prerequisites = (q: Puzzle) => {
    const node = project.nodes.find(n=>n.type==='puzzle'&&n.entityId===q.id);
    const incoming = project.edges.filter(e=>e.target===node?.id&&e.kind==='prerequisite');
    return !incoming.length || (node?.gate==='ANY'
      ? incoming.some(e=>state.completedNodeIds.includes(e.source))
      : incoming.every(e=>state.completedNodeIds.includes(e.source)));
  };
  let rounds = 0;
  do {
    changed = false;
    rounds++;
    for (const room of [...state.visitedRoomIds]) {
      state.currentRoomId = room;
      for (const prop of safeProps.filter(p=>p.roomId===room&&p.visible!==false)) {
        const capabilities = objectCapabilities(project,state,prop).filter(c=>c.enabled);
        if (!capabilities.length) continue;
        accessible.add(prop.id);
        const why = '可接触 '+prop.name;
        for (const capability of capabilities) switch(capability.action) {
          case 'PickUpItem': add(state.inventoryIds,prop.id,why); add(state.discoveredIds,prop.id,why); break;
          case 'ReadClue': add(state.readIds,prop.id,why); break;
          case 'ActivateMechanism': add(state.activatedIds,prop.id,why); break;
          case 'OpenContainer':
            add(state.openedIds,prop.id,why);
            project.props.filter(p=>p.parentId===prop.id).forEach(p=>add(state.discoveredIds,p.id,why));
            break;
          case 'Interact':
            add(state.discoveredIds,prop.id,why);
            if(prop.coveredPropId) add(state.discoveredIds,prop.coveredPropId,why);
            project.props.filter(p=>p.parentId===prop.id&&p.placementType==='behind').forEach(p=>add(state.discoveredIds,p.id,why));
            break;
        }
        for (const node of project.nodes.filter(n=>['interaction','explore'].includes(n.type)&&n.entityId===prop.id)) add(state.completedNodeIds,node.id,why);
      }
    }
    for (const q of project.puzzles) {
      if (state.solvedIds.includes(q.id)||!meets(q.conditions)||!prerequisites(q)) continue;
      const cfg = q.answerConfig;
      if (q.propId && !accessible.has(q.propId) && cfg.type!=='mechanism' && cfg.type!=='sequence' && cfg.type!=='items') continue;
      let ready = false;
      switch(cfg.type) {
        case 'number': case 'text': ready = !!cfg.answer && (!q.propId ? state.visitedRoomIds.includes(q.roomId):accessible.has(q.propId)); break;
        case 'key': ready = !!q.propId && accessible.has(q.propId)&&state.inventoryIds.includes(cfg.keyId); if(cfg.consume) risks.add('消耗性钥匙可能影响后续条件'); break;
        case 'items': ready = cfg.itemIds.length>0&&cfg.itemIds.every(id=>state.inventoryIds.includes(id)); if(cfg.consume) risks.add('组合材料消耗可能影响后续条件'); break;
        case 'sequence': ready = cfg.sequence.length>0&&(cfg.presentation==='cards'
          ? !!q.propId&&accessible.has(q.propId)&&cfg.sequence.every(id=>safeProps.some(p=>p.id===id&&p.parentId===q.propId))
          : cfg.sequence.every(id=>state.activatedIds.includes(id))); break;
        case 'mechanism': ready = cfg.mechanismIds.length>0&&(cfg.mode==='ALL'?cfg.mechanismIds.every(id=>state.activatedIds.includes(id)):cfg.mechanismIds.some(id=>state.activatedIds.includes(id))); break;
      }
      if (!ready) continue;
      add(state.solvedIds,q.id,'满足 '+q.name);
      const node = project.nodes.find(n=>n.type==='puzzle'&&n.entityId===q.id);
      if (node) add(state.completedNodeIds,node.id,q.name);
      effects(q.effects?.length?q.effects:q.rewards.map(r=>({type:r.type==='item'?'GrantItem':r.type==='room'?'UnlockRoom':'AdvanceStory',targetId:r.targetId})),q.name);
    }
    for (const node of project.nodes) {
      if (state.completedNodeIds.includes(node.id)||['start','puzzle','interaction','explore'].includes(node.type)||!meets(node.condition)) continue;
      const incoming = project.edges.filter(e=>e.target===node.id&&e.kind==='trigger');
      if (!incoming.length || !(node.gate==='ANY'?incoming.some(e=>state.completedNodeIds.includes(e.source)):incoming.every(e=>state.completedNodeIds.includes(e.source)))) continue;
      add(state.completedNodeIds,node.id,'触发关系 '+incoming.map(e=>e.source).join(' / '));
      effects(node.effects??[],'节点 '+node.id);
      if(node.type==='end') {state.completed=true; evidence.goal='结束节点 '+node.id;}
    }
    for (const link of safeProps.filter(p=>p.targetRoomId&&connectionKinds.includes(p.assetId as typeof connectionKinds[number]))) {
      const target = link.targetRoomId!;
      const free = !project.puzzles.some(q=>q.propId===link.id)&&!['locked','锁定'].includes(link.initialState??'');
      if (link.visible===false || ((state.hiddenOverrides[link.id]??link.hidden)&&!state.discoveredIds.includes(link.id))||!state.openedIds.includes(link.id)) continue;
      if(state.visitedRoomIds.includes(link.roomId)&&(free||state.unlockedRoomIds.includes(target))) add(state.visitedRoomIds,target,'经过 '+link.name);
      if(link.bidirectional!==false&&state.visitedRoomIds.includes(target)&&(free||state.unlockedRoomIds.includes(link.roomId))) add(state.visitedRoomIds,link.roomId,'返回 '+link.name);
    }
  } while(changed && rounds<budget);
  if(project.props.some(p=>p.reset&&p.reset.mode!=='once')) risks.add('复位时机与防困条件依赖实际玩家路径');
  if(project.props.some(p=>p.motion||p.reveal)) risks.add('动态姿态与碰撞需要真实 WebGL 验证');
  const unknown = changed || project.props.some(p=>p.reset&&p.reset.mode!=='once'||p.motion?.reversible);
  return {status:state.completed?'reachable':unknown?'unknown':'unreachable', rooms:[...state.visitedRoomIds],items:state.inventoryIds,puzzles:state.solvedIds,activated:state.activatedIds,nodes:state.completedNodeIds,evidence,risks:[...risks],rounds};
}
