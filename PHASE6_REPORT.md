# Phase 6A 项目完整性检查与谜题可达性分析

本轮基于 Git main 的稳定提交 705219a（feat: complete Phase 5.5 core functionality），启动前 git status --short --branch 仅显示 main，无用户未提交修改。开发保留该提交及原有 92 项单元测试、50 项浏览器测试，未覆盖已有提交或推送远程。

## 实现架构

- src/domain/projectValidation.ts 提供 validateProject(Project)，生成结构化问题、检查执行及通过数量、可达性结果。问题含规则ID、严重程度、分类、原因、修复建议、真实房间/对象/谜题/节点引用、字段和判断依据。检查只读当前 Project，沿用 Project.props 唯一实例集合。无需 IndexedDB schema 变更。
- src/domain/reachability.ts 调用 initialRun、conditionMet、objectCapabilities，重用既有规则条件、容器可接触性、对象能力、房间连接类型。分析使用临时运行事实，原项目不被修改。
- src/pages/ProjectCheck.tsx 通过 Workspace 导航和 /projects/:id/check 提供手动检查、概览计数、严重程度和分类筛选、详情和定位。结果按项目 ID 保存在当前浏览器页面会话的内存缓存，记录检查时项目对象引用和时间。现有 Zustand 更新、历史撤销重做都会产生新的 Project 引用，返回检查页显示过期提醒；刷新浏览器后可重新运行检查。分析只在用户按检查按钮时执行，不随拖动帧执行。
- 项目检查通过查询参数进入实际空间、谜题及关系图编辑器。有效房间及实例进入场景并选择真实对象，复用相机定位；门目标房间问题自动展开高级属性。谜题通过 puzzle 参数精确选择规则，关系节点通过 node 参数选中，基本设置通过 field 参数定位已标记的表单。入口问题指向空间房间配置。使用者修改后返回原导航并重新检查。项目级动态风险可直接转到玩家测试。

## 检查规则

| 分类 | 规则及严重程度 |
| --- | --- |
| 基础信息 | settings、background、duration 建议；entry 无有效初始房间为错误 |
| 空间结构 | room-id、room-size、spawn、target-room 明确非法为错误；spawn-collision、isolated、wall、connection、cover-corridor 为警告，区分几何连接和规则可达性 |
| 对象引用 | duplicate、asset、room-ref、hierarchy、slot、object-ref、puzzle-ref、pose-a 明确引用/数据错误；循环父子关系使用逐链访问集合检测，防止循环访问 |
| 机关配置 | effect-reference、effect-pose、timing、pose-b、trigger、cover-ref、cover-structure、reveal-timing、reset-effect、reset-delay 明确非法为错误；effect-capability、motion-path、hidden-pose、reset-risk、dynamic-risk 为警告，包围盒及动态通行须真实测试 |
| 谜题逻辑 | puzzle-config、reward-ref、node-entity、flow-ref、goal 检查答案、规则与引用，非必要名称/完成效果为警告；goal-reachability 仅在模型达到固定点且未推导通关时报告错误，复杂状态或预算上限为警告；blocked-cycle、puzzle-reachability 描述未启动前置、缺失道具、机关及房间条件 |

当前在详情显示字段和支持结论的依赖路径或具体对象。几何孤立但可能只是装饰/可选房间的情况为警告。无强制规则的线索阅读和普通装饰物不构成通关错误。循环只有在分析中相关谜题均未完成时才诊断为未启动循环；若整个通关目标仍可达，该循环保持警告。

## 静态模型

从入口房间和初始状态出发，扫描当前可达房间中的合法接触能力，积累拾取、发现、阅读、打开、激活等正向事实。密码视为可尝试已配置正确答案，钥匙和组合需已取得对应道具，机关组按 ALL/ANY 判断，顺序机关需对应开关均可触发。使用真实 Condition 的 AND/OR 语义，FlowEdge 仅 prerequisite 约束谜题而 trigger 传播节点效果，hint 不形成依赖。解锁、显现、开门和房间准入根据当前事实迭代，累积节点和奖励，最终尝试通关效果或结束节点。达到固定点或 200 轮预算停止，每轮只增加有限种事实。可用证据记录首次推导依据；未达谜题的图前置及 PuzzleSolved 条件图上查找循环路径，输出真实 ID，页面转换为名称。

分析结果区分模型可达、固定点无法推导及未知。钥匙被自身锁住但存在其他奖励获取时，可获得的事实会解除阻塞。AND/OR 与合法替代路径纳入推导，循环并不自动证明无法通关。

这是放宽后的单调事实分析。物品消耗、逆向状态、时间顺序、精确运动完成、物理阻挡和自动复位不能保证同时满足，保留历史正向事实以避免武断死锁。存在复位/可逆运动且未推导目标，或达到预算时以未知处理。消耗和其他状态撤销风险显示警告。对复杂条件图不执行完整状态空间搜索；密码线索是否容易理解、序列操作实际手感、射线遮挡、复杂空间通行仍需真实玩家测试。几何检查复用已有近似碰撞和门洞安装校验，并采样暗门 B 姿态与整个连接通道的中心线是否相交，对任意复杂空间不能提供通行保证。无法定位已经不存在的实体或所属房间无效的孤立实例时，仍显示真实失效 ID 及相关配置，并引导进入对应工作区。检查结果仅保留当前页面会话，刷新后重新检查。分析不自动修复设计，不执行奖励，也不产生报告或导出文件功能。

## 验收和测试

独立测试夹具通过真实 Project 配置构造正常主示例、错误引用及孤立房间、容器循环、自锁钥匙和奖励替代路径、前置循环与 OR 逃逸、可选提示、消耗和复位风险、缺失目标、暗门 B 姿态遮挡、显式 PuzzleSolved 循环以及预算限制。主示例保持原有设计和自然通关流程。

新增 src/tests/projectValidation.test.ts 共 8 项，原 92 项保留，共 100 项单元测试。新增 e2e/projectCheck.spec.ts 两项测试，验证真实 Edge 页面正常检查、严重程度和分类筛选、错误详情、选中真实普通门并实际修改目标房间、旧结果过期及重新检查，另验证循环依赖详情及真实谜题定位。中间专项曾因 Ant Design 下拉框选择器以及折叠属性不可见失败，已改用原生筛选控件并让定位自动打开对应高级属性，专项复测通过。

最终执行结果为生产构建通过（仍有既有大 chunk 警告），100/100 单元测试（16 个文件）通过，完整 Edge 52/52 通过（4.6 分钟、0 失败、0 跳过、0 flaky）。命令为 PW_PORT=5254、PLAYWRIGHT_JSON_OUTPUT_NAME=artifacts/phase6a-edge.json、npm run test:e2e -- --workers=2 --reporter=line,json。原 50 项覆盖及新增 2 项均在同一次完整回归中通过，包含三房间自然 WebGL 通关、普通门双向通行、四种暗门、动作回执、安全复位、持久化、历史及定位。机器可读结果见 [Edge 全量结果](artifacts/phase6a-edge.json)。

## 主要文件

- 新增 src/domain/projectValidation.ts、src/domain/reachability.ts、src/pages/ProjectCheck.tsx、src/pages/projectCheck.css。
- 修改 src/App.tsx、src/pages/Rooms.tsx、LogicStudio.tsx、RelationshipGraph.tsx、Settings.tsx，接入导航和现有选中能力。
- 新增 src/tests/projectValidation.test.ts、e2e/projectCheck.spec.ts 和截图索引。

## 人工验收

1. 新建《消失的第七封信》正常示例，从侧栏进入项目检查并开始检查。确认没有明确错误，模型状态可达；动态姿态、消耗性材料相关警告仍显示。
2. 使用复制项目进行独立修改，例如将必要对象的隐藏状态或所需钥匙关联改为不可满足的配置。运行检查，筛选错误/警告，查看具体原因、证据和修复建议。
3. 点击问题定位到真实房间、对象或谜题。修改属性，返回项目检查，确认旧结果标记过期，重新检查后核对对应问题。
4. 使用原玩家测试入口实际自然通关，确认静态结果与实测证据独立。

实际运行截图见 [Phase 6A 截图索引](artifacts/PHASE6A_SCREENSHOTS.md)。

Phase 6B 设计报告及玩家测试报告，Phase 6C 项目导入导出，Phase 7 扩展功能均留待后续安排。

**Phase 6A 已完成代码和自动化回归，等待人工验收。** 本轮未改动 Phase 5.5 的稳定提交，没有自动进入后续阶段。

## Phase 6B 设计与测试报告

### 架构及数据来源

本轮起始 Git main 仍为 705219a，Phase 6A 的所有工作区修改保留。新增「设计与测试报告」导航入口与 /projects/:id/reports 路由，两个标签为密室设计报告、玩家测试报告。

src/domain/designReport.ts 从真实 Project 派生项目概况、实例及素材统计、连接、对象关联、谜题配置和机关摘要。Project.props 中的每一个实例只计数一次，父子层级直接读取 parentId。连接布局复用 origin、connections 和 corridors 的实际坐标与结构。报告只读，使用现有空间、谜题及关系图的定位查询参数。检查摘要通过原 ProjectCheck 的检查缓存读取，显示相同严重程度计数、检查时间及过期状态。

谜题必要性采用有限的静态禁用对照：在原模型可达且谜题数量不超过 50 时，逐个禁用该谜题条件并重新运行 Phase 6A 的可达性模型；只有禁用后确定未能推导目标的谜题才标为模型必要。替代目标或复杂动态未知不会强行判定必要，真实成功结果仍由规则引擎完成状态确定。机关摘要区分直接配置时长和测试中的实际动作运行时钟；显式动作统计包含谜题效果、关系节点效果和已配置复位效果。

### 玩家测试事件及会话

src/domain/testReport.ts 定义 TestRecord、TestEvent、TestRecorder。每次正式开始或重新开始，以 initialRun 的唯一 sessionId 创建独立记录，保存项目 ID、名称、updatedAt 与设计内容哈希、历史房间/谜题/对象名称及必要性摘要，避免后续修改改变旧记录。运行姿态和背包仍仅在 RunState。测试报告存储不进 Project 或历史撤销栈。

PlayerTest 在 start/restart、业务 step 和 advanceActions 结果、弹窗打开、暂停恢复、退出与完成边界调用记录器。规则事件只传递类型、结果、目标 ID、失败理由及物品 ID，提交答案不写入事件。房间变化通过同一 RunState 比较，记录进入、离开、首次发现及顺序。谜题完成按唯一 ID，密码错误按真实失败提交，机关触发按接受后的状态/动作变化，重复拒绝不计入启动。历史的操作时刻及已删除对象名称均保存。

advanceActions 新增可选的 ActionReceipt 回调，在真实终态 COMPLETED/FAILED 时提供动作 ID、原 Effect 目标、动作时钟和失败原因；与现有实际完成机制共享源数据，未开始或被取消的后续动作不伪报完成。接收端记录实际完成、失败、暗门显现和容器开启。自动/手动复位由 runId、direction 与调用来源判断，复位受阻按进入 BLOCKED 的状态边界计数，持续阻挡不按帧或原因变化重复累计。运行时钟及动作组语义保持原实现。

测试结果区分 success、ended、restarted、interrupted 以及进行中的 running。主动结束后可进入未完成报告，重启保存前一会话并生成全新的记录。调试、局部起点、WebGL/列表模式单独标识，成功指引擎已达到目标，不能把调试及局部成功当成完整自然通关证据。报告读取历史时保留其当时项目名称。

### 时间统计口径

- 实际总耗时 = 结束/最后保存时刻 - 开始时刻。
- 自由探索 = 非暂停、非阅读及其他交互弹窗区间。
- 阅读及交互时间 = 解谜/背包/阅读弹窗区间。
- 有效探索时间 = 自由探索 + 阅读及交互时间。主动暂停单列。
- 房间累计停留 = 实际处于该房间的所有时间，含暂停及交互；访问次数与首次发现分别累计。
- 谜题首次操作至完成为时间跨度，可能包含离开后再次返回的时间，不当成持续解题用时。
- 动作实际时长来自原动作时钟的 startedAt/完成时刻，安全阻挡暂停由原调度语义处理。与真实墙钟时长分开。
- 记录道具使用的实际提交尝试，结果字段区分成功失败。没有完整密码、逐帧坐标或姿态记录。

### 历史、存储与体验分析

src/services/testHistory.ts 使用独立 IndexedDB escape-studio-test-history，sessions 对象仓库以会话 ID 为主键，project 索引隔离项目。开始、结束、重启与每 5 秒心跳批量写入，pagehide 尝试最后保存；串行队列避免同一会话旧记录覆盖新终态。每项目最近 100 条已结束记录，每会话时间轴最多 10000 事件，超过上限保留汇总计数并告知省略数。异常退出恢复使用最新持久化时刻，同标签页恢复时识别未结束记录为 interrupted，其他标签页超过 30 秒无心跳的记录视为异常。最后一次浏览器写入可能因进程突然终止而丢失，因此异常报告时间止于可恢复的保存时刻。

支持历史按结果过滤、选中单条、删除/清空前确认和勾选多条基础统计对比。删除项目调用关联历史清理，删除记录不修改创作数据。历史中关联已删除实体保留名称，定位不可用时提示。不同版本、局部/调试和提前退出与完整通关的效率不能直接比较。

体验观察为本地规则：同谜题至少两次错误、房间至少一分钟且占探索时间较多、同一房间至少三次访问、未完成通关候选/模型必要谜题，或同目标至少两次动作失败/独立安全复位阻挡。观察包含事实、可能原因及检查建议，数据不足时显示空状态，不生成虚假体验判断。单次试玩不能推及所有玩家体验。页面采用卡片、2D 连接示意、表格、柱状停留条、时间轴、详情弹窗及定位操作。浏览器打印样式针对当前展示报告，分页表格打印当前展示页。

### 主要修改文件及人工验收

- src/domain/designReport.ts、src/domain/testReport.ts、src/services/testHistory.ts 新增数据派生、事件记录与持久化。
- src/domain/puzzleEngine.ts、src/pages/PlayerTest.tsx、src/store/useWorkspace.ts 接入实际回执、测试生命周期、历史删除。
- src/pages/Reports.tsx、src/pages/reports.css、src/App.tsx、src/pages/ProjectCheck.tsx 接入报告导航和现有检查摘要。
- src/tests/testReport.test.ts 新增领域检验；e2e/reports.spec.ts 新增真实 Edge 报告用例；原 e2e/naturalPlayer.spec.ts 自然通关末尾增加成功报告及截图断言，原通关行为和断言保持。

人工验收步骤：

1. 正常示例进入设计与测试报告，确认统计、房间布局、道具筛选、谜题、机关及最近检查摘要同当前配置一致；点击房间/对象定位。
2. 开始正式试玩，错误输入密码两次、恢复探索、打开背包、暂停、重新开始。结束第二次测试，查看未完成报告和第一条重启记录；观察时间、错误、独立会话和建议。
3. 刷新报告，比较两条记录。修改项目名称或任意对象，再查看旧报告，历史名称和版本仍应为当时设计。删除单条历史，确认项目仍存在。
4. 真实 WebGL 主示例自然通关，查看本次测试报告，检查成功结果、三个房间、实际动作完成与时间轴。
5. 使用可复位书架示例，触发机关及安全阻挡，检查复位开始、阻挡一次和完成记录。无 WebGL 列表用同一事件路径，界面明确模式局限。

实际截图见 [Phase 6B 截图索引](artifacts/PHASE6B_SCREENSHOTS.md)。最终验收结果见下节。

Phase 6C 项目导入导出、资源包及正式 PDF 文件导出，以及 Phase 7 整体视觉重构，安排在后续阶段。

### Phase 6B 最终验收结果

- 生产构建通过，仍有既有大体积 chunk 警告。
- 全部 17 个单元测试文件共 106/106 项通过，原 100 项覆盖保留。
- 最终完整真实 Edge 回归 53/53 通过（4.6 分钟，零失败、零跳过、零 flaky），原 52 项覆盖全部保留。三房间自然 WebGL 通关及成功报告生成在同一轮通过。
- 新增报告专项验证真实设计统计、检查摘要、列表模式两次错误提交、独立重启及结束会话、历史刷新与对比、删除确认、修改设计后历史版本保留、问题定位、项目隔离及刷新造成的异常中断。
- 中间完整回归中的原有测试失败已在固定源码后全部复测通过。报告专项曾因空间设计首次访问的新手引导弹窗异步出现而阻挡导航，测试现在明确等待此引导、点击开始设计并等待关闭，原验收断言全部保留。修正后独立专项及最终完整回归均通过。
- 最终全量机器可读结果见 [phase6b-edge.json](artifacts/phase6b-edge.json)，独立报告专项见 [phase6b-reports-final.json](artifacts/phase6b-reports-final.json)。最终运行使用 PW_PORT=5265、npm run test:e2e -- --workers=2 --reporter=line,json。
- 已保存并核对 10 张实际运行截图，见 [Phase 6B 截图索引](artifacts/PHASE6B_SCREENSHOTS.md)。

**Phase 6B 开发完成，等待人工验收。** Git HEAD 仍为 705219a，Phase 6A 及 6B 的修改保留在当前工作区。Phase 6C 和 Phase 7 尚未开始。

## Phase 6C 项目交换、报告交付与最终回归

### 交换格式及范围

当前工作区起点为 Git main 的稳定提交 705219a，保留此前 6A/6B 的所有未提交修改。新增项目管理页「导入项目」和每张项目卡片「导出项目」，创作工作区新增「项目交付」入口。

统一交换格式标识 EscapeStudio，exchangeVersion=1、schemaVersion=2、appVersion=0.1.0。轻量 .escape.json 含 manifest、Project 快照、可选历史及可选 HTML 报告文本。完整 .escape.zip 使用无压缩 ZIP STORE 格式，包内包括 manifest.json、project.json、assets/、可选 test-history.json 和 reports/design.html、reports/test.html。资源清单记录文件路径、MIME、字节数及对应 cover / asset.preview / asset.modelUrl 引用；缺失资源记录具体原因。内置素材保留稳定 ID，manifest 列出内置兼容标识。

项目快照通过 Project 字段白名单构造，包含房间/通道、对象、层级、谜题、条件、动作和复位及姿态配置；动态运行状态、编辑器选中状态、会话计时及其他浏览器设置不进入交换数据。测试历史默认不选，选择后仅附带已结束的独立历史记录，移除标签页 owner 值。附带报告为可离线打印的 HTML 文件，轻量 JSON 中明确以文本附带。正式 PDF 由项目交付及报告页面的浏览器另存为 PDF 入口生成。

### 资源与安全

- 封面、素材 preview 及 modelUrl 支持内嵌 Base64 或当前可读取的本地资源。完整资源包将资源转换成独立文件，相同 MIME 与内容复用同一文件；导入时恢复为可持久保存的 Data URL，无需原上下文 Blob URL 或 IndexedDB 资源记录。
- 支持 PNG、JPEG、WebP、GIF 图片以及无外部 URI 的 GLB 2.0。当前项目界面原生支持封面图片上传，模型使用已有 Asset.modelUrl 配置；没有自定义材质或线索图片上传工作流，本阶段复用现有资源字段。外部网络地址、丢失文件、超限及无法安全打包的数据列为缺失，允许用户确认继续备份。
- 交换文件最大 64 MiB，单资源最大 16 MiB，ZIP 最多 256 条文件，解包总大小最大 64 MiB，图片导入时浏览器解码并检查像素数不超过 2400 万。ZIP v1 有意采用 STORE，无 ZIP64、加密或压缩条目支持；校验中央目录、本地头、长度、CRC32、允许路径以及资源引用后才读取内容。异常压缩条目会在解包前拒绝。
- JSON 检查格式/版本、必要字段、有限数值、数据层级、数组上限、重复实例ID、父子循环、动作/条件类型和资源清单。当前 schema 2（含缺少可选字段的旧数据）通过原 normalizeProject 补全；旧紧急备份支持单项目原始 JSON 或仅含一个项目的数组。多项目数组、高于支持版本及未知根配置字段明确拒绝。逻辑尚未完整的合法项目可以备份，引用和设计错误由统一检查模块展示。
- 导入时不运行包中的 HTML/脚本。ZIP 内的报告只供文件交付，应用从真实项目及历史记录重新生成报告。打印文档转义用户文本并限制资源来源为 data 图片。
- 导入向导阶段为选文件、解析校验、只读预览、配置、执行导入和完成。默认新项目，历史恢复默认关闭。预览和取消均不写存储。导入使用原 duplicateProject 的完整 ID 映射，修正了运动触发源 sourceId 的重映射，并保留素材及容器槽位作用域内的 ID。房间、道具、谜题、节点、边以及历史会话、事件及实体统计 ID 重新映射，历史版本、名称、结果和统计保持当时含义。
- 测试历史先在原独立 IndexedDB 事务中写入，项目在现有 workspace 串行保存队列中完成持久化后才加入界面状态；失败时删除本次暂存测试历史。没有覆盖导入入口。跨两个 IndexedDB 数据库无法原子提交，突然杀死浏览器可能留下未关联任何项目的历史暂存记录，正常失败路径有清理回滚。工作区已有保存设计保留。

### 报告 PDF

src/domain/reportDocument.ts 从原 designReport、validateProject 与 TestRecord/observations 生成完整浅色中文 HTML。A4 页边距、可重复表头、多页、图表、图片比例与换行均为独立打印布局，涵盖全部对象/事件行。浏览器打印窗口选择另存为 PDF；并无自动 PDF 下载服务。原报告空间与项目交付均有直接 PDF 打印入口，历史报告读取所选真实会话。自动化同时使用 Edge 的 PDF 打印接口保存实际设计报告及玩家测试报告供检查。

### 测试与关键文件

- src/domain/exchangeZip.ts、exchangeValidation.ts、projectExchange.ts 实现受限 ZIP、校验、资源及交换协议。
- src/domain/projects.ts、scene.ts 复用并修正实例复制及旧数据归一化。
- src/store/useWorkspace.ts、src/services/testHistory.ts 实现新项目持久化及历史暂存与清理。
- src/pages/Delivery.tsx、delivery.css、Projects.tsx、Reports.tsx、App.tsx 接入导入导出、交付和报告入口。
- src/domain/reportDocument.ts、reportLabels.ts 实现共享报告标签及独立打印文档。
- src/tests/projectExchange.test.ts 新增 11 项单元测试；e2e/projectExchange.spec.ts 新增轻量导入/非法文件/模拟存储写入失败回滚和四种暗门及 Blob 资源恢复测试。现有 e2e/naturalPlayer.spec.ts 保留自然通关断言并复用完整步行操作，新增完整资源包跨全新浏览器上下文恢复、真实封面、测试历史及报告打印、正常自然通关。
- 新增的 fflate 为既有传递依赖的精确版本 0.8.4，未引入大型新的依赖。

专项实际结果：117/117 单元测试通过；完整资源包从原环境下载后，在独立浏览器上下文中恢复封面、项目检查、历史记录并完成三房间真实 WebGL 自然通关；另两个真实 Edge 专项验证同环境导入不会覆盖原项目、预览取消、非法文件和模拟存储写入失败回滚，四种隐藏模式的真实 Blob 资源在撤销源 URL 后跨存储恢复。最终完整真实 Edge 回归 56/56 全部通过。

人工验收：新建或打开一个项目，在项目交付选择 ZIP 或 JSON，按需要包含历史和报告，检查资源缺失、检查状态并下载。进入项目列表，选择或拖入文件，确认预览数据，取消应不新增项目。再次导入并保存为新项目，检查封面、房间、层级与机关。项目交付选择设计或真实历史测试报告，使用打印窗口另存为 PDF。最后在导入后的主示例按原自然 WebGL 路线完成通关。

实际运行证据见 [Phase 6C 截图索引](artifacts/PHASE6C_SCREENSHOTS.md)。Phase 7 保留后续阶段安排。

### Phase 6C 与 Phase 6 最终验收

- 生产构建通过。保留原有 Vite 大体积 chunk 警告，主 JS 约 1,883.66 kB（gzip 597.06 kB）；Phase 6B 基线约 1,775.04 kB（gzip 561.03 kB）。未引入大型依赖。
- 18 个单元测试文件，117/117 项通过。保留 Phase 6B 原 106 项覆盖。
- 完整真实 Edge 回归最终 56/56 通过，耗时 5.6 分钟，零失败、零跳过、零 flaky。保留 Phase 6B 原 53 项覆盖。最终 JSON 见 [phase6c-edge.json](artifacts/phase6c-edge.json)。执行命令为 `npm run test:e2e -- --workers=2 --reporter=line,json`，PW_PORT=5274。
- 第一轮完整回归 55/56，新增 PDF 测试以全页文本定位所以同时命中概览结论和时间轴。将断言限定为概览表中的结果行，保留所有原验收断言。再次运行完整 56 项，全部通过。
- 导出真实轻量 JSON 及 ZIP，校验 ZIP 所有文件 CRC。完整包包含独立封面图片、设计快照、历史记录和两份报告 HTML。全新浏览器上下文确认新项目 ID、预览取消不写入、封面恢复、检查无明确错误、已结束历史恢复，随后从出生点自然 WebGL 步行完成三房间通关。
- 实际 PDF 由 Edge 对同一打印文档生成，设计报告 5 页、主动结束测试报告 2 页；中文文本可提取、分页及表头可见。玩家测试 PDF 使用独立真实主动结束会话，导入后的成功会话见自然通关截图。实际文件和截图见 [Phase 6C 证据索引](artifacts/PHASE6C_SCREENSHOTS.md)。
- Git HEAD 保持 705219a，保留全部当前工作区修改，无提交或推送。

**Phase 6（6A、6B、6C）开发完成，等待人工验收。** 已知交换兼容、安全及资源限制见上文；Phase 7 尚未开始。