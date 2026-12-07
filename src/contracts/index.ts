/**
 * Lumen Sim — core type contracts (v2.1.0 per ADR-001, ADR-002 & ADR-003).
 * These types are the handoff boundary between layers (see docs/SPEC.md).
 * Changing them requires an ADR in docs/adr/.
 */

// ───────── Geometry, Shell Layers, Pitch Shelves & Anchoring ─────────
export type Tier = 0 | 1 | 2 | 3;
/** P4 (promotional) intentionally does not exist in the type system. */
export type Priority = 'P0' | 'P1' | 'P2' | 'P3';
export type Level = 'hidden' | 'dot' | 'line' | 'card' | 'stage';
export type ShellLayer = 'world' | 'app' | 'agent' | 'system';
export type PitchZone = 'sky' | 'horizon' | 'ground';
/** Global mutually-exclusive spatial operating mode (ADR-003). */
export type SpatialOperatingMode = 'standard' | 'marker-watch' | 'marker-desk';
export type MarkerTargetKind = 'watch-face' | 'desk-stand';
export type MarkerTrackingPhase = 'searching' | 'acquiring' | 'locked' | 'lost';

export type ZoneId =
  | 'Z-CLEAR' | 'Z-CORE' | 'Z-CAPSULE' | 'Z-FAMILIAR'
  | 'Z-INTEL' | 'Z-PANEL-R' | 'Z-A2UI'
  | 'Z-SKY-CANOPY' | 'Z-GROUND-SANDBOX' | 'Z-MARKER-WIN' | 'Z-FOCUS-WIN' | 'Z-ORB-TR'
  | 'Z-EDGE-L' | 'Z-EDGE-R' | 'Z-RAIL-L' | 'Z-RAIL-R'
  | 'Z-STAGE' | 'Z-TOP';

export type Semantic = 'vector' | 'memory' | 'intel' | 'alert' | 'neutral';
export type InkLevel = 'primary' | 'secondary' | 'tertiary' | 'ghost';

export type SystemComponentId =
  | 'GlanceCapsule' | 'LumenFamiliar' | 'EdgeCue' | 'RailWidget'
  | 'TopRightOrb' | 'AlwaysOnStrip' | 'WalkingServicePanel' | 'ProactiveA2UIWindow'
  | 'LandmarkPin' | 'WorldTag' | 'PathChevrons'
  | 'LiveVisionTag' | 'LiveAIPanel'
  | 'MicroMap' | 'MapSandbox' | 'ChipRow'
  | 'SkyCanopy' | 'GroundSandbox'
  | 'A2UIWeatherBoard' | 'A2UICitedBrief' | 'A2UIVideoPlayer' | 'A2UIPlaceMap'
  | 'MarkerLockReticle' | 'WatchLauncherWindow' | 'DeskMarkerWindow'
  | 'ClutchPill' | 'SafetyBanner'
  | 'ThreadView' | 'ChunkReader' | 'TreeView' | 'MediaStage' | 'VectorStage';

export interface ComponentContract {
  id: SystemComponentId;
  layer: ShellLayer;
  zone: ZoneId | string | null;
  pitchZone?: PitchZone;
  markerExclusive?: boolean;
  dof?: 0 | 3 | 6;
  states: string[];
  maxPush: Exclude<Level, 'hidden' | 'stage'> | null;
  aplCost: string;
  tiers: Tier[];
  exemptCore?: boolean;
  rule: string;
}

export type WorldPoint =
  | { e: number; n: number; u: number }                              // local ENU metres
  | { headingDeg: number; pitchDeg: number; distanceM: number };    // panorama-relative

export type Anchor =
  | { dof: 0; zone: ZoneId; offset?: [number, number] }
  | { dof: 3; yawDeg: number; pitchDeg: number }                     // relative to smoothed body heading
  | { dof: 6; world: WorldPoint };

// ───────── VOR Perceptual Locomotion & World Semantics ─────────
export interface LocomotionKinematics {
  speedMps: number;
  distanceTraveledM: number;
  stridePhaseRad: number;
  /** Human VOR keeps perceived world rock-steady (<= 0.08 deg residual). */
  vorWorldPitchResidualDeg: number;
  /** Optional damped micro-parallax of 0DoF glass HUD (<= 1.5px). */
  hudMicroSlipPx: number;
  pitchZone: PitchZone;
  /** 0..1 smooth phosphor reveal factor for active sky/ground shelf. */
  pitchShelfReveal: number;
}

export interface WorldPOI {
  id: string;
  index: number;
  name: string;
  category: 'cafe' | 'bookstore' | 'restroom' | 'transit' | 'exhibit';
  distanceM: number;
  walkMin: number;
  bearingDeg: number;
  note: string;
  rating?: string;
  world: WorldPoint;
}

// ───────── Embodied VUI (Lumen Familiar) & Declarative A2UI Protocol ─────────
export type FamiliarState =
  | 'dormant' | 'summoned' | 'listening' | 'thinking' | 'speaking' | 'pointing' | 'confirm';

export type VUITurnPhase =
  | 'idle' | 'summon' | 'listening' | 'thinking' | 'responding' | 'followup';

export interface SourceCitation {
  id: string;
  index: number;
  publisher: string;
  title: string;
  publishedAt: string;
  excerpt: string;
  reliabilityNote: string;
  readerPages: string[][];
}

export interface VideoChapter {
  id: string;
  timeSec: number;
  timeLabel: string;
  title: string;
  cue: string;
}

export type A2UIPayload =
  | {
      kind: 'weather-board';
      location: string;
      tempC: number;
      condition: string;
      rainStart: string;
      bestWindow: string;
      hourly: { hour: string; tempC: number; rainPct: number }[];
    }
  | {
      kind: 'cited-brief';
      topic: string;
      verdict: string;
      bullets: string[];
      sources: SourceCitation[];
      focusedSourceIdx: number;
      openedSourceId?: string;
    }
  | {
      kind: 'video-tutorial';
      title: string;
      creator: string;
      durationSec: number;
      currentSec: number;
      playing: boolean;
      chapters: VideoChapter[];
      activeChapterIdx: number;
      pirMode?: boolean;
    }
  | {
      kind: 'place-recs-map';
      queryLabel: string;
      places: WorldPOI[];
      selectedIdx: number;
      navigatingId?: string;
    }
  | {
      kind: 'ground-sandbox';
      title: string;
      headingDeg: number;
      distanceToTurnM: number;
      pois: WorldPOI[];
      selectedPoiIdx: number;
    };

export type VUITrackingMode =
  | '0dof-hud'           // head-locked HUD (best for rapid scanning while crossing streets)
  | '3dof-gimbal'        // asynchronous lazy-follow gimbal with deadzone (silky spatial calm)
  | '3dof-pocket'        // off-axis spatial pocket (hidden at 0 deg; turn head to +20 deg to view)
  | '3dof-scene-anchor'; // anchored to recognized scene landmark/object azimuth & elevation

export interface VUITrackingState {
  mode: VUITrackingMode;
  gimbalYawDeg: number;
  gimbalPitchDeg: number;
  gimbalOmegaRadPerS: number;
  pocketAnchorYawDeg: number;
  pocketAnchorPitchDeg: number;
  /** True when the A2UI board is currently parked off-axis outside the 30 deg FoV. */
  boardOffAxisHidden: boolean;
  sceneAnchorLabel?: string;
}

export interface VUITurnState {
  turnId: string;
  phase: VUITurnPhase;
  familiarState: FamiliarState;
  tracking: VUITrackingState;
  voiceLevel: number;          // 0..1 live microphone / TTS envelope
  userTranscript: string;
  thinkingLabel?: string;
  spokenScript: string;        // conversational TTS (complementary, not verbatim table)
  visualDigest: string;        // <= 16 CJK chars in Z-CAPSULE
  a2ui?: A2UIPayload;
  audioActive: boolean;
}

export interface AudioCueSpec {
  earcon?: 'summon' | 'thinking' | 'cardReveal' | 'confirm' | 'alertP0' | 'markerLock';
  ttsUtterance?: string;
  duckMediaDb?: number;
}

// ───────── Notification & AI Proactive Chain + Exclusive 6DoF Marker Windows (ADR-003) ─────────
export type ProactiveChainStage = 'idle' | 'arrived' | 'focused' | 'action' | 'resolved';
export type ProactiveDeliveryDoF = '0dof' | '3dof-gimbal' | '3dof-pocket' | '6dof-marker';
export type VirtualPetWorkState = 'working' | 'alerting' | 'focus' | 'resting' | 'confirm';

export interface ProactiveEventItem {
  id: string;
  kind: 'notification' | 'ai-proactive';
  priority: Priority;
  senderOrSource: string;
  headline: string;
  detail: string;
  suggestedActions: string[];
  stage: ProactiveChainStage;
  deliveryDoF: ProactiveDeliveryDoF;
  routedMarker?: MarkerTargetKind;
  semantic: Semantic;
}

export interface BackgroundJobStatus {
  id: string;
  label: string;
  progressPct: number;
  state: 'running' | 'monitoring' | 'done' | 'needs-approval';
}

export type WatchMarkerSlot = 'launcher' | 'jobs' | 'service' | 'notify';
export type DeskMarkerSlot = 'pet' | 'widget' | 'notify';

export interface SlamPlanePose {
  /** 3D marker center in world meters (eye at [0,0,0], +X right, +Y up, +Z forward). */
  posM: [number, number, number];
  /** World plane yaw / backward tilt / roll in degrees. */
  yawDeg: number;
  tiltDeg: number;
  rollDeg: number;
  /** Physical width/height of the floating hologram plane in meters. */
  widthM: number;
  heightM: number;
  /** Vertical elevation above marker center in meters. */
  elevM: number;
  /** Back-frame normal offset & foreground content Z-parallax offset in meters. */
  backOffsetM: number;
  frontOffsetM: number;
}

export interface MarkerAnchorState {
  target: MarkerTargetKind;
  phase: MarkerTrackingPhase;
  worldYawDeg: number;
  worldPitchDeg: number;
  distanceM: number;
  confidence: number; // 0..1
  screenX: number;
  screenY: number;
  inFoV: boolean;
  slamPose?: SlamPlanePose;
  activeSlot?: WatchMarkerSlot | DeskMarkerSlot;
}

// ───────── Surfaces ─────────
export interface SurfaceSpec {
  id: string;
  serviceId: string;
  component?: SystemComponentId;
  layer: ShellLayer;
  priority: Priority;
  level: Exclude<Level, 'hidden'>;
  /** Highest level the system may push to; anything above must be pulled by the user (P0 excepted). */
  maxPushLevel: Exclude<Level, 'hidden' | 'stage'>;
  /** True when elevated by explicit user Pull (tap, swipeUp, pitch-dwell, marker gaze-lock, or voice query). */
  pulled?: boolean;
  anchor: Anchor;
  allowedTiers: Tier[];
  /** Declared estimate (0–1). The APL Governor acts on measured values. */
  aplEstimate: number;
  /** Line → Dot convergence; default from tokens.attention.lineTtlMs. */
  ttlMs?: number;
  semantic: Semantic;
  /** Critical surfaces are exempt from motion.feather. */
  critical?: boolean;
  render: (ctx: LumenContext, state: SurfaceRenderState) => void;
}

export interface SurfaceRenderState {
  level: Exclude<Level, 'hidden'>;
  /** 0–1 combined alpha from phosphor motion × feather × governor × pitch reveal. */
  alpha: number;
  focused: boolean;
  /** Projected HUD pixel position (resolved from Anchor by optics/projector). */
  screen: { x: number; y: number; visible: boolean };
}

/** Lumen Kit drawing surface. Implementations MUST only read values from design/tokens.json. */
export interface LumenContext {
  text(str: string, o: { x: number; y: number; type: 'hero' | 'title' | 'body' | 'caption'; ink?: InkLevel; semantic?: Semantic; align?: 'left' | 'center' | 'right'; zone?: ZoneId; maxW?: number }): number;
  glyph(name: string, o: { x: number; y: number; semantic?: Semantic; ink?: InkLevel }): void;
  capsule(o: { zone: ZoneId; w?: number; selected?: boolean }): void;
  hairline(o: { from: [number, number]; to: [number, number]; ink?: InkLevel }): void;
  brackets(o: { x: number; y: number; w: number; h: number; semantic?: Semantic }): void;
  dot(o: { x: number; y: number; semantic: Semantic; r?: number }): void;
  media(src: CanvasImageSource, o: { x: number; y: number; w: number; h: number; gain: number }): void;
  vector(path: Path2D, o: { semantic: Semantic; stroke?: 'hair' | 'base' | 'vector' }): void;
}

export type GuardViolationCode =
  | 'PUSH_ABOVE_LINE'
  | 'TIER'
  | 'ZONE_OVERFLOW'
  | 'TEXT_IN_CLEAR'
  | 'TEXT_IN_CORE'
  | 'APP_IN_SYSTEM_ZONE'
  | 'APL_BUDGET_BREACH'
  | 'MARKER_EXCLUSION_BREACH';

export interface GuardViolation {
  code: GuardViolationCode;
  id: string;
  msg: string;
}

// ───────── Input ─────────
export type RingGesture =
  | 'scrubForward' | 'scrubBack' | 'tap' | 'doubleTap'
  | 'holdStart' | 'holdEnd' | 'swipeDown' | 'swipeDownHold' | 'swipeUp';

export interface HeadPose {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  /** Optional 6DoF camera head translation in world meters [xRight, yUp, zForward]. */
  camM?: [number, number, number];
}

export type LiveAIMode = 'cooking' | 'museum' | 'shopping' | 'manual' | 'english' | 'copilot';

export interface LiveVisionAnchor {
  id: string;
  label: string;
  sub?: string;
  sem: Semantic;
  kind: 'ring-label' | 'badge' | 'arrow' | 'box-guide';
  worldHeadingDeg: number;
  worldPitchDeg: number;
  targetHeadingDeg?: number;
  targetPitchDeg?: number;
}

export interface LiveAIFeedbackPayload {
  mode: LiveAIMode;
  statusTag: string;
  headline: string;
  critique: string;
  critiqueSem: Semantic;
  bullets: string[];
  spokenTip: string;
  anchors: LiveVisionAnchor[];
}

export type InputEvent =
  | { kind: 'ring'; gesture: RingGesture; t: number }
  | { kind: 'head'; pose: HeadPose; t: number }
  | { kind: 'voice'; transcript: string; final: boolean; t: number }
  | { kind: 'clutch'; t: number }
  | { kind: 'immersionGear'; gear: 1 | 2 | 3; t: number };

// ───────── Context ─────────
export type ContextMode = 'Quiet' | 'Locomotion' | 'Ambient' | 'Immersive' | 'ImmersivePiR' | 'Burst6DoF';
export type AmbientPreset = 'night' | 'indoor' | 'overcast' | 'sunny';

export interface ContextState {
  mode: ContextMode;
  tier: Tier;
  speedMps: number;
  stepCount: number;
  pitchZone: PitchZone;
  sessionLocked: boolean;
  immersionGear: 1 | 2 | 3;
  safeMoment: boolean;
  inConversation: boolean;
  ambient: AmbientPreset;
  /** Pending system-proposed mode change awaiting user clutch confirmation. */
  pendingClutch?: ContextMode;
}

// ───────── Optics meters ─────────
export interface OpticsMeters {
  apl: number;                 // 0–1
  aplBudget: [number, number];
  glow: number;                // APL × displayNits × kLeak
  displayNits: number;
  legibilityFailures: { surfaceId: string; cr: number; required: number }[];
}

// ───────── Third-party optical translation ─────────
export type AppAction = string;
export interface OpticalAdapter {
  appId: 'instagram' | 'whatsapp' | 'news' | 'tiktok' | 'reddit' | 'minigame' | string;
  layout: 'media-4x5' | 'media-9x16' | 'thread' | 'chunk-reader' | 'tree' | 'vector-game';
  /** Must lie within tokens.apl.budget.tier3. */
  aplBudget: [number, number];
  gestures: Partial<Record<RingGesture, AppAction>>;
  onGait(): 'pause-to-pir' | 'audio-only' | 'continue';
  brandGlyph: { svgPath: string; maxSaturation: 0.6 };
  surfaces(ctx: ContextState): SurfaceSpec[];
}

// ───────── Scenarios ─────────
export type TrajectoryStep =
  | { t: number; action: 'stand' | 'sit'; headingDeg?: number }
  | { t: number; action: 'walk'; speed: number; toWaypoint: string }
  | { t: number; action: 'stop'; reason?: string }
  | { t: number; action: 'look'; yawDeg: number; pitchDeg: number; durationMs: number };

export type ScenarioEvent =
  | { t: number; type: 'notification'; priority: Priority; app: string; from: string; summary: string }
  | { t: number; type: 'proactive'; priority: Priority; summary: string; anchor?: Anchor }
  | { t: number; type: 'voice'; utterance: string; a2ui?: A2UIPayload['kind']; target?: string }
  | { t: number; type: 'openApp'; appId: string }
  | { t: number; type: 'ambient'; preset: AmbientPreset }
  | { t: number; type: 'conversation'; active: boolean };

export interface ScenarioAssertion {
  atT: number;
  expect: Partial<{
    tier: Tier;
    mode: ContextMode;
    pitchZone: PitchZone;
    aplMin: number;
    aplMax: number;
    visibleLines: number;
    noTextInZone: ZoneId;
  }>;
}

export interface ScenarioScript {
  id: string;
  world: { panoramas: string[]; ambient: AmbientPreset; pois?: WorldPOI[] };
  trajectory: TrajectoryStep[];
  events: ScenarioEvent[];
  assertions: ScenarioAssertion[];
}
