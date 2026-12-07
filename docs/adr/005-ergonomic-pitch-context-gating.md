# ADR-005: 俯仰垂直货架上下文隔离与人因角度阈值校准

- **状态**：Accepted（v2.3.0）
- **日期**：2026-12-06
- **关联文档**：[`docs/SPEC.md`](./../SPEC.md) · [`docs/adr/002-vor-locomotion-pitch-shelves-a2ui.md`](./002-vor-locomotion-pitch-shelves-a2ui.md) · [`docs/adr/004-live-multimodal-ai-and-6dof-slam.md`](./004-live-multimodal-ai-and-6dof-slam.md) · [`design/tokens.json`](./../../design/tokens.json)

---

## 1. 背景与人因审计结论

经过一整个真实佩戴日仿真审计，此前 v2.1 的垂直俯仰策略暴露出两项严重体验与安全短板：

1. **全局无条件挂载低头沙盘（严重串扰）**：
   - 此前 `GroundSandbox` 与 `SkyCanopy` 在所有 `Tier <= 2` 场景下全局生效。用户在 **Live AI 做饭低头看锅、智能说明书低头找螺丝孔、下棋低头看棋盘、步行非导航态低头看台阶** 时，都会被硬塞一张 `704×384 px` 的 2.5D 街道导航地图，既遮挡作业对象又构成步行踩空风险。
2. **俯仰与偏航触发角过浅/过累**：
   - `groundEnterDeg = -11°` 落入人类正常步行看前方 3–5 m 路面的自然视线角（`-8° ~ -14°`），极易误触频闪；
   - `skyEnterDeg = +11°` 易在看路牌/楼宇时误触发天空带；
   - 侧边口袋默认转头 `±20°` 略偏大，收紧至 `±18°` 可显著降低颈部重复扭转负荷。

---

## 2. 决策规范

### 2.1 垂直俯仰货架严格上下文门控 (`contextGated: true`)

| 当前服务上下文 | 低头行为 (`GroundSandbox`) | 抬头行为 (`SkyCanopy`) |
|---|---|---|
| **导航 / 找店 / 找洗手间**（`t1-nav`、`t2-sandbox`、`vui-cafe`、`t2-alwayson`） | 允许展开 `tactical-map` 2.5D 路线沙盘 | 室外场景允许展开指南针与降水预警 |
| **咖啡馆静坐环境在场**（`t2-ambient`） | 仅允许展开极简 `tabletop-dock` 桌面日程 | 室内不弹室外街道指南针 |
| **全部 6 个 Live AI 实景作业场景**（做饭 / 看展 / 导购 / 说明书 / 英语 / 博弈） | **严格禁用（0% 遮挡）**，下方视野 100% 归还锅具/零件/棋盘/下层货架 | **严格禁用**，上方视野留给高处展品与上层货架 |
| **非位置型 VUI & One Day 非导航步行**（天气 / 新闻 / 视频 / 步行读消息） | **严格禁用**，低头只为安全看路 | 仅室外步行态允许极轻抬头天气/时间瞥视 |

### 2.2 人因角度阈值校准（同步更新 `design/tokens.json` v2.3.0）

- `pitchShelves.horizonFadeStartDeg`: `8°` → **`14°`**
- `pitchShelves.horizonFadeEndDeg`: `13.5°` → **`21°`**
- `pitchShelves.skyEnterDeg / skyFullDeg`: `+11° / +17°` → **`+18° / +24°`**
- `pitchShelves.groundEnterDeg / groundFullDeg`: `-11° / -17°` → **`-22° / -28°`**（保留 `-14° ~ +14°` 绝对安全自然平视与看路走廊）
- `pitchShelves.horizonReturnDeg`: `8°` → **`13°`**（宽回滞防边界闪烁）
- `vuiTracking.offAxisPocket.defaultYawDeg`: `20°` → **`18°`**

### 2.3 VUI 居中卡片与底部胶囊去重法则

当 VUI 居中对话卡片（`placement = 'center'`）已完整展示结论时，底部 `GlanceCapsule` 不再重复播报同一句主结论，自动退让为单行操作微提示（`↑ 展开右侧详情 · ←/→ 切换 · Space 操作`），降低重复眼动与 APL 消耗。
