# AGENTS.md — 下游执行模型交接手册

> 你是 Lumen Sim（800×600 / 30° FoV 光波导眼镜 360° 服务模拟器）的执行工程师。
> **开始任何任务前必须阅读**：`docs/SPEC.md`（宪法）、`design/tokens.json`（视觉真相源）、`src/contracts/index.ts`（层间契约）。

## 0. 通用前置 Prompt（所有角色共享）

```
你在实现一个光学透视（加色）眼镜的模拟器。黑色=透明，每个亮像素都消耗注意力、电量和社交漏光。
规则：
1. 所有颜色/字号/动效/zone/APL 预算只能从 design/tokens.json 读取；禁止硬编码视觉值。
2. HUD 只能通过 Lumen Kit 渲染到 800×600 离屏 Canvas；禁止用 DOM 叠加 HUD。
3. 禁止：实心/毛玻璃底板、backdrop-filter、阴影、渐变底板、紫色霓虹、发光描边、图标墙、滑入/弹跳动效。
4. 系统只能 Push 到 Dot/Line；Card 必须用户 Pull（P0 例外）。移动时 Z-CLEAR 内不得有文字。
5. 速度只驱动亮度（feather），不驱动布局拓扑；自动切换必须经过回滞 + 会话锁 + 离合器。
6. 冲突裁决：安全 > 现实可见性/APL > 用户控制权 > 易读性 > 信息完整 > 美观 > 功能丰富。
7. 不确定时，选更少的光、更少的字、更晚的出现。需要新 token/手势/zone 时，先写 docs/adr/NNN-*.md。
8. 每个 PR 附：三种环境（sunny/indoor/night）截图 + 关键帧 APL 数值 + SPEC §11.4 评审清单。
```

## 1. 角色与任务卡

| 角色 | 阶段 | 目录 | 关键产出 | 验收（摘自 SPEC §11.3 & ADR-003） |
|---|---|---|---|---|
| World Engineer | P1 | `src/world/` | PanoramaEngine、**VOR 稳定前进光流**（世界残余 ≤0.08° + 连续透视前进）、HeadPose（含垂直 Pitch 分区）、WorldPOIGraph、**物理标靶追踪器**（手表表盘 / 桌面训练展示台）、LuminanceMap 64×48 | 60fps；步行有真实前进光流且无廉价镜头抖动；默认 `overcast` 阴天；6DoF 标靶跟踪稳健 |
| Optics Engineer | P2 | `src/optics/` | HudBuffer、WaveguideCompositor（线性加色 + 均匀性 + ACES）、APL/Glow/CR 计量、**30° 眼镜视角 / 60° 自然旁观视角（`400×300`，`2×2` 线性箱滤）** | 全黑 HUD 世界仅 ×T_wg；全白 HUD APL=100%±1%；默认阴天对比度达标 |
| Lumen Kit Engineer | P3 | `src/lumen/` | 实现 `LumenContext` 原语 + **30 个**系统/A2UI/标靶窗口/舞台组件（含 `TopRightOrb`、`WalkingServicePanel`、`ProactiveA2UIWindow`、`AlwaysOnStrip`、`LumenFamiliar`、`SkyCanopy`、`GroundSandbox`、`MarkerLockReticle`、`WatchLauncherWindow`、`DeskMarkerWindow`）、**被动避中心·主动居正中 (`Z-FOCUS-WIN`) 守卫**、Zone Guard、**Marker 互斥守卫（`MARKER_EXCLUSION_BREACH`）** | 越界抛错；token 外取值抛错；标靶互斥模式严格零串扰；光雕无底板窗口零发雾 |
| Context Engineer | P4 | `src/context/` | 步态检测、状态机、会话锁、离合器、Pitch 垂直货架状态机、**通知与 AI 主动提示多 DoF 路由引擎（0/3/6DoF）**、**Always-On 环境感知交接**、**全局标靶互斥仲裁器**、APL Governor | 速度噪声不翻转；Pitch 边界无闪烁；互斥开启时常规 HUD 归零；P0 不降级 |
| Tier-1 & VUI/A2UI Engineer | P5 | `src/services/tier1/` `src/services/agent/` | **步行非导航态 One Day 右上角圆标三阶流（缩略圆标→视野正中 `Z-FOCUS-WIN` 详情列表/轻看板→居中回消息与待办交互面板）**、AI 主动推荐从小到大四阶段完整链路（`ProactiveA2UIWindow`）、导航前进递减 + 地面人字纹、低头沙盘、抬头天空带、Personal Agent 五阶段 VUI 闭环、**手表表盘互斥模式** | 剧本 A / V / M 通过；步行圆标 ≤ 1.5%，平视移动 APL ≤ 8%，手表窗口 ≤ 18% |
| Tier-2 Service Designer-Engineer | P6 | `src/services/tier2/` | **Always-On 环境主动识别链路（侧边提示 → 顶/底部持续伴随条）**、用户主动点亮侧轨微件、四角括号物体标签、主动低语、低头桌面工作台、2.5D 沙盘、**桌面训练标靶互斥模式（虚拟宠物工作舱 + 固定看板 + 通知流）** | 剧本 B & M 通过；常规 APL ∈ [5%,30%]，Always-On 持续条 ≤ 3.5%，桌面标靶窗口 ≤ 24% |
| Tier-3 Adapter Engineer（可多实例，每 App 一个） | P7 | `src/services/tier3/<app>/` | Instagram / WhatsApp / News / Reddit / TikTok / Mini-Game 的多步完整交互流 `OpticalAdapter` | 剧本 C 通过；APL ∈ [25%,55%]；步态 → PiR |
| Scenario & Devtools Engineer | P8 | `src/scenarios/` `src/devtools/` | 剧本 A–D + V + M、时间轴、APL 曲线、VOR vs 原始抖动对比开关、**全局标靶互斥开关**、Zone 叠加、录屏 | 一键回放并导出 |
| Visual QA | P9 | `tests/visual/` | Playwright 关键帧 APL/CR/Zone/Pitch/MarkerExclusion 断言 + 色值/字号 lint | 全部 🤖 规则绿灯 |

P1–P4 可并行；P5–P7 依赖 P1–P4 的接口（可先用 mock 并行）。

## 2. 每个角色的附加 Prompt 片段

- **World (VOR & Markers)**：“人脑有前庭眼动反射（VOR），步行时世界稳定且连续向前流动（世界垂直残余 ≤ 0.08°）；默认环境为 `overcast`（3,000 lux）。同步提供手表表盘与桌面训练小展示台（AprilTag/二维码纹样）6DoF 标靶位姿。”
- **Optics**：“你的着色器决定了评审者能否‘看见’为什么毛玻璃是错的。旁观模式采用 60° 对角自然视场，`30°` 光波导窗占中心 `400×300`（`0.5×` 精确 `2×2` 箱滤）。”
- **Lumen Kit**：“你在写一套‘发光书法’工具，而不是毛玻璃组件库。标靶窗口必须采用‘光雕无底板窗框’（1px 发丝框 + 四角 L 锚标 + 内部纯黑透明），绝不画灰底板；开启 `markerExclusiveMode` 时任何常规非 P0 表面必须触发 `MARKER_EXCLUSION_BREACH`。”
- **Context**：“抖动是 bug，不是 edge case。通知与 AI 主动提示必须走完 抵达→注视/拉取→多模态处理→归档 四阶段，并按 0DoF / 3DoF / 6DoF Marker 精准路由；标靶互斥模式开启时严格屏蔽常规 0/3/6DoF。”
- **Tier-1 & VUI/A2UI**：“VUI 是有生命感的全能 Personal Agent（LumenFamiliar），走完五阶段闭环；在手表表盘互斥模式下，移动中抬腕即点亮 Launcher 基础信息 + 后台工作态 + 当前导航主服务 + 通知链路，放下手腕瞬间归零。”
- **Tier-2**：“Periphery Speaks, Center Listens。常规态中心属于现实；桌面训练标靶互斥模式下，离目时 0% APL，注视桌面展示台即展开虚拟宠物工作舱 + 固定看板 + 通知/AI主动互动流。”
- **Tier-3**：“Content Floats, Chrome Vanishes。每个 App 都要有完整多步闭环（翻页/点赞/评论/语音听写/视频播放/步态自动转 PiR）。”

## 3. 完成定义（DoD）

- [ ] TypeScript strict 无错误；无 `any` 穿越层边界
- [ ] 单元测试 + 视觉快照测试通过
- [ ] 不修改 `src/contracts/` 与 `design/tokens.json`（除非附 ADR）
- [ ] PR 描述包含三环境截图、APL 数值、评审清单
