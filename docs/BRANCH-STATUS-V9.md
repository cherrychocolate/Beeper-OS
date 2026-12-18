# 分支工作说明：`feat/spatial-home-v9-familiar-os`

- **当前版本**：Lumen Spatial Home Studio **v9.0 (Living Familiar OS & Arcade Craft)**
- **当前状态**：✅ **v9.0 收尾完成，已通过 Playwright 13 场景实机验收（0 Console / WebGL Error），待评审合并至 `main`**
- **基线提交**：`417f02c`（`main`）
- **宪法合规**：`src/contracts/` 与 `design/tokens.json` 严格保持零修改；零全屏 2D 雨雪；零毛玻璃/实心 HUD 底板；800×600 镜片内零按键提示文字。

---

## 1. 本分支工作目标

将 30° FoV（`24°H × 18°V`，1.5m 焦平面）个性化空间首页从“静态主题表盘”全面演进为 **“活体系统 AI 伴侣操作系统（Living Familiar OS）+ 有机制深度的单键/左右空间微游”**：

1. 借鉴 `qianyiai/kurocat` 分层阻尼弹簧骨骼偶技术，根治 Snoopy 跑跳频闪与失真问题，实现 60fps 原画级丝滑连续动画。
2. 实现 **转头 / 步行视觉跟随**：转头 `|yaw| ≥ 6.5°` 或开启步行模式时，Snoopy 跃上红男爵双翼机侧倾滑翔跟随视场，回正自动返航。
3. 将 **系统 AI 助手能力（后台多任务进度、系统通知、待用户确认看板）** 原生融合进首页 IP 角色演出，遵循纯加色光雕无底板规范。
4. 升级空间微游深度：Pokémon 转身面向前方 + 1/2/3 格变距跳一跳；Christmas 单键香槟精密叠叠塔；Star Wars 1977 全息线框合成星球（Suika Merge）。
5. 保持 100% 离线单文件交付与 `watchface-studio.html` 仓库实时同步。

---

## 2. 已完成工作清单

### A. 动画引擎与原画资产（`assets/watchface/snoopy_cels/` & `assets/watchface/snoopy_rig/`）
- [x] 提取并校验 15 帧纯正查尔斯·舒尔茨原画透明 WEBP（屋顶小憩/雨伞/冬雪/苏醒/踢球等）及 7 组可驱动骨骼分件（`rig_head` / `rig_ear` / `rig_torso` / `rig_tail` / `rig_arm` / `rig_leg` / 透明镂空无白边 `snoopy_ace_clean`）。
- [x] 实现 KuroCat 风格 `kuroApproach`、`Spring1D`、`Spring2D` 二阶阻尼弹簧内核与 60fps 连续椭圆步态、垂耳惯性滞后、尾巴摇动、眨眼及起跳/落地挤压拉伸。
- [x] 修复退出微游钩子：`toggleMiniGame()` 与 `exitOverlay()` 统一调用 `world.stopGame()`，确保 `Esc`/`D` 退出时 Snoopy 完整跑回并跃上红狗屋、Pikachu 平滑转身重新面向用户。

### B. 活体系统 AI 伴侣层（`LumenAgentOS`）
- [x] 实现后台多任务进度栈（`thinking` → `working 0–100%` → `waiting_confirm` → `done`）、KuroCat 左右爪交替敲击脉冲与系统通知（`🔔`）。
- [x] 实现 **光雕无底板待确认看板**（`1px` 发丝框 + 四角 L 锚标 + 内部纯黑透明），支持画布直接点击 `[✓ 批准]` / `[✕ 稍后]` 以及键盘 `Y`/`N`/`Space` 处理，并触发伴侣庆祝反馈。
- [x] 完成 6 大 IP 主题伴侣锚点与专属联动（Snoopy 屋顶复古打字机飞纸、Pokémon 电火花共鸣、Christmas 树冠上方无遮挡悬浮、Gold Miner 绞盘微动与提灯晃动、Star Wars 左侧非遮挡避让槽、J.A.R.V.I.S. 神经语音球谐波联动）。
- [x] 将所有快捷键与 Agent OS / 转头跟随控制按钮（`⚡ 派发AI任务` / `⏳ 确认看板` / `🔔 通知` / `✈️ 转头跟随`）置于 800×600 光学镜片外部底部工作室带，镜片内零按键提示文案。

### C. 六大去模板化空间世界与单键微游升级（`watchface-studio.html`）
- [x] **Snoopy**：弹簧偶一镜到底 404 跑酷 + 转头/步行红男爵双翼机跟随 + 晴/雨/雪 `≤135px` 局域微生态。
- [x] **Pokémon**：待机面朝用户 → 开始游戏跃起转身面朝前方球台（退出转回）+ 1/2/3 格真实变距蓄力 + 金色加分台 + 越格双跳 + 落心跨区十万伏特。
- [x] **Christmas**：WebGL2 1,400 粒子圆形散景香槟金树 + 单键 **《香槟精密叠叠塔》**（余料物理剪切坠落、`PERFECT ×3` 自动拓宽）。
- [x] **Gold Miner**：纯加色黄铜地质等高线 + 真单摆煤油灯 + 经典放钩/TNT 星爆/气动收信光管。
- [x] **Star Wars**：1977 隐藏线 3D 死星 + X-Wing 翼态护盾简图 + `OptWedge` 外视场雷达 + **`←/→` + `Space` 1977 全息线框《合成星球》**（6 子步刚体碰撞，7 阶合成死星）。
- [x] **J.A.R.V.I.S.**：左侧曲面头盔弧 + 3D 球面 LIDAR 扫描波 + 实景 AR 锁焦框 + 神经语音球 Agent OS 联动。
- [x] 主入口 [`index.html`](../index.html) 挂载 `⌚ 1.5m 个性化表盘舱` 入口，[`docs/HOME-CUSTOMIZATION-SPEC.md`](./HOME-CUSTOMIZATION-SPEC.md) 与 [`docs/adr/007-spatial-home-face-customization-and-ring-interaction.md`](./adr/007-spatial-home-face-customization-and-ring-interaction.md) 同步更新至 v9.0。

---

## 3. 实机 QA 验收结果

- **测试方式**：Playwright Chromium（SwiftShader WebGL2）覆盖全部 13 个关键状态 + `file://` 离线单文件直开 + 直接点击确认看板审批按钮断言。
- **稳定性**：**0 Console Error / 0 Page Error / 0 WebGL Warning**。
- **APL 实测**：Snoopy 待机/跑跳 `1.1%`、双翼机跟随 `0.9%`、打字机执行 `1.4%`、光雕确认看板 `1.6%–1.9%`、Pokémon `2.1%`、Christmas 叠叠塔 `3.9%`、Star Wars 合成星球 `1.0%`、晴/室内/暗夜三照度 `1.2%–1.3%`，全部严格处于宪法安全预算内。

---

## 4. 后续可选演进（Next）

- 接入真实后台 Agent 事件流（WebSocket / MCP tool status）替换演示态脚本任务，实现真实任务进度与待确认审批闭环。
- 扩展更多 6DoF 手表/桌面标靶联动场景，与 `one-day.html` 主线进一步共享 `LumenAgentOS` 内核。
