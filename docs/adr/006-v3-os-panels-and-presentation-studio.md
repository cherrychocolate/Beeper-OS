# ADR-006: V3 系统级 OS 面板（应用启动/看板/控制中心/通知中心）与白底工作室演示模式

- **状态**：Accepted（v3.0.0 · Local Staging）
- **日期**：2026-12-06
- **关联文档**：[`docs/SPEC.md`](./../SPEC.md) · [`docs/adr/004-live-multimodal-ai-and-6dof-slam.md`](./004-live-multimodal-ai-and-6dof-slam.md) · [`docs/adr/005-ergonomic-pitch-context-gating.md`](./005-ergonomic-pitch-context-gating.md)

---

## 1. 背景与 V3 升级目标

1. **跨端视觉一致性与白底工作台重构**：
   - 此前样式依赖宿主环境变量与黑白细线框按钮堆叠，在 Antigravity 预览与 Chrome 中表现不一致，且缺乏视觉焦点与操作引导。
   - V3 采用**纯净白底现代设计语言（Shadcn / Linear / Apple Studio Light 风格）**，锁定独立浅色工作室表面（`#F5F7FA` 底 + `#FFFFFF` 柔和层次卡片 + 精密钴蓝 `#2563EB` 主焦点），将 **800×600 光学视口** 置于视觉绝对核心，并提供清晰的一句话互动指引。
2. **补齐完整 OS 系统级面板（覆盖 0DoF / 3DoF / 6DoF 全空间模式）**：
   - 新增 **4 个受控光学组件**（受控组件总数 `32 → 36`），严守「纯黑透明、零毛玻璃、光雕发丝框与四角 L 锚标」光学宪法：
     - `AppLauncherPanel`：支持 **快捷启动（单行高频光环条）** 与 **常规启动（居中 6 应用光雕网格）**，可在 0DoF、3DoF 云台/侧角口袋、6DoF 手表/桌面标靶下无缝呼出并启动独立应用；
     - `DashboardOverlay`：个人轻量信息看板（天气 + 日程 + 后台任务 + 媒体/步态摘要），支持在 0DoF 居中、3DoF 侧边口袋/云台、6DoF 实体标靶共面平面上统一打开；
     - `ControlCenterPanel`：全局控制菜单与设备调控（入眼亮度 nits、神经网络人声/音效/静音、勿扰专注、防漏光隐私模式、空间 DoF 切换、电量续航）；
     - `NotificationCenterPanel`：统一通知聚合流（消息 / 日程 / AI 主动提示），支持快捷处理与一键清空（严格遵循 One Day 清空后 `0.00% APL` 零残留法则）。
3. **专注演示模式 (`Presentation Mode`)**：
   - 一键进入后隐藏顶部架构页签、框架说明、Zone 解剖与工程调试面板，将**光学模拟演示盘最大化至主视野（约 74% 宽）**，仅在右侧保留简洁白色设置面板（核心空间模式、场景切换、系统面板一键呼出与人声/环境光控制）；退出演示模式即可恢复完整工程 Styleboard。
