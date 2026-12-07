# Lumen Sim · 360° 眼镜服务模拟器
## 视觉语言 × 交互美学 × 基础架构 × 下游模型交接规范（Stage 2 Master Spec）

> **本文定位**：这是给“下游执行模型”的**宪法**，不是实现代码。它规定了：长什么样（视觉）、怎么动（动效）、怎么出现（时机与注意力）、怎么被操作（交互）、怎么被验证（APL / 对比度 / 抖动的自动化验收）。
> 任何下游实现若与本文冲突，以本文为准；若本文未覆盖，按 §11「裁决顺序」处理。
> 配套：交互式视觉样板 [lumen_styleboard.html](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/afb420cb-fc08-4ced-b921-e724565159b8/lumen_styleboard.html) ；仓库骨架见 `Beeper-OS/`（§12）。

---

## 0. 一句话设计理念

**「光即墨水，现实即画布」（Light is ink, reality is the canvas）。**

在加色光波导上，每一个被点亮的像素都同时消耗三样东西：**用户的注意力、电池、以及旁人看到的“眼睛发光”（Eye-Glow）**。所以这套系统的审美不是“做加法的玻璃拟态”，而是**做减法的发光书法**：用最少的光，在最对的时机，写出最必要的字。

三条推论（贯穿全文）：

| # | 推论 | 对设计的硬性影响 |
|---|---|---|
| A1 | **黑色 = 透明，而不是“深色背景”** | 禁止任何实心底板 / 毛玻璃卡片；层级只能靠**亮度**和**位置**，不能靠“面积”和“底色”表达 |
| A2 | **现实永远是最高优先级的“内容”** | 中央注视区默认留空；系统只“推到一行”，“卡片”必须由用户“拉出来”（Push-to-Line, Pull-to-Card） |
| A3 | **动 = 光的衰减，而不是物体的位移** | 动效用磷光式亮度淡入淡出 + 极小焦距缩放，禁止手机式滑入、弹簧回弹、视差晃动 |

---

## 1. 模拟器要证明什么（Simulation Goals）

模拟器不是“把手机 UI 贴在全景图上”。它要让评审者在桌面浏览器里**真实感受到**以下四件事，否则就是失败的模拟：

1. **光学真实**：同一张卡片，在正午街头几乎看不见、在夜晚客厅刺眼——UI 必须对环境亮度做出反应（§4）。
2. **注意力真实**：边走边用时，信息一次只出现在一个槽位、只在“安全时刻”出现（§6 Tier 1）。
3. **APL 真实**：每一帧都实时计算 HUD 的平均像素亮度，并展示预算是否越界（§4.3）。
4. **控制权真实**：状态切换不抖动，用户随时可通过“离合器”接管（§7）。

---

## 2. 硬件基线与几何（不可更改的物理事实）

| 参数 | 值 | 推导 |
|---|---|---|
| 分辨率 | `800 × 600`（4:3） | — |
| FoV | 30° 对角 → **24°H × 18°V** | — |
| 角分辨率 | **33.3 px / °**（PPD） | 800 / 24 |
| 显示类型 | 全彩加色光波导，光学透视 | `#000` = 不发光 |
| 渲染模式 | `0DoF` 屏幕锁定 HUD · `3DoF` 身体朝向锚定 · `6DoF` 世界锚定（高功耗 Burst） | — |
| 输入 | IMU 头部姿态 + 指环/镜腿触控（1D 滑动 / 单击 / 双击 / 长按 / 下滑）+ 近场语音；**眼动可选，不得依赖** | — |
| 可选硬件 flag | `globalDimming`（电致变色整片调光 0–60%，默认关闭） | 仅 Tier 3 可用 |

### 2.1 800×600 视场分区（Zone Map）

坐标原点左上角，中心 `C = (400, 300)`。所有布局必须引用 zone token，**禁止硬编码像素坐标**。

```
 0                        400                       800
 ┌──────────────────────────┬──────────────────────────┐ 0
 │ Z-EDGE-L                 │                 Z-EDGE-R │   ← 边缘提示带（±11°，宽 40px）
 │  (x<40)    ┌─────────────┴─────────────┐   (x>760)  │
 │            │                           │            │
 │ Z-RAIL-L   │      Z-CLEAR  (PPOG)      │  Z-RAIL-R  │   ← 侧轨（Tier 2/3 元数据）
 │ x 40–190   │   圆心 C，半径 217px      │  x 610–760 │
 │            │   = ±6.5° 主注视区       │            │
 │            │                           │            │ 300
 │            └─────────────┬─────────────┘            │
 │                          │                          │
 │            ┌─────────────┴─────────────┐  Z-INTEL   │   ← 智能面板（x 590–780, y 420–580）
 │            │  Z-CAPSULE  y 522–578     │            │
 │            │  中心俯角 −7.5°，宽 ≤320 │            │
 └────────────┴───────────────────────────┴────────────┘ 600
```

| Zone | 几何 | 用途 |
|---|---|---|
| `Z-CLEAR` | 圆心 (400,300)，r = 217px（±6.5°） | **移动时绝对禁止文字**；静止时仅允许“被注视物体”的 6DoF 标签和用户**主动拉出**的卡片外缘 |
| `Z-CORE` | 圆心 (400,300)，r = 100px（±3°） | **任何 Tier 都禁止系统/App 文字**（Tier 3 舞台除外）；只属于现实与被注视物体 |
| `Z-CAPSULE` | 中心 (400,550)，**360×56** | 移动态唯一信息槽：导航 / 通知 / 语音转写 / 回答轮流占用；胶囊是“槽位”，**无可见边框** |
| `Z-INTEL` | x 590–780, y 420–580（190×160） | 移动态 Intelligence UI 微缩面板（地图沙盘、天气、时刻表） |
| `Z-PANEL-R` | x 500–770, y 190–500 | Tier 2 语音并发伴随面板 / 2.5D 侧翼沙盘（与中心现实并看） |
| `Z-FOCUS-WIN` | 中心 (400,300)，**540×396**（x 130–670, y 102–498） | **被动避中心 · 主动居正中**：用户主动打开通知详情、服务交互面板或确认展开的 AI 主动推荐 A2UI 窗口（`requiresPull: true`，光雕无底板，双眸 100% 光学黄金均匀区零斜视） |
| `Z-EDGE-L/R` | x<40 / x>760 | 主动提示的“面包屑光点”、方向指引弧 |
| `Z-RAIL-L/R` | x 40–190 / 610–760 | Tier 2 微件、Tier 3 元数据（点赞数、作者、进度） |
| `Z-STAGE` | 中心 (400,290)，≤560×480 | 仅 Tier 3：媒体 / 阅读 / 游戏主舞台 |
| `Z-TOP` | y<60 | P0 安全警示与 Always-On 环境伴随顶条可用 |

> 依据：Rzayev 2018、arXiv:2505.09047 —— 行走中底部中央（−5°~−8.5°）理解与安全最佳；0° 正中会产生“认知捕获”（Cognitive Capture）。

### 2.2 三种坐标系（下游必须统一使用 `Anchor` 抽象）

| 类型 | 坐标 | 行为 | 功耗 |
|---|---|---|---|
| `0DoF` | HUD 像素 `(x, y)` | 跟头走，绝对稳定 | 最低 |
| `3DoF` | 相对“身体朝向”的 `(yaw°, pitch°)` | **懒跟随**：身体朝向 = 头部 yaw 的临界阻尼平滑（ω = 4 rad/s，死区 ±8°）；转头可“瞥见”侧架 | 低 |
| `6DoF` | 世界 ENU 米制 `(e, n, u)` 或全景 `(heading°, pitch°, distance m)` | 钉在现实里，随视角投影 | 高（Burst，≤ 90 s 自动结晶为 3DoF 卡片） |

---

## ★ 系统 UI 框架（System Shell）—— 本规范的核心

> **框架是结构，不是图片。** 本章定义的每一层、每个组件、每条规则都已在参考内核 [`lumen-kit.js`](file:///home/antigravity/cherrychocolate/Beeper-OS/src/lumen/lumen-kit.js) 中以可执行代码实现；视觉样板中的所有 UI **100% 由该内核实时绘制**，照片只是“环境亮度测试底板”（可切换为纯黑底板查看纯光学层）。下游模型扩展的是这个框架，而不是临摹某张效果图。

### S.1 心智模型：Home = Reality（没有桌面，没有 Launcher）

传统 Launcher（含 RayNeo 那类“坐着用”的方案）假设用户有一个“主屏”。本框架的主屏就是**现实世界本身**：静止时什么都不亮，系统通过 4 个分层把信息“借住”在现实上。

```mermaid
flowchart TB
    L3["L3 System Layer · OS 独占\nSafetyBanner(P0) · ClutchPill · PrivacyIndicator · Shelf · PanicClear"]
    L2["L2 Agent Layer · 个人 Agent\nGlanceCapsule · EdgeCue · RailWidget · MicroMap · MapSandbox · ChipRow · VoiceBar"]
    L1["L1 App Layer · 第三方（经 OpticalAdapter）\nStage 容器：thread / chunk-reader / tree / media / vector-game · PiR"]
    L0["L0 World Layer · 6DoF 锚定\nWorldTag · LandmarkPin · PathChevrons · Burst 内容"]
    R["Reality（主屏）"]
    L3 --> L2 --> L1 --> L0 --> R
```

| 层 | 所有者 | 可用 Zone | 绝对规则 |
|---|---|---|---|
| L3 System | OS | `Z-TOP`、胶囊上方、全局 | App/Agent 不可遮挡、不可改样式；隐私指示（相机录制）永远可见 |
| L2 Agent | 系统 Agent | `Z-CAPSULE` `Z-EDGE` `Z-RAIL` `Z-INTEL` `Z-PANEL-R` | 遵守 Dot→Line→Card 推拉规则（§5.2） |
| L1 App | 第三方 | **仅 `Z-STAGE` + `Z-RAIL`（元数据）** | 不可进入 `Z-CAPSULE` / `Z-TOP` / `Z-EDGE`；内容必须经过模板或光学变换 |
| L0 World | 系统 Agent / Burst App | 由投影决定 | 只有图形 + 被注视物体的标签；移动中不出现文字 |

层冲突时**高层胜出**，低层在该区域内自动羽化至 `ink.ghost`。

### S.2 导航模型：四个入口、一条回家路

```mermaid
flowchart LR
    R(("Reality\n全暗")) -->|"长按 · 语音意图"| V["VoiceBar → 回答 Line\n+ Intelligence 面板"]
    R -->|"Agent 推送 Dot/Line"| N["Line"] -->|"单击 / 上滑"| C["Card"]
    R -->|"上滑"| S["Recent Shelf\n最近 5 项 + 置顶（1D 列表）"] -->|"单击"| A["App Stage"]
    R -->|"注视物体 600ms"| T["WorldTag"] -->|"单击"| C
    C -->|"单击 “打开”"| A
    V -->|"单击面板"| A
    A -->|"下滑"| C
    C -->|"下滑"| R
    A -->|"下滑并保持"| R
```

- **没有 App 网格**。打开任何服务只有四条路：语音、Agent 建议、Recent Shelf（上滑出现的 1D 文本列表，复用胶囊位置向上展开最多 5 行）、注视物体。
- **回家路唯一**：下滑永远朝现实方向退一级；下滑并保持 = 立刻回到全暗现实。回退栈 ≤ 2。

### S.3 系统组件目录（Component Catalog）

| 组件 | 层 | Zone / Anchor | 状态 | 系统可推到 | APL 代价 | Tier |
|---|---|---|---|---|---|---|
| `GlanceCapsule` | L2 | `Z-CAPSULE` 0DoF | `nav` `notify` `answer` `listening` `shelf` | Line | 1–3% | 1·2 |
| `EdgeCue` | L2 | `Z-EDGE-L/R` 0DoF | `dot` `arc` | Dot | <0.1% | 1·2·3 |
| `RailWidget` | L2 | `Z-RAIL-L/R` 3DoF 懒跟随 | `ambient` `glanced` | Line | 0.5% / 个 | 2 |
| `LandmarkPin` | L0 | 6DoF | `dot` `revealed` | Dot | <0.2% | 1·2 |
| `WorldTag` | L0 | 6DoF（被注视物体） | `bracket` `labeled` | Line（需注视） | 1–2% | 2 |
| `PathChevrons` | L0 | 6DoF 地面 | `approach`（动作前 30m） | — | <0.5% | 1 |
| `MicroMap` | L2 | `Z-INTEL` 航向朝上 | `route` | Card（随语音回答） | 2–4% | 1 |
| `MapSandbox` | L2 | `Z-PANEL-R` 2.5D | `overview` `focus` | **仅拉取** | 5–12% | 2 |
| `ChipRow` | L2/L1 | 胶囊上方 / `Z-STAGE` 底部 | `idle` `focused` | **仅拉取** | 1–2% | 2·3 |
| `ClutchPill` | L3 | 胶囊左上 | `proposed`（3s 超时） | Line | <0.5% | 全部 |
| `SafetyBanner` | L3 | `Z-TOP` | `alert` | 直达（P0） | 1–3% | 全部 |
| `ThreadView` | L1 模板 | `Z-STAGE` | `read` `compose` | 仅进入 | 3–8% | 3 |
| `ChunkReader` | L1 模板 | `Z-STAGE` | `digest` `page` | 仅进入 | 5–12% | 3 |
| `TreeView` | L1 模板 | `Z-STAGE` | `post` `level1` `level2` | 仅进入 | 5–12% | 3 |
| `LumenFamiliar` | L2 | `Z-FAMILIAR` 0DoF | `dormant` `summoned` `listening` `thinking` `speaking` `pointing` `confirm` | Dot | ≤0.4% | 1·2·3 |
| `SkyCanopy` | L2 | `Z-SKY-CANOPY` Pitch ≥ +12° | `compass` `weather-radar` `status` | 抬头触发 | 2–6% | 1·2·3 |
| `GroundSandbox` | L2 | `Z-GROUND-SANDBOX` Pitch ≤ −12° | `tactical-map` `tabletop-dock` | 低头触发 | 6–24% | 1·2 |
| `A2UIWeatherBoard` | L2 A2UI | `Z-A2UI` | `forecast` `rain-alert` | 随语音回答 | 4–9% | 1·2 |
| `A2UICitedBrief` | L2 A2UI | `Z-A2UI` | `summary` `source-focus` `reader` | 随语音回答 | 5–12% | 2·3 |
| `A2UIVideoPlayer` | L2/L1 A2UI | `Z-A2UI` / `Z-INTEL`(PiR) | `playing` `paused` `chapter-jump` `pir` | 随语音回答 | 8–22% (PiR ≤5%) | 1·2·3 |
| `A2UIPlaceMap` | L2 A2UI | `Z-A2UI` + 6DoF POI 联动 | `ranked` `nav-handoff` | 随语音回答 | 6–14% | 1·2 |
| `TopRightOrb` | L2 Agent | `Z-ORB-TR` 0DoF | `message` `calendar` `ai` `weather` | Dot（读完直接消失，0 残留） | 0.5–1.3% | 1·2·3 |
| `WalkingServicePanel` | L2 Agent | `Z-FOCUS-WIN` 居中光雕框 | `feed` `message-reply` `schedule-todo` `dashboard` | **仅用户展开** | 2–12% | 1·2 |
| `ProactiveA2UIWindow` | L2 Agent | `Z-FOCUS-WIN` 居中光雕框 | `open` `action-focus` `receipt` | **仅用户确认展开** | 2–14% | 1·2·3 |
| `AlwaysOnStrip` | L2 Agent | `Z-TOP` / `Z-CAPSULE` 0DoF | `top` `bottom` `arrived` | Line（环境感知） | 1.2–3.0% | 1·2 |
| `LiveVisionTag` | L0 World | 6DoF 实景 CV 空间锚点 | `ring-label` `badge` `arrow` `box-guide` | Line（实时 Live AI） | 0.3–1.4% | 1·2 |
| `LiveAIPanel` | L2 Agent | `Z-A2UI` 0DoF（避 `Z-CORE`） | `cooking` `museum` `shopping` `manual` `english` `copilot` | **用户开启 Live AI** | 3–11% | 1·2 |
| `MarkerLockReticle` | L0 | 6DoF 物理标靶表面 (`n=0`) | `searching` `acquiring` `locked` | Dot | < 1% | 全部（标靶互斥） |
| `WatchLauncherWindow` | L2 标靶窗 | 6DoF SLAM 偏心左下腕面（≤300×400） | `launcher` `jobs` `service` `notify`（单模块可编辑） | 抬腕锁焦 | 2–11% (≤14%) | 全部（标靶互斥） |
| `DeskMarkerWindow` | L2 标靶窗 | 6DoF SLAM 偏心右侧桌面（≤300×400） | `pet` `widget` `notify`（3D 体积宠物 / 单模块可编辑） | 注视锁焦 | 2–12% (≤16%) | 全部（标靶互斥） |
| `MediaStage` | L1 模板 | `Z-STAGE` + `Z-RAIL-R` + `Z-INTEL`(PiR) | `4x5` `9x16` `pir` | 仅进入 | 10–55% (PiR ≤6%) | 1·3 |
| `VectorStage` | L1 模板 | `Z-STAGE` | `play` `paused` | 仅进入 | 6–15% | 3 |

> 系统与舞台/A2UI/Live AI/标靶窗口组件总数严格限定为 **32 个**。**新增组件必须证明现有组件无法组合实现**，并提交 ADR（见 `docs/adr/001`–`004`）。

### S.3.1 垂直俯仰空间层（Pitch-Gated Vertical Shelves）与人眼 VOR 行走感知

30° FoV 的正前方必须留给现实，但人的颈部俯仰角（IMU 实时可读，**无需眼动追踪**）天然把垂直半球划分为三层空间信息带：

| 姿态 | 俯仰角区间 | 空间语义与视场占比 | 挂载组件与内容 | 互斥与安全规则 |
|---|---|---|---|---|
| **抬头 · Sky Canopy** | `Pitch ≥ +11°`（`+17°` 全显） | **横向放开、纵向偏上**（`y 44..294`，占上 42%） | `SkyCanopy`：宽幅指南针带（`W·NW·N·NE·E`）、阴天云图降水雷达弧、时间与下一日程视界 | **平视信息 100% 隐退**（`≥13.5°` 归零）；下半 51% 视野保持纯通透留给地平线 |
| **平视 · Horizon** | `-11° < Pitch < +11°` | 现实主走廊 | `GlanceCapsule` / `LumenFamiliar` / `TopRightOrb` / `LiveAIPanel` / 3DoF 侧轨 / A2UI / `Z-FOCUS-WIN` | 被动态严守 `Z-CLEAR`/`Z-CORE`；用户主动展开进入 `Z-FOCUS-WIN` |
| **低头 · Ground / Tabletop** | `Pitch ≤ -11°`（`-17°` 全显） | **横向放开、纵向偏下**（`y 184..568`，占下 64%） | `GroundSandbox`：**步行/搜店时**在路面展开完整多街区 2.5D 战术沙盘（接管底部腾出的空间）；**静坐桌边时**展开桌面日程与收件箱工作台 | **平视信息 100% 隐退**（`≤-13.5°` 归零）；**顶部 31% (`y 0..184`) 强制留白**作为低头时的前方安全余光窗；P0 警示穿透 `Z-TOP` |

**人眼 VOR（前庭眼动反射）行走模拟铁律（ADR-002）**：
- 严禁用粗暴的 `±0.6°` 镜头上下抖动冒充步行！人脑与 VOR 会自动抵消绝大部分步态垂直抖动，用户感知到的真实世界是**稳定且连续向前流动的**。
- 世界画布必须实现**真实 3D 透视前进光流**（路面标线、人行横道、路灯、店铺雨棚与 6DoF 地标按步速 `v` 持续向后掠过，导航距离实时递减），世界俯仰残余 `≤ 0.08°`（Devtools 允许切换“原始相机抖动 vs 人脑 VOR 稳定”对比验证）。

### S.3.2 全能 Personal Agent：具身光灵（LumenFamiliar）× 五阶段 VUI × A2UI 声画闭环

VUI 不是冷冰冰的一行字幕，而是具备生命感与工具调度能力的个人伴生智能体：
1. **具身形象 `LumenFamiliar`**：位于胶囊左侧（`Z-FAMILIAR`，APL ≤ 0.4%），由双谐波流体光环与一对极简光眸构成，支持 7 态表情（`dormant / summoned / listening / thinking / speaking / pointing / confirm`），回答展开看板时会向右侧投射柔和光弧引导视线。
2. **五阶段对话时序**：`Summon`（耳标唤醒）→ `Listening`（流式分词转写 + 声压波纹）→ `Thinking`（光环向内聚拢 + 工具调用微提示）→ `Responding`（**自然人声 TTS 语音播报与精简字幕同步流出 + 渐进展开 A2UI 看板**）→ `Follow-up`（指环操控看板元素、展开信源、跳视频章节或一键启程导航）。
3. **声画互补法则**：音频负责自然口语结论与引导，A2UI 负责结构化数据、信源链接、视频播放器与空间地图——绝不让语音照本宣科朗读表格，也绝不在画面里堆砌大段口语逐字稿。

### S.3.3 被动避中心·主动居正中、One Day 零残留演进、Live AI 实时视觉与真实 6DoF SLAM 标靶（ADR-003 & ADR-004）

1. **核心空间人因铁律：被动避中心 · 主动居正中（Passive Periphery, Active Center）**：
   - **被动推送态（系统通知 / AI 微提示 / 导航 / Always-On 伴随）**：严格停留在视觉外围（`Z-ORB-TR` / `Z-EDGE` / `Z-RAIL` / `Z-TOP` / `Z-CAPSULE`），**绝对不闯入 `Z-CLEAR`/`Z-CORE`**。
   - **主动详展态（用户已明确点击展开通知详情、打开服务交互面板、或确认展开 AI 主动推荐 A2UI）**：统一在 **视野正中 `Z-FOCUS-WIN`（`540×396`，波导 100% 黄金均匀区）** 以**光雕无底板双栏窗框**展开（纯黑透明内部，APL 仅 ~2–12%）。
2. **边走边用 ≠ 只有导航（Project Glass One Day 零残留三阶流）**：
   - 新通知抵达时，只在全局右上角净空外区 `Z-ORB-TR` 点亮发光环状圆形缩略徽标 **`TopRightOrb`**（APL ≤ 1.3%）。
   - 用户展开 **`WalkingServicePanel`** 阅读/回复/勾选完毕后，居中窗与右上角 **`TopRightOrb` 直接彻底消失（0.00% APL 纯透视现实），绝不保留“已清空”占位图标**。
3. **环境环绕（Tier 2）主动推送 vs 用户点亮 + Always-On 持续伴随**：
   - 静态微件坚持由用户主动点亮（Pull）；环境识别与 Always-On 意图补充（如找洗手间）由系统在 `Z-RAIL-R` 轻推后收敛为顶/底部极轻 **`AlwaysOnStrip`**（APL 1.2–3%，避开 `Z-CLEAR`）。
4. **AI 主动推荐完整四阶段闭环（从小到大 → 居中 `ProactiveA2UIWindow` → 执行回执 → 静默归档）**：
   - 遵循 `Stage 0 微提示（绝不先开大窗）` → `Stage 1 确认展开居中 ProactiveA2UIWindow + 自然语音播报` → `Stage 2 一键预约/引导实时回执` → `Stage 3 归档静默仅留顶部极轻伴随条`。
5. **实时多模态 Live AI 视觉伴随体系（`LiveVisionTag` + `LiveAIPanel` · ADR-004）**：
   - 以纯发光光学书法重构实时视频流多模态伴随（严禁灰底毛玻璃）：左侧/中央现实物体上直接锚定 6DoF **`LiveVisionTag`**（同心锚环 / 货架配料比价签 / 硬件组装对齐矢量 / 棋盘最佳走法绿色箭头），右侧 `Z-A2UI` 承载 **`LiveAIPanel`** 实时 24fps 视频纠偏反馈与结构化步骤。
   - 原生覆盖 6 大高频实景：`cooking`（智能做饭视频实时纠偏）、`museum`（智能看展导览）、`shopping`（智能导购比价配料）、`manual`（智能说明书分步组装与漏装纠错）、`english`（实景英语词标与跟读纠音）、`copilot`（下棋/博弈实时最优走法提示）。
6. **全局互斥 6DoF SLAM 物理标靶独立模式（`SpatialOperatingMode = 'marker-watch' | 'marker-desk'`）**：
   - **严格互斥**：开启后挂起常规 `0DoF / 3DoF / Pitch 货架 / 常规 6DoF 路标`（仅 P0 豁免），违规触发 `MARKER_EXCLUSION_BREACH`。
   - **真实 6DoF 相机平移 + 共面透视 + 偏心紧凑体积（≤ `300×400 px`）**：绝不居中占据整屏！手表自然偏心 anchored 于左下腕部，桌面展台自然偏心 anchored 于右侧桌面；物理标靶与浮空窗体共享同一 `SlamPlanePose` 与 `makeSlamProjector(basis, head)`（含 `head.camM` 平移），**外窗框、四角 L 锚标与内部内容严格共面同透视倾角与消失点**，入眼投影面积严控在 `~270×205 px`（≤ `300×400`），6DoF 左右绕看呈现完全不同的 3D 侧面墙体与真 3D 体积经纬宠物视差。
   - **单时刻单模块 · 用户自由编辑与切换**：手表（`launcher / jobs / service / notify` + 自定义入口）、展台（`pet` 真 3D 体积宠物 / `widget` 用户自定义微件看板 / `notify` 通知流），绝不同时堆砌。

### S.4 组件解剖（以三个关键组件为例）

**GlanceCapsule（360×56，中心俯角 −7.5°）**

```
 x0=220                                                    x1=580
 ┌─[lead 32px]─[primary]──────────[secondary]────────[trail]─┐
 │   ↱        120 m              右转 · 樱花通               │  nav
 │ ↱120 ·   妈妈  今晚回家吃饭吗？                           │  notify（导航退为残影）
 │   ◯       便利店内 · 步行 2 分钟                          │  answer（天青）
 │   🎙︎      附近的公共洗手间…                               │  listening（breath）
 └────────────────────────────────────────────────────────────┘
 规则：只有一个 primary；≤ 12 个汉字；无边框；内容切换 = motion.morph
```

**MapSandbox（Z-PANEL-R，2.5D 航向对齐）**：标题（caption, tertiary）→ 等轴发丝网格（ghost）→ 线框建筑（tertiary，无填充）→ 路线（vector 3px）→ 用户楔形（primary）→ 目标环 + 距离（title）。**禁止**：底板、卫星图、POI 图标堆叠。

**ThreadView（消息模板）**：发件人（caption, tertiary）/ 对方消息（body, primary，左对齐）/ 我方消息（body, secondary，右对齐 + 2px vector 竖标）/ 最多 4 条 / 底部 ChipRow。**禁止气泡**。

### S.5 Surface 生命周期

```mermaid
stateDiagram-v2
    [*] --> Hidden
    Hidden --> Dot: 系统推送(P1-P3)
    Hidden --> Line: 系统推送(P1-P2 且安全时刻)
    Dot --> Line: 上滑 / 转头对准 / 安全时刻到来
    Line --> Dot: TTL 6s
    Line --> Card: 用户单击 / 上滑（Pull）
    Card --> Stage: 用户单击“打开”
    Stage --> Card: 下滑
    Card --> Line: 下滑
    Line --> Hidden: 下滑
    Dot --> Shelf: 30s 后归档
    Hidden --> Card: 仅 P0
```

`lumen-kit.js` 的 `shell.mount()` 会拒绝任何“系统推送到 Card/Stage”的 Surface（P0 除外），并记录 `PUSH_ABOVE_LINE` 违规。

### S.6 App 容器契约（开放生态如何接入）

第三方内容进入眼镜只有两种方式：

1. **模板化（推荐，覆盖 ~85% 场景）**：App 只提供**数据**（消息、文章分块、帖子树、媒体、矢量场景），由系统模板（`ThreadView` / `ChunkReader` / `TreeView` / `MediaStage` / `VectorStage`）负责光学排版。App 获得一致的体验与免费的 APL 合规。
2. **自由画布（特殊 WebApp）**：App 在 `Z-STAGE` 内自绘，但输出必须经过系统的**光学变换通道**：白底→透明（亮度反相映射）、高光压缩 0.75、边缘羽化、APL Governor 实时限幅；违规帧由系统降增益而非由 App 自律。

WebApp（如 Instagram Web、YouTube、News 站点）通过 `OpticalAdapter` 声明自己使用哪种模板、映射哪些指环手势、步态时如何退化（§9.2）。这就是未来开放生态的**接入协议雏形**。

### S.7 参考内核（Reference Kernel）

| 模块 | 内容 |
|---|---|
| `createLumen(tokens, canvas)` | 只接受 tokens.json；任何 token 外取值直接抛错 |
| `P`（原语） | `text` `glyph` `dot` `ring` `hair` `path` `pill` `brackets` `arc` `media` —— 每次绘制都登记包围盒，供 Zone Guard 检查 |
| `components` | §S.3 全部 30 个受控系统 / 俯仰 / A2UI / 标靶窗口与舞台组件 + 每个组件的契约元数据（层、zone、状态、APL 代价、Tier） |
| `project6DoF` / `offset3DoF` | 6DoF 全景/世界坐标投影（含 ±3° 头锥驻留判定）与 3DoF 懒跟随偏移（±8° 死区） |
| `shell` | 分层渲染（L0→L3）、按层独立开关、推拉规则、速度羽化、磷光动效、毛玻璃反例对比、违规收集 |
| `measureAPL()` | 全分辨率线性亮度均值 |
| `drawAnatomy()` | 把 Zone 与四层归属绘制为结构解剖叠加 |

---


## 3. 视觉语言：Luminescent Calm（发光的安静）

### 3.1 美学关键词与反关键词

| ✅ 要 | ❌ 不要 |
|---|---|
| 发光书法：细而稳的线、清晰的字、留白即现实 | 毛玻璃 / 灰色实心卡片（在光波导上=白雾，致盲 + 漏光） |
| 亮度分层（同一色相 3 档亮度） | 紫色霓虹、赛博朋克辉光、彩色发光描边 |
| 极少的色彩，**色彩 = 语义** | 图标堆砌的 Bento 网格、App 图标墙（Launcher 思维） |
| 磷光衰减式出现/消失 | 滑入、弹跳、视差、旋转、粒子 |
| 数字用等宽数字（tabular nums） | 装饰性渐变、阴影（加色显示中阴影=不存在） |
| 媒体“漂浮于现实”（黑位透明 + 边缘羽化） | 媒体带硬边亮框（亮矩形 = 视野里的窗户） |

### 3.2 色彩 Token（发光强度以“线性显示强度 0–1”定义，不是 sRGB 外观）

**墨（Ink）—— 唯一的中性色，只有亮度三档：**

| Token | 值 | 强度 | 用途 |
|---|---|---|---|
| `ink.primary` | `#EDF6F9` | 0.92 | 主信息：距离、发件人、标题 |
| `ink.secondary` | `#EDF6F9` | 0.60 | 辅助：街道名、摘要 |
| `ink.tertiary` | `#EDF6F9` | 0.36 | 结构：分隔细线、刻度、次要元数据 |
| `ink.ghost` | `#EDF6F9` | 0.16 | 羽化态 / 占位 / 进度底轨 |

**信号（Signal）—— 色彩只携带语义，每屏同时出现 ≤ 2 种：**

| Token | 值 | 语义 | 规则 |
|---|---|---|---|
| `signal.vector` | `#34D399` 翡翠 | 方向、路线、"往这走" | 导航、路径、可前往目标 |
| `signal.memory` | `#FBBF24` 琥珀 | Agent 主动、记忆、时间 | 主动提示、提醒、“你之前想去” |
| `signal.intel` | `#38BDF8` 天青 | AI 生成内容、空间智能 | Intelligence UI 面板、语音回答 |
| `signal.alert` | `#FB7185` 玫红 | **仅安全** / 不可逆操作 | 来车、跌落风险、删除确认 |

**品牌色（第三方 App）**：禁止大面积使用。品牌识别只允许出现在 **≤ 24×24px 的单色字形**上，饱和度降至 ≤ 60%（如 Instagram 渐变 → 单色玫红字形；WhatsApp 绿 → 统一并入 `signal.vector` 的亮度档）。

> ⚠️ 加色混合会改变感知色相：翡翠绿压在蓝天上会偏青。模拟器的合成器必须真实呈现这一现象（§4.1），设计评审要在 3 种环境下检查语义色是否仍可区分。

### 3.3 字体与排版（33.3 PPD 下的光学尺寸）

| Token | 尺寸 | 角高 | 字重 | 用途 |
|---|---|---|---|---|
| `type.hero` | 44px | 1.32° | 500 | 导航距离、时间等关键数字 |
| `type.title` | 30px | 0.90° | 500 | 标题、发件人 |
| `type.body` | 24px | 0.72° | 450 | 正文、摘要（最常用） |
| `type.caption` | 20px | 0.60° | 500 | **下限**，仅限数字和 ≤ 6 字标签 |

- 字体：`Inter`（拉丁，`font-feature-settings: "tnum","ss01"`）+ `Noto Sans SC`（中文）。
- **日光字重补偿**：环境 > 10,000 lux 时全体 +100 字重（细笔画在强光下被冲淡）；< 50 lux 时 −50 字重并降低亮度（避免夜间光晕/晕染）。
- 行长：中文 ≤ 16 字 / 行，英文 ≤ 38 字符 / 行；单屏正文 ≤ 4 行（Tier 3 阅读模式 ≤ 7 行）。
- 字距 +1%；行高 1.35；禁止全大写长句、禁止斜体。

### 3.4 线条、形状与图形语法

- 线宽三档：`stroke.hair = 1px`（结构）、`stroke.base = 2px`（控件轮廓）、`stroke.vector = 3px`（路线/箭头）。
- 控件形态：**描边胶囊**（1.5–2px 描边，无填充）。选中态 = 描边亮度 0.36 → 0.92 + 内部 4% 微填充（唯一被允许的“填充”）。
- 图标：线性字形，24px 网格，2px 描边，**无填充**，同一屏 ≤ 3 个图标。
- 6DoF 物体高亮：**四角括号**（10px L 形）+ 1px 引线 + 标签；禁止整框描边、禁止高亮遮罩。
- 圆角：胶囊 = 高度/2；面板（仅 Tier 3）= 14px。

### 3.5 动效 Token（Phosphor Motion）

| Token | 参数 | 用途 |
|---|---|---|
| `motion.phosphorIn` | 180ms，opacity 0→1，scale 0.985→1，`cubic-bezier(0.2,0,0,1)` | 一切出现 |
| `motion.phosphorOut` | 320ms，亮度指数衰减（τ = 90ms），无位移 | 一切消失 |
| `motion.morph` | 240ms，同一容器尺寸/内容交叉淡化 | 胶囊内容切换（导航↔通知） |
| `motion.feather` | 连续映射，非动画：`α = 1 − 0.55·smoothstep(0.3, 1.4, v_m/s)` | 移动时非关键元素羽化（拓扑不变） |
| `motion.lazyFollow` | 临界阻尼弹簧 ω = 4 rad/s，死区 ±8° | 3DoF 侧架跟随 |
| `motion.focusMagnet` | 120ms，焦点环吸附，亮度 0.36→0.92 | 指环 1D 滑动选择 |
| `motion.breath` | 2.4s 周期，亮度 0.5↔0.8，**仅用于“正在聆听”** | 语音态唯一允许的循环动画 |

**禁止**：弹簧过冲 > 2%、任何 0DoF 文字的位移动画、同时 > 2 个元素在动、循环动画（`motion.breath` 除外）。

### 3.6 媒体渲染（Tier 3 专用 “Media in Reality”）

1. **黑位保留**：媒体中的暗部保持透明（不抬黑），让照片“漂浮”在现实中。
2. **高光压缩**：线性亮度上限 0.75，避免白色区域 bloom 与漏光。
3. **边缘羽化**：媒体矩形四边 12px 亮度渐隐，消除“亮窗户”硬边。
4. **APL 自适应**：媒体整体增益由 APL 预算反算（§4.3），而非固定亮度。

---

## 4. 光学引擎模型（模拟器“真实感”的核心）

### 4.1 波导合成方程（Optics Compositor Shader）

HUD 渲染到独立的 `800×600` 离屏缓冲（像素诚实，可测 APL），再与世界画面在**线性空间加色合成**：

$$
L_{eye}(x,y) = T_{wg}\cdot L_{world}(x,y) \;+\; U(x,y)\cdot L_{disp}\cdot I_{hud}(x,y)
$$

| 符号 | 含义 | 默认 |
|---|---|---|
| `T_wg` | 波导透过率（世界被轻微压暗） | 0.80 |
| `L_world` | 世界亮度（cd/m²）= 全景像素线性 Y × 场景白点 `L_white`（由环境预设决定） | 见 §4.2 |
| `I_hud` | HUD 线性强度 0–1（含色彩，逐通道） | — |
| `L_disp` | 显示入眼峰值亮度（nits） | 自动亮度：50–3000 |
| `U(x,y)` | 波导均匀性：中心 1.0 → 四角 0.80，并带 ±4% 色偏（模拟彩虹纹） | 可开关 |

最后统一做一次曝光 + 色调映射（ACES 近似）回 sRGB 显示。**关键：`#000` 的 HUD 像素对世界没有任何影响**；而任何“灰色底板”都会让整片现实发白——评审者会亲眼看到为什么毛玻璃是错的。

### 4.2 环境预设（Ambient Presets）

| 预设 | 照度 | 场景白点 `L_white` | 自动亮度 `L_disp` |
|---|---|---|---|
| `night` | 5 lux | 2 cd/m² | 50 nits |
| `indoor` | 300 lux | 80 cd/m² | 300 nits |
| `overcast` **（默认）** | 3,000 lux | 900 cd/m² | 1,200 nits（日常全天候户外基准） |
| `sunny` | 50,000 lux | 6,000 cd/m² | 3,000 nits（峰值，仍可能不够 → 触发易读性阶梯） |

### 4.3 APL（Average Picture Level）：一等公民指标

**定义**：`APL = mean(Y_linear(I_hud))` over 800×600，以百分比表示（全白 = 100%，全黑 = 0%）。
**实现**：每 4 帧把 HUD 缓冲降采样到 `100×75` 读回求均值（或 GPU mipmap 最低级）。

| 场景层级 | APL 预算 | 典型构成 |
|---|---|---|
| Tier 0 · 安静 | 0%–1% | 仅时间光点或全黑 |
| Tier 1 · 移动态 | **1%–8%**（硬上限 10%） | 一个胶囊 + 少量 6DoF 光点 |
| Tier 2 · 环境在场 | **5%–30%** | 侧轨微件 + 物体标签 + 通知行 + 偶发智能面板 |
| Tier 3 · 沉浸消费 | **25%–55%** | 媒体舞台 + 侧轨元数据 |

**APL Governor（预算守门员）算法**：

```
每帧：measured = APL(hudBuffer)
若 measured > budget.max 持续 > 300ms，按顺序降级，直到回到预算内：
  1. P3 环境微件 → 羽化至 ink.ghost
  2. P2 通知/卡片 → 折叠为“行”，再折叠为“光点”
  3. Tier 3 媒体增益 → 每步 −15%（下限 0.4）
  4. 仍超标 → 发出 devtools 警告 "APL_BUDGET_BREACH"（视为设计缺陷，CI 失败）
永不降级：P0 安全信息
```

### 4.4 易读性阶梯（Legibility Ladder）

每个文字元素渲染前，从世界亮度图（`LuminanceMap`，64×48 低分辨率）采样其包围盒下的背景亮度 `L_bg`，计算：

$$
CR = \frac{T_{wg}L_{bg} + L_{text}}{T_{wg}L_{bg}}
$$

要求：`ink.primary` 的 `CR ≥ 2.0`，`ink.secondary` 的 `CR ≥ 1.5`。不达标时依次：
1. 提高 `L_disp`（受 APL × 功耗约束）；
2. 在 **同一 zone 内**向更暗区域偏移（如从天空移到地面，最多 ±40px）；
3. 字重 +100；
4. 降级为**语音播报** + 胶囊仅显示 1 个字形。

### 4.5 社交漏光指标（Eye-Glow）

`Glow = APL × L_disp × k_leak`（`k_leak` 默认 0.03）。Devtools 显示为“旁人可见度”温度条。设计目标：在对话场景（检测到对面有人说话）中 Glow 维持在“低”档。

---

## 5. 交互语法（Interaction Grammar）

### 5.1 输入映射（全模拟器统一，下游不得自创）

| 物理输入 | 模拟器键位 | 语义 | 规则 |
|---|---|---|---|
| 指环前/后滑 | `←` `→` / 滚轮 | 1D 焦点移动 / 翻页 | 永远只有一条焦点轴 |
| 单击 | `Space` | 确认 / 展开（行 → 卡片） | 唯一的“提交”手势 |
| 双击 | `Space×2` | App 次要动作（点赞 ❤） | 不可用于破坏性操作 |
| 长按 | 按住 `V` | 低语（Push-to-Whisper） | 松开即发送意图 |
| 下滑 | `↓` / `Esc` | 返回 / 收起 | 回退栈深度 ≤ 2 |
| 下滑并保持 1s | 按住 `Esc` | **全部静默**（APL → 0，“Panic Clear”） | 任何状态下有效 |
| 上滑 | `↑` | 拉出（Pull）：光点 → 行 → 卡片 | 用户主动拉取的唯一入口 |
| 头部转动 | 鼠标拖拽 / 陀螺仪 | 瞥见 3DoF 侧架、对准 6DoF 物体 | — |
| 头锥驻留 | 中心 ±3° 停留 600ms | **仅揭示标签**（非破坏性） | 驻留永不提交任何操作 |
| 离合器 | `C` | 接管/切换布局形态（§7.3） | — |
| 沉浸档位 | `1` `2` `3` | 3 档沉浸锁 | — |

**禁止**：点头/摇头手势（行走中误触发率高）；驻留确认；三级以上菜单；需要双手的操作。

### 5.2 信息到达阶梯：Dot → Line → Card

这是全系统最重要的交互节奏：**系统只能推（Push）到它被允许的那一级，更高一级必须由用户拉（Pull）。**

| 级别 | 形态 | APL 增量 | 谁能触发 |
|---|---|---|---|
| `Dot` 光点 | 6px 语义色点，位于 `Z-EDGE` 或胶囊左端 | ~0.05% | 系统可推（P1–P3） |
| `Line` 行 | 胶囊 / 底部单行：字形 + ≤ 16 字 Agent 摘要 | ~1–3% | 系统可推（P1–P2，且需“安全时刻”） |
| `Card` 卡片 | 多行 + 操作胶囊 / 智能面板 | ~4–15% | **仅用户拉取**（P0 除外） |
| `Stage` 舞台 | Tier 3 全舞台 | 25–55% | 仅用户显式进入 |

自动收敛：`Line` 6s 无交互 → `Dot`；`Dot` 在 Notification Shelf 中保留，不再闪烁。

### 5.3 优先级与打断矩阵

| 优先级 | 例 | Tier 1 移动 | Tier 2 在场 | Tier 3 沉浸 |
|---|---|---|---|---|
| P0 安全 | 来车、路口红灯、跌落 | 立即 Line（可占 `Z-TOP`）+ 音 | 立即 | 立即，暂停媒体 |
| P1 时效 | 转弯、车将到站、会议 2 分钟后 | Line（替换胶囊） | Line | Dot（+ 轻触感） |
| P2 个人 | 家人消息、日程变更 | 仅“安全时刻”Line，否则 Dot | Line | Dot（侧轨计数） |
| P3 环境 | 天气、附近地标、群消息 | Dot | Dot / 微件 | 静默入架 |
| P4 推广 | 任何广告/促销 | **永不** | **永不** | **永不** |

**安全时刻（Safe Moment）**：步行中，距下一个导航动作 > 50m、不在过街、步速稳定 > 3s、未在对话中。

### 5.4 节流（Attention Budget）

- 移动态：新到达 ≤ 1 次 / 4s；同时可见 Line ≤ 1；超出进入队列。
- 在场态：同时可见 Line ≤ 2，微件 ≤ 3。
- 沉浸态：外部打断 ≤ 1 次 / 60s（P0/P1 除外）。

---

## 6. 三层场景 × 服务视觉语法

### 6.1 Tier 1 · 移动态「边走边用」（APL 1%–8%）

**原则：One Slot While Moving —— 移动时只有一个信息槽（`Z-CAPSULE`），内容轮流占用，绝不堆叠。**

| 服务 | 形态 | 视觉规格 |
|---|---|---|
| **导航** | 胶囊 + 路口前 30m 的 6DoF 地面箭头 | 胶囊：左侧 3px 翡翠转向字形 / `type.hero` 距离（tnum）/ `ink.secondary` 街名。地面：3 个翡翠 V 形人字纹，α 0.5，仅在动作前 30m 出现，过路口后磷光衰减 |
| **向导（Tour）** | 6DoF 地标光点 | 6px `ink.secondary` 点 + 1px 竖引线；头锥驻留 600ms → 揭示 `type.body` 名称 + 1 行事实；单击 → 语音讲解，停下后“结晶”为 Tier 2 卡片 |
| **通知** | 胶囊变形（morph） | 安全时刻：胶囊 240ms 交叉淡化为 `发件人字形 · Agent 摘要`，4s 后回到导航；非安全时刻：胶囊左端琥珀/白色 Dot |
| **主动提示** | `Z-EDGE` 琥珀面包屑 | 6px 琥珀点 + 24px 弧线指向相关方位（如“你收藏的书店在右侧 40m”）；转头对准 → 变 Line |
| **语音助手 + Intelligence UI** | 胶囊转写 + `Z-INTEL` 微缩面板 | 长按 V：胶囊变为 `motion.breath` 聆听态 + 实时转写；回答 = 胶囊 1 行（天青）+ `Z-INTEL` 190×160 **航向朝上**微地图（只画路线 + 目标点，APL ≤ 4%）；停下后自动展开为完整 2.5D 沙盘 |

**移动态禁止**：`Z-CLEAR` 内任何文字；视频；> 1 行文字；任何需要阅读 > 1.5s 的内容（Oulasvirta：步行注意力爆发 0.5–4s）。
**羽化而非切换**：步速上升时非关键元素按 `motion.feather` 连续变暗，**布局拓扑不变**，杜绝抖动。

### 6.2 Tier 2 · 环境在场型轻服务（APL 5%–30%）

**情境**：用户静止（坐在咖啡馆窗边、公园长椅、博物馆展品前），**注意力仍主要在现实**。设备提供“陪伴式”的低声信息层。

**原则：Periphery Speaks, Center Listens —— 中心属于现实和被注视的物体，信息住在外围。**

| 服务 | 形态 | 视觉规格 |
|---|---|---|
| **常驻微件** | `Z-RAIL` 3DoF 侧架（懒跟随） | 每个微件 = 1 个 `type.hero` 数字 + 1 个 `type.caption` 标签，无边框（如 `14:20 / 下个会议 40′`、`18° / 雨 16:00`）；≤ 3 个；默认 `ink.secondary`，转头瞥见时升至 `ink.primary` |
| **物体增强** | 6DoF 四角括号 + 标签 | 仅对“头锥对准 ≥ 600ms”的物体出现；标签在物体外侧，引线 1px；内容 ≤ 2 行（如画作名 + 年份；咖啡豆产地）|
| **通知行** | 底部单行（`Z-CAPSULE` 位置） | `字形 · 发件人 · 摘要`，6s 后收敛为 Dot；上滑拉出卡片（含 3 个快捷回复胶囊）|
| **主动低语** | 琥珀行 + 二元操作 | 如 `离开时间 · 5 分钟后 → 1 号线`；单击 = 接受（展开路线），下滑 = 忽略；Agent 记录忽略以学习 |
| **Intelligence UI** | 语音触发的能力面板 | 回答 1 行 + 能力面板 ≤ 360×260，置于 `Z-RAIL` 侧或下方，**不进入 Z-CLEAR**；如“附近洗手间”→ 2.5D 沙盘（航向对齐，翡翠路线，目标距离）|

**APL 5%–30% 的构成参考**：3 个微件（~2%）+ 1 个物体标签（~1.5%）+ 1 条通知行（~2%）≈ 5.5%；拉出智能面板（沙盘线框 + 文字）≈ +8–15%；上限 30% 由 Governor 守护。

### 6.3 Tier 3 · 沉浸式消费与开放娱乐（APL 25%–55%）

**情境**：沙发、火车座位、等候区。用户主动进入，设备成为一个开放的内容终端。
**原则：Content Floats, Chrome Vanishes —— 内容漂浮在现实里，界面外壳消失；元数据退到侧轨。**

**通用框架**：`Z-STAGE` 主舞台（3DoF 姿态锁定，可用 `C` 离合器在“舞台 / 画中现实 PiR 小窗”间切换）+ `Z-RAIL` 元数据 + 指环 1D 翻页。
**行走检测**：持续 6s 步态 → 媒体暂停，音频继续，舞台收为 `Z-INTEL` 位置的 PiR 小窗（160×90，APL ≤ 6%）。

| App | 800×600 光学布局 | 指环交互 | 关键视觉规则 |
|---|---|---|---|
| **Instagram** | 4:5 媒体 360×450，略低于中心；作者 + 1 行文案在媒体下方 `ink.secondary`；Stories 进度 = 媒体顶部 1px 发丝线 | 前滑下一条；双击点赞（玫红字形 400ms 磷光绽放）；单击展开评论（侧轨 3 条）| 无顶栏/底栏/图标栏；媒体按 §3.6 处理；不显示“推荐”标签 |
| **WhatsApp** | **无气泡**：对方消息左对齐 `ink.primary`，我方右对齐 `ink.secondary` + 2px 翡翠竖标；最多 4 条可见 | 长按 = 低语听写（实时转写，松开后 1.2s 预览，下滑取消）；上滑 = 3 个 Agent 快捷回复胶囊（描边，无填充）| 白色气泡 = APL 炸弹，严禁；语音消息 = 1 条波形线 |
| **News** | 语义块卡片：`type.title` 标题 + 3 条 Agent 摘要 + 来源字形；阅读模式分页（每页 ≤ 7 行），**不滚动** | 前/后滑翻页；单击进入全文分块；长按问“这条新闻和我有什么关系？”| 阅读进度 = 底部 `ink.ghost` 发丝线；图片按 §3.6 |
| **Reddit** | 帖子 + 2 级评论树；层级用 1px `ink.tertiary` 缩进竖线；投票为 tnum 数字 | 前后滑 = 同级切换；单击 = 下钻子级；下滑 = 上一级 | 永不展开 > 2 级；“展开更多”= 语音摘要 |
| **TikTok** | 9:16 → 300×533 居中竖列；作者/点赞/评论数竖排于右侧 `Z-RAIL`（纯数字 + 小字形）；字幕在媒体底部内侧 | 前滑下一条；双击点赞；长按 = 暂停 + 询问“这是哪里？”（触发 Intelligence UI）| 音频优先；日光下建议 `globalDimming`；媒体增益受 APL ≤ 55% 约束 |
| **Mini-Games** | **矢量发光街机**：线框图形、单色 + 1 信号色，APL 常 ≤ 15% | 头部姿态（1 轴转向）+ 指环单键；或 6DoF 桌面棋盘（Burst，锚定真实桌面）| 单局 ≤ 3 分钟；步态检测 → 自动暂停；禁止全屏实心色块 |

> 生态原则：第三方 App 不是被“禁用”，而是被**光学翻译**。模拟器中每个 App 都应声明一个 `OpticalAdapter`（§9.2），负责把 Web/移动内容重映射到 Lumen 规则，这也是未来真实 WebApp 生态的接入规范雏形。

---

## 7. 上下文状态机与控制权（防抖动）

### 7.1 状态

```mermaid
stateDiagram-v2
    [*] --> Quiet
    Quiet --> Locomotion: 步态 ≥10 步 且 >6s
    Locomotion --> Ambient: 静止 >8s（施密特回滞）
    Ambient --> Locomotion: 步态 ≥10 步 且 >6s 且 未被会话锁定
    Ambient --> Immersive: 用户显式进入App 或 档位3
    Immersive --> Ambient: 下滑返回 / 档位1-2
    Immersive --> ImmersivePiR: 步态 >6s（媒体暂停，PiR小窗）
    ImmersivePiR --> Immersive: 静止 >8s 且 用户单击恢复
    Locomotion --> Burst6DoF: 地标讲解 / 复杂路口
    Ambient --> Burst6DoF: 物体增强 / 桌面游戏
    Burst6DoF --> Ambient: 90s 自动结晶为3DoF卡片
    Quiet --> Ambient: 任何用户输入
```

### 7.2 防抖四件套（下游必须全部实现并有单测）

1. **施密特回滞**：进入 Locomotion 需 `≥10 步 && >6s`；退出需静止 `>8s`。速度噪声序列不得造成状态翻转。
2. **会话锁（Active Session Lock）**：用户正在交互（最近 10s 内有输入、正在听写、卡片已拉出）时，**禁止任何自动布局变形**，只允许 `motion.feather` 改亮度。
3. **连续羽化**：速度只驱动亮度（连续量），不驱动拓扑（离散量）。
4. **离合器提示胶囊（Clutch Pill）**：当系统“想要”切换形态时，不直接切换，而是在胶囊左侧出现 `ink.tertiary` 小提示“切换到步行视图？”，单击确认；3s 未理会即消失，系统保持原状。

### 7.3 三档沉浸锁（用户最终控制权）

| 档位 | 名称 | 含义 |
|---|---|---|
| `1` | 现实优先 | 永不进入 Tier 3；P2 只到 Dot |
| `2` | 自动（默认） | 按状态机运行，切换需离合器确认 |
| `3` | 沉浸锁定 | 即使检测到步态也不自动收起（但 P0 仍穿透；速度 > 2 m/s 时强制 PiR）|

**控制权立场**：**系统建议，用户拍板；安全例外。** 自动化负责“准备好”，用户负责“切过去”。

---

## 8. 模拟器基础架构（5 层解耦）

```mermaid
flowchart TB
    subgraph L5["L5 输入仿真 Input Emulator"]
        KB["键盘/鼠标 → 指环手势"]
        HP["头部姿态: 拖拽 / DeviceOrientation"]
        VO["语音: 长按V + 脚本化转写"]
    end
    subgraph L3["L3 上下文与注意力引擎 Context Engine"]
        GAIT["步态检测 + 施密特回滞"]
        SM["状态机 + 会话锁 + 离合器"]
        ATT["注意力预算 + 打断矩阵"]
        APLG["APL Governor"]
    end
    subgraph L4["L4 服务与App注册表 Service Registry"]
        T1["Tier1: Nav / Guide / Notify / Proactive / Voice-Intel"]
        T2["Tier2: Widgets / ObjectTags / Whisper"]
        T3["Tier3: OpticalAdapters (IG/WA/News/TikTok/Reddit/Games)"]
    end
    subgraph LK["Lumen Kit (HUD 渲染原语 + Tokens + Zone Guard)"]
    end
    subgraph L2["L2 光学合成 Optics Compositor"]
        HUD["800×600 HUD 离屏缓冲"]
        WG["波导合成 Shader"]
        APLM["APL / Glow / CR 计量"]
    end
    subgraph L1["L1 世界画布 World Canvas"]
        PANO["等距柱状全景 (three.js 球体)"]
        TRAJ["轨迹播放: 步行/停留/转向 + 步态起伏"]
        LUM["LuminanceMap 64×48"]
        TILES["v2: Google 3D Tiles / Street View 适配器"]
    end
    SCN["Scenario Script (JSON 时间轴)"] --> L3
    SCN --> L1
    L5 --> L3
    L3 --> L4
    L4 --> LK --> HUD
    L1 --> WG
    HUD --> WG
    WG --> APLM --> APLG
    LUM --> LK
```

### 8.1 技术选型

| 关注点 | 选择 | 理由 |
|---|---|---|
| 构建 | Vite + TypeScript（strict） | 下游模型最熟悉，热更新快 |
| 世界渲染 | three.js（全景球 + 可选 3D Tiles） | 生态成熟；`3DTilesRendererJS` 可接 Google Photorealistic 3D Tiles |
| HUD 渲染 | **Canvas2D 到 800×600 离屏缓冲**（Lumen Kit 封装） | 像素诚实，APL 可测；**HUD 禁止用 DOM 叠加**（DOM 无法计量 APL、无法真实加色合成）|
| 合成 | WebGL 全屏 Quad + 自定义片元着色器 | 线性空间加色、均匀性、bloom |
| 状态 | 纯 TS 状态机（无框架），事件总线 | 可单测、确定性回放 |
| 模拟器外壳 UI | 普通 DOM（控制面板、Devtools）| 只在“眼镜外”使用 |
| 测试 | Vitest（逻辑）+ Playwright（APL 快照）| — |

### 8.2 世界素材策略（分阶段）

| 阶段 | 素材 | 移动感实现 |
|---|---|---|
| MVP | Poly Haven CC0 等距柱状 HDRI/全景（街道、咖啡馆、室内）| 同一全景内“推镜 + 步态起伏（±0.6° pitch，1.8Hz）”，路点间交叉淡化切换全景 |
| v1 | Street View 全景链（需 API Key，遵守 ToS）| 沿路线逐全景跳转 |
| v2 | Google Photorealistic 3D Tiles / CesiumJS | 连续行走，真实 6DoF 视差 |

浏览器视口：旁观模式采用等效人眼自然视场的 **60° 对角旁观相机（48°H × 36°V，≈38mm 镜头）**，而非会严重压缩中心、拉伸边缘的 90° 广角透视；眼镜 30° 显示区在旁观视口内占中心 **50% 宽 × 50% 高（`400×300` @ `800×600`，`0.5×` 线性箱滤降采样）**，既还原真实佩戴时的入眼等效屏幕大小，又保证 6DoF 锚点亚像素对齐。提供“**30° 眼镜视角**”与“**60° 旁观视角**”两种模式；显示区虚线边框仅为调试叠加，真实眼镜中不可见。

### 8.3 目录结构

```
Beeper-OS/
├── AGENTS.md                  # 下游模型必读：规则、裁决顺序、禁止清单
├── docs/
│   ├── SPEC.md                # 本文
│   └── adr/                   # 架构决策记录
├── design/
│   └── tokens.json            # 唯一视觉真相源（颜色/字体/动效/zone/APL 预算）
├── src/
│   ├── contracts/             # 类型契约（已提供，禁止随意修改）
│   ├── world/                 # L1 PanoramaEngine, TrajectoryPlayer, LuminanceMap, adapters/
│   ├── optics/                # L2 HudBuffer, WaveguideCompositor, shaders/, meters/
│   ├── context/               # L3 GaitDetector, StateMachine, SessionLock, Clutch, AttentionGovernor, AplGovernor
│   ├── services/              # L4 registry + tier1/ tier2/ tier3/(adapters per app)
│   ├── lumen/                 # Lumen Kit: primitives, zones, motion, legibility
│   ├── input/                 # L5 RingEmulator, HeadPose, VoiceEmulator
│   ├── scenarios/             # *.scenario.json
│   └── devtools/              # APL 曲线、Zone 叠加、事件日志、Glow 温度条
└── tests/
    ├── unit/                  # 防抖、Governor、打断矩阵
    └── visual/                # 每个场景关键帧的 APL / CR 快照断言
```

---

## 9. 关键契约（摘要；完整版见 `src/contracts/*.ts`）

### 9.1 Surface（一切可见物的唯一抽象）

```ts
type Tier = 0 | 1 | 2 | 3;
type Priority = 'P0' | 'P1' | 'P2' | 'P3';          // P4 不存在于类型系统中
type Level = 'dot' | 'line' | 'card' | 'stage';
type Anchor =
  | { dof: 0; zone: ZoneId; offset?: [number, number] }
  | { dof: 3; yawDeg: number; pitchDeg: number }
  | { dof: 6; world: { e: number; n: number; u: number } | { headingDeg: number; pitchDeg: number; distanceM: number } };

interface SurfaceSpec {
  id: string;
  serviceId: string;
  priority: Priority;
  level: Level;                 // 当前级别；系统只能推到 maxPushLevel
  maxPushLevel: Exclude<Level, 'stage'>;
  anchor: Anchor;
  allowedTiers: Tier[];
  aplEstimate: number;          // 0–1，声明值；Governor 以实测为准
  ttlMs?: number;               // line 默认 6000 → 收敛为 dot
  semantic: 'vector' | 'memory' | 'intel' | 'alert' | 'neutral';
  render: (ctx: LumenContext) => void; // 只能调用 Lumen Kit 原语
}
```

### 9.2 OpticalAdapter（第三方 App 光学翻译层）

```ts
interface OpticalAdapter {
  appId: 'instagram' | 'whatsapp' | 'news' | 'tiktok' | 'reddit' | 'minigame' | string;
  layout: 'media-4x5' | 'media-9x16' | 'thread' | 'chunk-reader' | 'tree' | 'vector-game';
  aplBudget: [min: number, max: number];        // 必须落在 [0.25, 0.55]
  gestures: Partial<Record<RingGesture, AppAction>>;  // 只能映射 §5.1 中定义的手势
  onGait(): 'pause-to-pir' | 'audio-only' | 'continue';
  brandGlyph: { svgPath: string; maxSaturation: 0.6 };
}
```

### 9.3 Scenario Script（确定性回放）

```json
{
  "id": "A-street-walk",
  "world": { "panoramas": ["street_01", "street_02"], "ambient": "sunny" },
  "trajectory": [
    { "t": 0,  "action": "stand", "headingDeg": 90 },
    { "t": 4,  "action": "walk",  "speed": 1.3, "toWaypoint": "wp_cross" },
    { "t": 40, "action": "stop",  "reason": "crosswalk" }
  ],
  "events": [
    { "t": 12, "type": "notification", "priority": "P2", "app": "whatsapp", "from": "妈妈", "summary": "晚上回家吃饭吗？" },
    { "t": 18, "type": "proactive", "priority": "P3", "summary": "你收藏的书店在右侧 40m", "anchor": { "dof": 6, "headingDeg": 120, "pitchDeg": -2, "distanceM": 40 } },
    { "t": 26, "type": "voice", "utterance": "附近的公共洗手间在哪", "intel": { "panel": "map-sandbox", "target": "wc_01" } }
  ],
  "assertions": [
    { "atT": 14, "expect": { "tier": 1, "aplMax": 0.08, "visibleLines": 1, "noTextInZone": "Z-CLEAR" } }
  ]
}
```

---

## 10. 场景剧本（模拟器的“真实用户画布”）

| 剧本 | 环境 | 低 / 中 / 高信息密度切片 | 必须展示的服务 |
|---|---|---|---|
| **A · 街头步行** | 晴天街道（sunny） | 低：只有导航胶囊；中：+ 通知变形 + 书店面包屑；高：语音问洗手间 → 微地图 | 导航、向导、通知、主动、语音 + Intelligence UI |
| **B · 咖啡馆窗边** | 室内 + 窗外阴天（indoor/overcast） | 低：3 个侧轨微件；中：+ 杯子/窗外建筑物体标签 + 消息行；高：拉出沙盘 / 快捷回复卡片（≤ 30%）| 微件、物体增强、通知、主动低语、Intelligence UI |
| **C · 夜晚沙发** | 暗室（night） | 低：WhatsApp 线程；中：News 分块阅读 / Reddit 树；高：TikTok / Instagram 媒体舞台 / 矢量小游戏 | 6 个 OpticalAdapter；夜间亮度与 Glow 控制 |
| **D · 过渡剧本** | A → B → C 串联 | 验证状态机：走进咖啡馆（Locomotion → Ambient，含回滞）、起身离开时正在看 TikTok（→ PiR）| 防抖、会话锁、离合器、档位 |

---

## 11. 下游执行规则

### 11.1 裁决顺序（冲突时）

`安全（P0）` > `现实可见性（Z-CLEAR / APL 上限）` > `用户控制权（离合器/档位/Panic Clear）` > `易读性（CR）` > `信息完整性` > `美观` > `功能丰富度`

### 11.2 硬性禁止清单（CI 可检测项标 🤖）

1. 🤖 HUD 内出现 tokens.json 之外的颜色值。
2. 🤖 HUD 内字号 < 20px。
3. 🤖 任何场景关键帧 APL 超出所属 Tier 预算。
4. 🤖 Tier 1 状态下 `Z-CLEAR` 内存在文字像素。
5. 🤖 面积 > 2% 视场的实心填充（亮度 > 0.1）——Tier 3 媒体舞台除外。
6. 🤖 速度噪声测试序列导致状态翻转。
7. 用 DOM 叠加实现 HUD；使用 `backdrop-filter`、阴影、渐变底板。
8. 紫色/霓虹辉光、彩色发光描边、App 图标墙、Launcher 网格。
9. 驻留确认、点头手势、> 2 级回退栈。
10. 自行发明新手势、新颜色、新 zone（需先提交 ADR）。

### 11.3 分阶段任务与验收标准

| 阶段 | 内容 | 可并行 | 验收标准（DoD）|
|---|---|---|---|
| **P0 骨架** | 仓库、tokens.json、contracts、AGENTS.md | — | ✅ 已由本轮完成 |
| **P1 世界** | 全景球、头部姿态（拖拽/键盘）、轨迹播放、步态起伏、LuminanceMap | 与 P2/P3/P4 并行 | 60fps @1080p；轨迹按脚本确定性回放；LuminanceMap 与画面亮度一致 |
| **P2 光学** | HUD 缓冲、波导 Shader、环境预设、APL/Glow/CR 计量、两种视角 | 并行 | 全黑 HUD 时世界仅乘 `T_wg`；全白 HUD → APL = 100% ±1%；sunny 下灰色卡片明显“发雾” |
| **P3 Lumen Kit** | 原语（Text/Glyph/Capsule/Hairline/Brackets/Media/Dot）、Zone Guard、动效、易读性阶梯 | 并行 | 只能从 tokens 取值；Zone 越界抛错；动效时长与 token 一致 |
| **P4 上下文** | 步态、状态机、会话锁、离合器、档位、注意力预算、APL Governor | 并行 | 防抖单测通过；Governor 降级顺序正确；P0 永不降级 |
| **P5 Tier 1** | 导航、向导、通知变形、面包屑、语音 + 微地图 | P1–P4 后 | 剧本 A 全部断言通过；APL ≤ 8% |
| **P6 Tier 2** | 微件、物体标签、通知行、主动低语、Intelligence 面板 | 与 P5 并行 | 剧本 B 断言通过；APL ∈ [5%, 30%] |
| **P7 Tier 3** | 6 个 OpticalAdapter | 与 P5/P6 并行（按 App 拆分给多个模型）| 剧本 C 断言通过；APL ∈ [25%, 55%]；步态 → PiR |
| **P8 剧本与 Devtools** | 剧本 D、时间轴拖动、APL 曲线、Zone 叠加、录屏导出 | P5–P7 后 | 可一键回放 A–D 并导出视频 |
| **P9 视觉 QA** | Playwright 关键帧快照 + 设计评审清单 | 最后 | 所有 🤖 规则 CI 绿灯 |

### 11.4 设计评审清单（人工，每个 PR 必答）

- [ ] 在 `sunny / indoor / night` 三种环境下截图，语义色仍可区分？
- [ ] 去掉所有颜色后，层级仍然靠亮度成立？
- [ ] 移动中是否有任何需要 > 1.5s 阅读的内容？
- [ ] 是否存在系统“推”到 Card 的路径（P0 以外）？
- [ ] 媒体是否有硬边亮框？
- [ ] 动效是否只是“光的出现与衰减”？

---

## 12. 本轮交付物

| 交付物 | 位置 | 说明 |
|---|---|---|
| 本规范 | 本文件 → 已复制为 `Beeper-OS/docs/SPEC.md` | 宪法 |
| 视觉样板 | [lumen_styleboard.html](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/afb420cb-fc08-4ced-b921-e724565159b8/lumen_styleboard.html) | 加色合成 + 实时 APL 的 3 场景 × 3 密度参考（不是模拟器本体）|
| 设计 Token | [tokens.json](file:///home/antigravity/cherrychocolate/Beeper-OS/design/tokens.json) | 唯一视觉真相源 |
| 类型契约 | [src/contracts/](file:///home/antigravity/cherrychocolate/Beeper-OS/src/contracts) | Surface / Anchor / OpticalAdapter / Scenario / Context |
| 交接手册 | [AGENTS.md](file:///home/antigravity/cherrychocolate/Beeper-OS/AGENTS.md) | 下游模型角色 Prompt + 规则 |

## 13. 参考资料（本轮新增）

- Kress, B. *Optical Architectures for Augmented-, Virtual-, and Mixed-Reality Headsets* (SPIE, 2020) —— 波导透过率、均匀性、漏光。
- Gabbard, Swan et al. "Usability Engineering for AR: Employing User-Based Studies to Inform Design" (IEEE TVCG 2008) & "Active Text Drawing Styles for Outdoor AR" (ISMAR 2007) —— 户外 AR 文字对比度与绘制样式。
- Erickson et al. "Exploring the Limitations of Environment Lighting on Optical See-Through HMDs" (SUI 2020) —— 环境照度对 OST 可读性的影响。
- Oulasvirta et al. CHI 2005（步行注意力碎片）；Rzayev et al. 2018；arXiv:2505.09047（OST-HWD 位置）；Lages & Bowman IUI 2019；Lu et al. IEEE VR 2020（Glanceable AR）。
- Android XR AI Glasses Design Guidelines；Meta Ray-Ban Display 设计指南（底部锚定、浅回退栈、按需相机）。
- Poly Haven（CC0 全景素材）；NASA-AMMOS `3DTilesRendererJS`；Google Map Tiles API（Photorealistic 3D Tiles）。
