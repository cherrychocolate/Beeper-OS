# Lumen Sim (`Beeper-OS`)

**800×600 · 30° FoV (24°H × 18°V · 33.3 PPD) 全彩加色光波导眼镜 · 360° 空间智能服务模拟器 (v2.3)**

> **在线交互式体验（GitHub Pages）**：[https://cherrychocolate.github.io/Beeper-OS/](https://cherrychocolate.github.io/Beeper-OS/)  
> **核心信条**：光即墨水，现实即画布（`#000000` = 不发光 / 100% 透明）。Home = Reality（无图标桌面）。默认户外基准：`overcast`（阴天 3,000 lux）；步行仿真遵循人脑 VOR 视觉稳定 + 3D 连续前进光流；旁观视角采用等效人眼 60° 自然视场（`400×300`）。

## 核心特性（v2.3）

- **32 个受控光学组件内核（[`src/lumen/lumen-kit.js`](./src/lumen/lumen-kit.js)）**：零毛玻璃底板、零阴影渐变、严格 Zone Guard / APL 门禁与 4 层 System Shell 解剖。
- **居中优先 VUI 个人 AI 会话**：天气 / 核验早报 / 视频教程 / 咖啡找店默认于视野正中 `Z-FOCUS-WIN` 以紧凑可变高卡片呈现，按需展开右侧 `Z-A2UI` 详情翼；支持 3DoF 云台软跟随与 `±18°` 侧边口袋。
- **6 大实时多模态 Live AI 场景（内嵌神经网络中文人声）**：
  - 智能做饭（`195°C` 居中温控条 + 实时纠偏）/ 智能看展（去框垂直策展细线签）/ 智能导购（含糖&单价光学柱图）/ 智能说明书（居中横向硬件步进器）/ 实时英语学习（居中发音教练与评分环）/ 实时博弈辅助（超窄胜率槽 + 6DoF 最优箭头）。
  - 支持 **行为理解推荐 (`adaptive`)** 与 **向导领航 (`guide`)** 双服务模式、头部注视自动切换、三阶有机渐进披露（扫视轻标 → 驻足轻声画 → 声画同步逐拍讲解），内嵌 Microsoft Azure Neural TTS（晓晓 / 云希）。
- **真实 6DoF SLAM 空间立体标靶（手表表盘 / 桌面训练展台）**：偏心自然世界锁定、共面倾斜透视、投影严格控制 `≤ 300×400 px`、单模块可编辑与真 3D 线框虚拟宠物绕看视差。
- **人因校准与上下文门控（ADR-005）**：低头沙盘（`-22° ~ -28°`）仅在导航/找店/静坐场景启用，实景作业型 Live AI 与非导航步行严格 0 误触弹窗。

## 仓库结构

| 路径 | 职责 |
|---|---|
| [`index.html`](./index.html) | 开箱即用的全自包含 Lumen Sim 交互式光学工作台（GitHub Pages 部署入口） |
| [`watchface-studio.html`](./watchface-studio.html) | **30° FoV · 1.5m 空间首页与活体 AI 伴侣实验室 (v9.0)**（KuroCat 风格 60fps 弹簧骨骼偶 Snoopy + 红男爵双翼机转头跟随 + `LumenAgentOS` 后台任务/打字机/光雕确认看板 + 六大去模板化 IP 世界与单键微游：404 跑酷 / 变距跳一跳 / 香槟叠叠塔 / 黄金矿工 / 1977 全息合成星球 / J.A.R.V.I.S. LIDAR） |
| [`AGENTS.md`](./AGENTS.md) | 下游执行模型交接手册、角色任务卡（P1–P9）与裁决优先级 |
| [`docs/SPEC.md`](./docs/SPEC.md) | 系统 UI 框架宪法规范 |
| [`docs/HOME-CUSTOMIZATION-SPEC.md`](./docs/HOME-CUSTOMIZATION-SPEC.md) | 30° FoV / 1.5m 空间首页与活体 AI 伴侣设计宪法（v9.0） |
| [`docs/BRANCH-STATUS-V9.md`](./docs/BRANCH-STATUS-V9.md) | 当前分支 `feat/spatial-home-v9-familiar-os` 工作目标、进展状态与已完成工作清单 |
| [`docs/adr/001-system-shell-architecture.md`](./docs/adr/001-system-shell-architecture.md) | 四层系统壳、`Z-CORE` / `Z-PANEL-R` 分区与 Stage 模板决策 |
| [`docs/adr/002-vor-locomotion-pitch-shelves-a2ui.md`](./docs/adr/002-vor-locomotion-pitch-shelves-a2ui.md) | VOR 稳定前进光流、阴天默认基准与具身光灵 A2UI 协议 |
| [`docs/adr/003-marker-based-windows-and-proactive-chain.md`](./docs/adr/003-marker-based-windows-and-proactive-chain.md) | 多 DoF 主动链路、One Day 右上圆标、Always-On 伴随与 6DoF 标靶互斥窗口 |
| [`docs/adr/004-live-multimodal-ai-and-6dof-slam.md`](./docs/adr/004-live-multimodal-ai-and-6dof-slam.md) | 真实 6DoF SLAM 立体标靶、零残留圆标、多态可变高 Live AI 与居中优先 VUI |
| [`docs/adr/005-ergonomic-pitch-context-gating.md`](./docs/adr/005-ergonomic-pitch-context-gating.md) | 俯仰垂直货架上下文隔离与人因角度阈值校准（`-22°/+18°/±18°`） |
| [`docs/adr/007-spatial-home-face-customization-and-ring-interaction.md`](./docs/adr/007-spatial-home-face-customization-and-ring-interaction.md) | 空间首页 v9.0 架构决策：KuroCat 弹簧骨骼偶、Living Familiar Agent OS 与单键微游 |
| [`design/tokens.json`](./design/tokens.json) | 唯一视觉与人因真相源 v2.3 |
| [`src/contracts/index.ts`](./src/contracts/index.ts) | 五层解耦 TypeScript 接口契约 |
| [`src/lumen/lumen-kit.js`](./src/lumen/lumen-kit.js) | 系统 UI 框架参考内核 v2.3（32 个受控组件与线性 APL 计量） |
| [`src/scenarios/`](./src/scenarios/) | 剧本 A–D / V / M 验收定义 |
