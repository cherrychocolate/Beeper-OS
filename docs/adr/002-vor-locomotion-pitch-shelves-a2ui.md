# ADR-002: VOR Perceptual Locomotion, Default Overcast Lighting, Pitch-Gated Vertical Shelves, and Embodied VUI × A2UI Protocol

- **Status**: Accepted
- **Date**: 2026-12-03
- **Supersedes**: `tokens.context.gaitBob` (0.6° raw camera pitch bob) and `sunny` default outdoor preset in ADR-001 / SPEC v1.0.

## Context

User evaluation of the v1.0 workbench revealed four high-leverage perceptual and product-experience gaps:
1. **Unnatural Camera Shake vs. Human VOR Stabilization**: Raw sinusoidal `±0.6°` camera pitch oscillation makes the desktop viewport look like shaky handheld video rather than human vision. In reality, the human **Vestibulo-Ocular Reflex (VOR)** and cortical motion stabilization keep the perceived world remarkably steady while walking, while strong **forward optical flow** conveys locomotion progress.
2. **Default Ambient Calibration**: `sunny` (50,000 lux) represents an extreme worst-case stress test rather than the daily baseline. Everyday outdoor evaluation should default to **`overcast` (3,000 lux)** while retaining `sunny / indoor / night` presets for stress testing.
3. **Under-Utilized Vertical Hemisphere (`Pitch`)**: With a `30° FoV` (`24°H × 18°V`), keeping straight-ahead (`Z-CLEAR`) clear severely limits complex spatial surfaces (such as a full multi-block tactical map). Natural vertical neck pitch (read directly from IMU, zero eye-tracking required) unlocks two ergonomic auxiliary shelves: **Look Up (`Sky Canopy`)** and **Look Down (`Ground / Tabletop Plane`)**.
4. **Full-Loop Embodied VUI × A2UI Experience**: Voice interaction must not jump instantaneously to a static one-liner. It must act as an all-purpose Personal Agent with a living optical presence (**Lumen Familiar**), complete multi-phase choreography (Summon → Streaming Voice Input → Thinking/Tool Execution → Synchronized TTS Audio + Visual Digest → Rich Interactive A2UI Surface), and rich domain boards (Weather, Cited News with clickable source drill-down, Directly Playable Video Tutorials with chapters, and Ranked Places synced with Mini-Map & 6DoF World Beacons).

## Decisions

### 1. VOR Perceptual Locomotion Model
- Replace naive `gaitBob: 0.6°` camera bounce with **VOR-stabilized forward locomotion**:
  - **World Forward Optical Flow**: Continuous 3D perspective translation along the route axis at velocity `v` (m/s), with street geometry, crosswalks, awnings, and 6DoF waypoints advancing realistically and route distances counting down in real time.
  - **VOR World Residual**: World pitch oscillation is damped to `≤ 0.08°` (`vorLocomotion.worldResidualPitchDeg`) so the real world remains perceptually stable.
  - **Optional Micro-Parallax**: 0DoF glass-locked HUD elements may exhibit at most `≤ 1.5px` critically damped slip relative to VOR-stabilized reality (or zero with IMU electronic stabilization). A devtools toggle allows comparing *Raw Camera Shake* vs. *Human VOR*.

### 2. Default Ambient = `overcast`
- Set `optics.defaultAmbient = "overcast"` (`3,000 lux`, `sceneWhiteNits: 900`, `displayNits: 1200`). All primary outdoor scenarios open in `overcast` unless specifically testing `sunny` glare or `night` bloom.

### 3. Pitch-Gated Vertical Spatial Shelves (`Sky / Horizon / Ground`)
- Partition vertical head pitch into three **mutually exclusive** ergonomic bands (`horizonAlpha = 1 - smoothstep(8°, 13.5°, |pitch|)` — by `|pitch| ≥ 13.5°`, all horizon UI disappears completely with zero ghost overlap; only `P0 SafetyBanner` penetrates):
  - **`Sky Canopy` (`Pitch ≥ +11°`, full at `+17°`) — Upper Hemisphere Bias (`y: 44..294`, horizontal width `704px`)**: Wide macro compass ribbon, overcast sky precipitation radar arc, ambient time, and next agenda horizon. **Lower 51% (`y: 294..600`) stays completely clear** so building rooflines, street signs, and pedestrians remain unobstructed.
  - **`Horizon Corridor` (`-11° < Pitch < +11°`)**: Primary reality corridor (`Z-CLEAR` / `Z-CORE` strictly protected).
  - **`Ground / Tabletop Plane` (`Pitch ≤ -11°`, full at `-17°`) — Lower Hemisphere Bias (`y: 184..568`, horizontal width `704px`)**:
    - Expands horizontally across `88%` of the display width AND claims the vacated bottom capsule area (`y` down to `568`), while deliberately leaving the **upper 31% (`y: 0..184`) completely clear** as a forward peripheral safety window and matching natural eye-head downward synergy.
    - *Navigation / Map / Exploration*: Unfurls **`GroundSandbox`** (multi-block 2.5D tactical isometric map, distance rings, numbered POIs, live emerald route).
    - *Stationary Desk / Café*: Unfurls a **Tabletop Companion Workspace**.
    - *Safety Interlock*: Active `P0` alert suppresses GroundSandbox and penetrates `Z-TOP`.

### 4. Embodied VUI (`Lumen Familiar`) × Declarative A2UI Protocol + Audio Complementarity
- Introduce **`LumenFamiliar`** (`Z-FAMILIAR`, `APL ≤ 0.4%`): an optical harmonic orb with expressive micro-gaze dots supporting 7 states (`dormant`, `summoned`, `listening`, `thinking`, `speaking`, `pointing`, `confirm`).
- Standardize **5-Phase VUI Turn Choreography**: `summon` (earcon + wake) → `listening` (live token-by-token transcript + voice amplitude rings) → `thinking` (inward orbital ring + tool status) → `responding` (**TTS audio + concise complementary text + progressive A2UI board reveal + Familiar pointing arc**) → `followup` (interactive ring scrub / source drill-down / chapter jump / route handoff).
- Standardize **4 Reference A2UI Components**: `A2UIWeatherBoard`, `A2UICitedBrief` (interactive source citations), `A2UIVideoPlayer` (live playable dark-native tutorial with chapters + gait-to-PiR), `A2UIPlaceMap` (ranked recommendations synced with heading-up minimap & 6DoF world beacons).
- **Audio–Visual Complementarity Law**: TTS speaks natural conversational guidance while A2UI displays structured data/controls — never read raw tables or duplicate identical long copy across voice and HUD.

### 5. VUI × A2UI Spatial Tracking Modes (`0DoF` vs. `3DoF Gimbal` vs. `3DoF Off-Axis / Scene-Anchor`)
- Standardize four explicit VUI tracking modes in `tokens.vuiTracking` and `VUITrackingMode`:
  1. **`0dof-hud` (Head-Locked)**: Rigid HUD lock for rapid scanning in high-hazard locomotion.
  2. **`3dof-gimbal` (Asynchronous Lazy-Follow Gimbal)**: Critically damped 2nd-order spring with a `±4°` yaw / `±2.5°` pitch comfort deadzone and configurable follow stiffness (`ω ∈ [0.9, 5.5] rad/s`). Micro-head movements leave the UI calm in space; deliberate head turns make the A2UI glide asynchronously behind and settle gently.
  3. **`3dof-pocket` (Off-Axis Spatial Pocket)**: Parks the A2UI board at `+20°` off-axis outside the `24°H` FoV so straight-ahead (`0°`) vision stays 100% unobstructed (`0%` board occlusion; only `EdgeCue` + `LumenFamiliar` glance reminds the user). Turning the head toward `+20°` smoothly reveals the board centered in the `30°` window.
  4. **`3dof-scene-anchor` (Scene-Location Anchor)**: Pins the A2UI board to the recognized real-world scene object/landmark azimuth & elevation (e.g., café storefront `+16°`, reading wall `−18°`, sky window `+18°, +8°`), turning `30° FoV` into a contextually anchored `120°` virtual hemisphere without eye tracking.

## Consequences

- `design/tokens.json` bumps to `2.0.0` with `vorLocomotion`, `pitchShelves`, `vuiTracking`, `familiar`, `audio`, and vertical/A2UI zones (`Z-SKY-CANOPY`, `Z-GROUND-SANDBOX`, `Z-A2UI`, `Z-FAMILIAR`).
- `src/contracts/index.ts` adds `PitchZone`, `FamiliarState`, `VUITurnPhase`, `VUITrackingMode`, `A2UIPayload`, `LocomotionKinematics`, `AudioCueSpec`, and 7 new `SystemComponentId` entries (23 total governed components).
- `src/lumen/lumen-kit.js` implements all 7 new components, exposes pitch-blending helpers, and supports surface-level 3DoF spatial offsets while keeping full Zone Guard & APL enforcement.
