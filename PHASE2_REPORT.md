# 第二阶段交付记录

基准：完整阅读 `EscapeStudio_PRD_V2.0.md`、`README.md`、`PHASE1_REPORT.md` 后增量开发。原有设置页、工作台、Zustand 与 IndexedDB 保留。

实现：章节卡片新增、编辑、复制、排序、引用保护删除、时间轴及玩家文本预览；故事世界观、身份、目标、NPC 信息；五种房间模板；模块化全局地图，可拖动/数值定位房间、编辑尺寸、添加普通门/暗门/隐藏入口/密道/通道/楼梯连接，检查重叠、失效连接和从入口不可达的房间；单房间编辑器包含建筑、家具、机关、线索、装饰共 49 种素材；React Konva 米制 X/Z 画布、网格、吸附、平移、缩放、拖入/点击添加、移动、旋转、尺寸与属性编辑、越界/重叠反馈；项目快照撤销/重做与快捷键。四区域工作台左上可折叠素材库（分类、搜索与最近使用）、左下场景对象树、中间画布、右侧动态属性面板共用选中实例 ID 与 `Project.props`。对象树按房间、容器槽位及子实例展开，可搜索、定位、重命名、复制、删除和拖动改变从属；Inspector 可添加、移入、移出内部物品，编辑槽位名称、位置、尺寸、容量、开闭与锁定状态、内部物品拾取和解锁条件。透视开关显示半透明的内部及隐藏物品。删除容器提供移出内部物品、级联删除或取消。示例包括三间房、四章、桌面日记、柜内钥匙、画后照片、保险箱线索、文件盒嵌套、密道机关与实验室设备。

主要文件：`src/domain/types.ts`、`projects.ts`、`scene.ts`、`geometry.ts`，新增 `map.ts`、`relations.ts`、`hierarchy.ts`；`src/store/useHistory.ts`；`src/services/storage.ts`、`src/App.tsx`、`src/pages/Projects.tsx`、`Overview.tsx`、`Story.tsx`、`Rooms.tsx`，新增 `GlobalMap.tsx`、`SceneHierarchy.tsx`、`src/styles/map.css`、`hierarchy.css`、`container.css`；`src/tests/phase2.test.ts`、新增 `map.test.ts`、`hierarchy.test.ts`、`e2e/map.spec.ts`、`hierarchy.spec.ts`；更新 `README.md`。

数据兼容：保持 schemaVersion=2 和原 IndexedDB 数据库；新增字段可选，并在读取时补全。旧项目房间按索引赋予不会相交的初始原点；旧 `supportPropId`/`containedInPropId` 在读取时转换为 `parentId` 与相对变换，旧容器补齐预设槽位。素材定义与场景实例分离，重复的 `assetId` 可对应多个稳定、独立的实例 `id`。唯一实例集合为 `Project.props`；空间从属只更新 `parentId`、`slotId`、`placementType` 及局部 `transform`，树、画布及容器列表只派生读取。父组件移动或旋转时 `roomPose` 递归计算子实例位置。2D 画布只转换显示像素，组件持久化为米制三维 transform、bounds 与度制 yaw；房间保存全局 origin、width/depth/height、spawn、地板/墙面与章节 ID。第三阶段可用房间原点叠加 `roomPose` 直接生成统一 3D 场景，无需复制空间实体。

实际验证：`npm run build` 通过；`npm test` 6 个测试文件、18 项通过，覆盖多实例 ID、容器间移动、父子变换、容量与循环、复制/删除、旧项目迁移和示例布局；`npm run test:e2e -- --workers=1` 6 项通过，覆盖工作台回归、剧情卡片、素材拖入、房间、属性、撤销/重做、全局地图、多个保险箱与内部钥匙的创建、对象树拖拽跨容器移动及 IndexedDB 刷新恢复。Edge 在沙箱内启动即关闭，沙箱外重跑全部用例通过。

限制：第三阶段 3D 编辑、第四阶段谜题与流程、第五阶段玩家测试尚未实施。示例道具与章节可编辑，但目前不是可通关方案。第一版全局房间为矩形、连接为直线；没有自由曲面或复杂多楼层。复杂斜角实体采用轴对齐包围盒作保守碰撞检测；装饰与线索默认无碰撞，精细支撑校验留待 3D 阶段。容器以预设槽位和基础尺寸、数量校验模拟内部空间；没有精细物理堆叠。组件引用与开启条件仅配置数据，不执行机关。撤销历史仅驻留内存，刷新后数据恢复但历史不恢复。当前大包提示将在第三阶段按需加载 3D 前一并处理。

第三阶段建议：按需加载 Three.js/Fiber/Drei；统一资产 ID 映射低多边形程序化模型；用 `roomPose` 递归计算父子变换，再叠加房间 `origin` 构建 3D 世界坐标；复用 `Project.rooms`、`props` 和 `geometry.ts` 校验，3D 控制器释放时提交同一个历史 store；场景卸载清理资源，WebGL 不可用时回到本页 2D 编辑。




