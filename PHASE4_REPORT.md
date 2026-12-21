# 第四阶段报告：谜题与机关交互调整

正式基准为 `EscapeStudio_PRD_V2.0.md` 及其 2026-12 交互调整。本次在原有工程上增量修改，未重建项目或进入第一人称开发。

## 当前交付

- 删除面向设计者的独立“规则模拟”Tab、运行日志页面和关系图上的模拟按钮。`puzzleEngine.ts` 的 `initialRun`、`step`、`conditionMet`、独立 `RunState`、效果执行、物品获取与消耗、运行日志仍保留。原浏览器完整通关测试迁移为纯引擎完整链路测试，并新增自由探索、显式前置、提示/触发关系与对象能力测试。
- 示例《消失的第七封信》中，日记与挂画到保险箱的边明确为 `hint`。两条线索可以任意顺序查看，也可不看线索直接输入 `0716`。正确密码解锁保险箱；玩家仍须打开箱子、拾取钥匙、用对应实例钥匙解锁并打开暗门，才能进入档案室。机关和组合谜题的实际限制来自对象状态、房间连接、容器层级和显式条件。
- `FlowEdge.kind` 分为 `hint`、`prerequisite`、`trigger`。旧项目缺少 `kind` 的边按提示读取，避免把旧流程图误当作强制任务清单。只有 `prerequisite` 限制目标谜题；`trigger` 才执行目标节点效果。强制关系参与循环检查，提示关系不参与。物品存放和空间连接在图中按需从 `Project.props` 派生，只读显示，不重复持久化。
- 机关与逻辑关系图使用中文节点名称和分类、关系类型选择与筛选、虚线提示、带箭头的强制和触发边、分支布局、问题列表及定位。检查覆盖缺失配置、无效引用、无效钥匙、直接容器钥匙死锁、不可达房间、缺少通关目标和效果目标错误，结果区分错误、警告、建议。
- 空间工作台右侧新增“交互与机关”面板。锁具可配置初始开合、无锁/数字/文字/指定钥匙/机关解锁、前置条件与效果；钥匙可绑定锁具，按钮/拉杆可配置触发目标，线索可编辑阅读内容和提示谜题。面板与谜题管理写入同一 `Project.puzzles`；线索提示写入同一 `Project.edges`。复杂条件仍可进入谜题管理编辑。旧 `Prop.lockType` 等字段保留兼容读取，新机关操作不写入这些旧业务字段。
- `interactionCapabilities.ts` 根据素材类型、所在房间、隐藏状态、容器层级、初始状态和运行状态返回合法行为与禁用原因。规则引擎也调用该判断，避免只在界面隐藏按钮而实际仍允许非法事件。第五阶段准星提示可直接调用 `objectCapabilities`。
- 导航改为“项目概览 / 基本设置 / 剧情设计 / 空间设计 / 谜题与机关”，玩家测试和检查发布明确标注待开放。2D/3D 在空间工作台内切换；旧 `/scene3d` 路由仍可打开旧链接。侧边栏底部改为正常流式布局，统一滚动条样式，减少空间与谜题面板的嵌套滚动，并修复对象树悬停时名称被操作按钮挤走的问题。

## 文件与兼容性

新增：`src/domain/interactionCapabilities.ts`、`src/domain/simpleMechanism.ts`、`src/domain/logicLabels.ts`、`src/pages/RelationshipGraph.tsx`、`src/pages/PropMechanismEditor.tsx`。重点修改：`src/domain/types.ts`、`logic.ts`、`puzzleEngine.ts`、`scene.ts`；`src/pages/LogicStudio.tsx`、`Rooms.tsx`、`Overview.tsx`、`Story.tsx`、`Projects.tsx`；`src/App.tsx`、样式、单元与浏览器测试、`README.md` 和 `EscapeStudio_PRD_V2.0.md`。

`Project.props` 仍是空间实例唯一权威数据源。解锁规则只在 `Project.puzzles`，显式关系只在 `Project.edges`，容器父子关系与房间连接从空间实例派生。新增 `FlowEdge.kind` 为可选字段，旧 IndexedDB 项目无需数据库重建；旧边读取为 `hint`。Zustand 历史、自动保存、项目复制和旧路由仍沿用原机制。

## 验证

- `npm run build`：TypeScript 和 Vite 生产构建通过。主包与 3D 包仍有 Vite 大包提示。
- `npm test`：8 个文件、30 项通过。覆盖旧完整通关、快照隔离、错误钥匙、材料消耗，以及新增自由探索、提示边不阻止解谜、显式条件阻止解谜、触发边才执行效果、对象类型行为、空间面板规则共享、错误条件目标、不可达房间与失效效果目标。
- `npm run test:e2e -- --reporter=line`：Edge 15 项通过。新增/调整的浏览器场景验证模拟 Tab 移除、中文关系图和派生存放关系、节点拖入与刷新、空间面板修改数字密码与钥匙规则后谜题管理同步、2D/3D 切换；原剧情、地图、容器、工作台和 3D 测试继续通过。

## 第五阶段接口与当前限制

第一人称场景应使用设计项目快照调用 `initialRun(project)`；射线命中场景实例后调用 `objectCapabilities(project,state,prop)` 呈现合法操作和原因，再把操作转成 `PlayEvent` 交给 `step(project,state,event)`。只用返回的 `state` 更新玩家背包、门、抽屉、剧情和日志，按 `effects` 播放反馈；设计项目保持只读。设计者调试面板可读取 `RunState.log`、`inventoryIds` 和 `solvedIds`。

第一人称控制器、可折叠调试面板和无 WebGL 测试替代入口属于第五阶段，尚未实现。当前逻辑检查只做基础静态分析，不保证复杂条件组合一定可通关；分支布局按节点职责排列，尚未做全局最少交叉优化。旧 `Prop` 业务字段仍在旧数据中，只有新配置以谜题和关系边为权威。React Flow 指针连线及第三阶段部分 3D 指针操作尚未纳入浏览器自动化。
