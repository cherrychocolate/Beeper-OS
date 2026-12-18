# ADR-007: 30° FoV · 1.5m 空间首页（Spatial Home）v9.0 架构决策——KuroCat 弹簧骨骼偶、Living Familiar Agent OS 与单键空间微游工艺

- **状态**：Accepted（v9.0 · Living Familiar OS Edition）
- **日期**：2026-12-18
- **关联文档**：[`docs/SPEC.md`](./../SPEC.md) · [`docs/HOME-CUSTOMIZATION-SPEC.md`](./../HOME-CUSTOMIZATION-SPEC.md) · [`watchface-studio.html`](./../../watchface-studio.html)

---

## 1. 决策背景

v8.0 完成了去模板化与四层局域微天气体系，但后续实机体验与用户直评进一步指出四项高阶体验诉求：
1. **动画连贯性**：Snoopy 跑跳通过多张整图高频切换存在明显“抽搐闪烁”，缺乏 60fps 骨骼偶的物理呼吸感与连贯步态；
2. **空间跟随乐趣**：转头或步行时，首页 IP 若能跃上红男爵双翼机平滑跟随视野，将显著提升 30° FoV 空间生命感；
3. **首页 IP = 系统 AI 助手**：借鉴 `qianyiai/kurocat` 的伴侣操作系统范式，将后台 AI 多任务进度、系统通知与待用户确认看板自然融入首页 IP 表演，而非割裂的系统弹窗；
4. **微游深度与无干扰镜面**：Pokémon 跳一跳需补齐“待机面朝用户 → 开玩转身面朝前方球台”过渡与 1/2/3 格变距机制；新增更具单键/左右操控乐趣的「叠积木塔」与「合成星球」；彻底清除 800×600 镜片内的键盘提示文字。

## 2. 核心架构决策（v9.0）

1. **KuroCat 风格 60fps 阻尼弹簧骨骼偶引擎（`kuro_engine.js` + `assets/watchface/snoopy_rig/`）**：
   - 引入 `kuroApproach`、`Spring1D`、`Spring2D` 二阶阻尼谐振子，搭配从高精原画无损分离的 7 组纯正舒尔茨透明分件（`rig_head` / `rig_ear` / `rig_torso` / `rig_tail` / `rig_arm` / `rig_leg` / `snoopy_ace_clean`）；
   - 60fps 连续椭圆步态相角驱动双腿交替摆臂、垂耳惯性滞后、尾巴摇动、自动眨眼与起跳/落地挤压拉伸，彻底终结整图频闪；
   - 转头（`|yaw| ≥ 6.5°`）或步行态触发红男爵双翼机起飞，以 `Spring2D` 阻尼滞后与侧倾滚转（banking roll）跟随视线。
2. **活体系统 AI 伴侣层（`LumenAgentOS`）**：
   - 统一封装后台多任务堆栈（`thinking → working 0–100% → waiting_confirm → done`）、KuroCat 风格左右爪交替敲击脉冲（`leftTap` / `rightTap`）、系统通知（`🔔`）与 **光雕无底板待确认看板**（`1px` 细线框 + 四角 L 锚标 + 内部纯黑透明，零毛玻璃）；
   - 6 大主题通过 `getAgentAnchor()` 声明各自不遮挡主视觉与 `Z-CLEAR` 的伴侣锚点及专属情绪联动（如 Snoopy 架起花生复古打字机飞纸、J.A.R.V.I.S. 神经语音球谐波增强、Gold Miner 绞盘微动与提灯提示），支持画布直接点击或 `Y`/`N`/`Space` 一键审批。
3. **三层混合光学渲染管线（Backdrop + WebGL2 GPU 3D + 2× HiDPI Vector）与单键微游升级**：
   - 维持 `#bg-canvas` + `#gl-canvas`（`fovY = 18°` 纯加色 MSAA）+ `#ui-canvas`（2× HiDPI）三层管线与零全屏雨雪铁律；
   - **Pokémon**：平滑转身过渡（`turnAmt 0→1`）+ 真实蓄力映射变距（`jumpDist = 42 + charge * 238`，1/2/3 格距 + 金台 + 越格双跳）；
   - **Christmas**：单键「香槟精密叠叠塔」，含余料物理剪切坠落与 `PERFECT ×3` 自动拓宽；
   - **Star Wars**：`←/→` 连续步进（`onRingStep`）+ `Space` 投放的 1977 全息线框「合成星球」（6 子步 2D 刚体碰撞，7 阶合成死星）；
   - `toggleMiniGame()` 与 `exitOverlay()` 统一调用 `world.stopGame()`，确保退出微游时 Snoopy 完整小跑跃回屋顶、Pikachu 转身重新面向用户。
4. **镜片零操作文案 + 100% 离线单文件交付 + 宪法不可触碰红线**：
   - 所有快捷键提示与 Agent OS / 转头跟随演示按钮一律置于 800×600 镜片外部底部工作室条；
   - 内联全部 37 组资产，内置一键导出 100% 离线单文件 `lumen-spatial-home-v9.html`；
   - 严格不修改 `src/contracts/` 与 `design/tokens.json`。
