import type {Condition,Effect} from './types';

export const conditionNames:Record<Extract<Condition,{targetId:string}>['type'],string>={
 HasItem:'持有物品',ItemDiscovered:'发现物品',ClueRead:'阅读线索',PuzzleSolved:'完成谜题',ObjectUnlocked:'对象已解锁',ObjectOpened:'对象已打开',MechanismActivated:'机关已触发',RoomVisited:'到达房间',RoomUnlocked:'房间已解锁',StoryReached:'剧情已推进'
};
export const effectNames:Record<Effect['type'],string>={
 UnlockObject:'解锁对象',LockObject:'锁定对象',OpenObject:'打开对象',CloseObject:'关闭对象',RevealObject:'显示对象',HideObject:'隐藏对象',GrantItem:'给予物品',ConsumeItem:'消耗物品',MoveObject:'移动对象',ActivateMechanism:'激活机关',DeactivateMechanism:'关闭机关',UnlockRoom:'解锁房间',UnlockPassage:'开启通道',AdvanceStory:'推进剧情',ShowMessage:'显示消息',CompleteGame:'完成通关'
};
