# ADR-001: System Shell Four-Layer Framework, Core Gaze Guard (`Z-CORE`), and Stage Templates

- **Status**: Accepted
- **Date**: 2026-12-01

## Context

Downstream coding models implementing smart-glasses UIs tend to regress toward two failure modes:
1. Treating optical see-through HUDs like mobile screens or seated VR launchers (app icon grids, frosted-glass cards, arbitrary positioning).
2. Treating design handoffs as static reference images rather than an enforceable spatial UI shell with layer ownership, coordinate projection (`0DoF / 3DoF / 6DoF`), and push/pull lifecycle constraints.

## Decisions

1. **Four-Layer System Shell (`L0 World` → `L1 App` → `L2 Agent` → `L3 System`)**:
   - Home is Reality (`0%` light emission at rest; no desktop or icon launcher).
   - Third-party apps (`L1`) are confined strictly to `Z-STAGE` and `Z-RAIL-R` metadata via declarative `OpticalAdapter` Stage templates (`ThreadView`, `ChunkReader`, `TreeView`, `MediaStage`, `VectorStage`) or optically clamped Stage canvases.
   - Only `L3 System` (`P0` safety) may occupy `Z-TOP` or push directly above `line`.

2. **Refined FoV Guard Zones (`Z-CORE` and `Z-PANEL-R`)**:
   - Add `Z-CORE` (`cx=400, cy=300, r=100`, `±3°` foveal head-cone): prohibits all non-gaze-targeted text in both Tier 1 and Tier 2 (`WorldTag` on the actively dwelled real-world object is explicitly exempt).
   - Add `Z-PANEL-R` (`x=500, y=190, w=270, h=310`): dedicated Tier 2 user-pulled panel zone (e.g., 2.5D heading-aligned `MapSandbox`) that sits in the outer periphery without intruding into `Z-CORE`.
   - Widen `Z-CAPSULE` from `320px` to `360px` (`x=220..580, cy=550`) to accommodate CJK sender + summary digests at `24px` (`0.72°`) without clipping or wrapping.

3. **Dedicated `VectorStage` Template for Mini-Games**:
   - Open entertainment includes micro-arcade and tabletop Burst games (`layout: 'vector-game'`). Providing `VectorStage` as a first-class Stage template enforces wireframe luminous geometry (`ink` + at most 1 `signal` color, `APL ≤ 15%`) and automatic pause-to-PiR on gait detection.

## Consequences

- `design/tokens.json` and `src/contracts/index.ts` include `Z-CORE` and `Z-PANEL-R` in `ZoneId`, plus `ShellLayer` and `SystemComponentId` contracts.
- `src/lumen/lumen-kit.js` enforces these rules at runtime via `shell.mount()` and `shell.render()` Zone Guard checks.
