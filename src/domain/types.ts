export type Id = string;
export interface Vector3 {
  x: number;
  y: number;
  z: number;
}
export interface Settings {
  theme: string;
  customTheme: string;
  summary: string;
  background: string;
  minPlayers: number;
  maxPlayers: number;
  duration: number;
  difficulty: string;
  horror: number;
  age: string;
  plannedRooms: number;
  area: number;
  budget: number;
  npc: boolean;
  npcCount: number;
  npcDescription: string;
  npcModes: string[];
  horrorElements: string[];
  accessibility: string[];
  notes: string;
}
export interface Room {
  id: Id;
  projectId: Id;
  name: string;
  width: number;
  depth: number;
  height: number;
  spawn: Vector3 & { yaw: number };
  floorMaterialId?: Id;
  description?: string;
  roomType?: string;
  wallMaterialId?: string;
  wallThickness?: number;
  /** Base player-view light multiplier for this room. */
  ambienceLight?: number;
  chapterId?: Id;
  origin?: { x: number; z: number };
}
export interface Prop {
  id: Id;
  roomId: Id;
  type: string;
  name: string;
  assetId: Id;
  transform: { position: Vector3; yaw: number; pitch?:number; roll?:number; scale: Vector3 };
  bounds: { width: number; height: number; depth: number };
  placementType: "floor" | "ground" | "wall" | "surface" | "inside" | "behind";
  /** Root transform is room-local; when parentId exists it is parent-local. */
  parentId?: Id;
  slotId?: string;
  storageSlots?: StorageSlot[];
  supportPropId?: Id;
  description: string;
  visible: boolean;
  explorable: boolean;
  clueText: string;
  clueImage?: string;
  /** Hidden writing revealed by flipping the clue during close-up inspection. */
  clueBackText?: string;
  /** Hidden writing revealed by opening an inner layer such as a diary fold. */
  clueInnerText?: string;
  /** Visible rectangle in source pixels for a clue taken from a larger page. */
  clueFrame?: { left: number; top: number; width: number; height: number; sourceWidth: number };
  grantedItemIds: Id[];
  targetRoomId?: Id;
  wallMount?: {side:'left'|'right'|'back'|'front';offset:number;hinge:'left'|'right';swing:'in'|'out';maxAngle:number;frameMaterial?:string;leafMaterial?:string};
  chapterId?: Id;
  puzzleId?: Id;
  interactive?: boolean;
  pickup?: boolean;
  collision?: boolean;
  initialState?: string;
  useDescription?: string;
  exitPosition?: { x: number; z: number };
  hidden?: boolean;
  reveal?: {durationMs:number;distance:number;easing:"linear"|"easeInOut";mode?:"slide"|"bookcase"|"leaf"|"custom";coverId?:Id;initial?:{position:Vector3;yaw:number};target?:{position:Vector3;yaw:number};afterReveal?:"manual"|"open";direction?:"left"|"right"};
  reset?: {mode:"once"|"toggle"|"auto";delayMs?:number;effects?:Effect[];blocked?:"wait"|"cancel"};
  openCondition?: string;
  coveredPropId?: Id;
  containedInPropId?: Id;
  controlsPropId?: Id;
  unlocksPropId?: Id;
  lockType?: string;
  movable?: boolean;
  /** Room-local destination used by the player interaction, separate from the design transform. */
  runtimeMoveTarget?: Vector3;
  motion?: {
    target: {position:Vector3;yaw:number};
    durationMs:number;
    easing:'linear'|'easeInOut';
    reversible:boolean;
    trigger:{type:'direct'|'mechanism'|'puzzle'|'item';sourceId?:Id};
  };
  triggerEvent?: string;
  triggerMode?: string;
  bidirectional?: boolean;
  keyAppearance?: string;
  readable?: boolean;
  /** Spatial interaction for switches: step on a plate, pull a lever, or turn a dial. */
  mechanismControl?: {
    mode?: "press" | "step" | "pull" | "turn";
    targetAngle?: number;
    tolerance?: number;
  };
}
export interface Asset {
  geometry?: {
    shape: "box" | "cylinder" | "sphere";
    color: string;
    material: "wood" | "metal" | "plastic";
    pickup: boolean;
  };
  id: Id;
  name: string;
  category: string;
  modelUrl?: string;
  fallbackGeometry: string;
  defaultBounds: Prop["bounds"];
  license: string;
  source: string;
  preview?: string;
  interaction?: string;
  collision?: boolean;
  puzzleCapable?: boolean;
  description?: string;
  canContain?: boolean;
  canSupport?: boolean;
  canCover?: boolean;
  defaultSlots?: StorageSlot[];
}
export interface StorageSlot {
  id: string;
  name: string;
  position: Vector3;
  bounds: { width: number; height: number; depth: number };
  capacity: number;
  initialState: "open" | "closed" | "locked";
  initialLocked?: boolean;
  allowNested: boolean;
  allowPickup?: boolean;
  unlockCondition?: string;
}
export interface Chapter {
  id: Id;
  projectId: Id;
  title: string;
  content: string;
  playerGoal: string;
  order: number;
  triggerNodeId?: Id;
  roomId?: Id;
  propId?: Id;
  trigger?: string;
  minutes?: number;
}
export interface Item {
  id: Id;
  projectId: Id;
  name: string;
  description: string;
}
export type AnswerConfig =
  | { type: "number"; answer: string; length?:number }
  | { type: "text"; answer: string; ignoreCase: boolean; trim?:boolean; maxLength?:number }
  | { type: "items"; itemIds: Id[]; ordered?:boolean; consume?:boolean }
  | { type: "sequence"; options: { id: Id; label: string }[]; sequence: Id[]; resetOnError?:boolean; presentation?:"cards" }
  | { type: "key"; keyId:Id; consume?:boolean }
  | { type: "mechanism"; mode:'ALL'|'ANY'; mechanismIds:Id[]; repeatable?:boolean };
export type Condition = {type:'All';children:Condition[]} | {type:'Any';children:Condition[]} | {type:'HasItem'|'ItemDiscovered'|'ClueRead'|'PuzzleSolved'|'ObjectUnlocked'|'ObjectOpened'|'MechanismActivated'|'RoomVisited'|'RoomUnlocked'|'StoryReached';targetId:Id};
export type Effect = {timing?:{delayMs:number;durationMs:number;mode:"after"|"parallel"}} & ({type:'UnlockObject'|'LockObject'|'OpenObject'|'CloseObject'|'RevealObject'|'HideObject'|'GrantItem'|'ConsumeItem'|'ActivateMechanism'|'DeactivateMechanism'|'UnlockRoom'|'UnlockPassage'|'AdvanceStory';targetId:Id} | {type:'MoveObject';targetId:Id;position:Vector3;yaw?:number} | {type:'ShowMessage';message:string} | {type:'CompleteGame'});
export interface Reward {
  type: "item" | "room" | "chapter";
  targetId: Id;
}
export interface Puzzle {
  id: Id;
  roomId: Id;
  propId?: Id;
  name: string;
  description: string;
  answerConfig: AnswerConfig;
  hints: string[];
  difficulty: string;
  estimatedMinutes: number;
  successFeedback: string;
  rewards: Reward[];
  conditions?:Condition;
  effects?:Effect[];
  failureFeedback?:string;
}
export interface FlowNode {
  id: Id;
  projectId: Id;
  type: "start" | "explore" | "puzzle" | "room" | "chapter" | "end" | "interaction" | "condition" | "and" | "or" | "reward" | "action" | "roomUnlock" | "story";
  entityId?: Id;
  position: { x: number; y: number };
  gate: "ALL" | "ANY";
  condition?:Condition;
  effects?:Effect[];
}
export interface FlowEdge {
  id: Id;
  source: Id;
  target: Id;
  excerpt?: string;
  /** Missing on legacy projects: interpreted as a nonblocking clue. */
  kind?: "hint" | "prerequisite" | "trigger";
}
export interface Project {
  id: Id;
  schemaVersion: 2;
  name: string;
  settings: Settings;
  cover?: string;
  createdAt: string;
  updatedAt: string;
  entryRoomId?: Id;
  rooms: Room[];
  props: Prop[];
  chapters: Chapter[];
  items: Item[];
  puzzles: Puzzle[];
  nodes: FlowNode[];
  edges: FlowEdge[];
  assets: Asset[];
  story?: {
    world: string;
    playerRole: string;
    finalGoal: string;
    npcRoles: string;
  };
}
export interface TestSession {
  projectSnapshot: Project;
  currentRoomId: Id;
  unlockedRoomIds: Id[];
  completedNodeIds: Id[];
  inventoryIds: Id[];
  discoveredClues: string[];
  attempts: Record<Id, number>;
  hintUsage: Record<Id, number>;
  events: { at: string; message: string }[];
  startedAt: string;
}
