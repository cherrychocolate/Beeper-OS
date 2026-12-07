/**
 * Lumen Kit (v2.1.0) — reference kernel of the Lumen System UI Framework.
 * Spec: docs/SPEC.md (ADR-001 + ADR-002 + ADR-003)
 *
 * Includes:
 * - Strict token-only primitives (text, glyph, dot, ring, hair, path, pill, brackets, arc, media)
 * - 30 governed System, Pitch-Shelf, A2UI, One-Day Orb, Always-On, 6DoF Marker-Window & Stage components
 * - 0DoF / 3DoF / 6DoF spatial projection + Pitch-Gated Vertical Shelf resolver + Global Exclusive Marker arbitration
 * - Push-to-Line / Pull-to-Card guard, Passive-Periphery / Active-Center (Z-FOCUS-WIN) guard, Zone Guard, Marker Exclusion Guard, and full-resolution linear APL meter.
 */

const FONT_STACK = '"Inter","Noto Sans SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
export const LAYERS = ['world', 'app', 'agent', 'system'];
export const LIFECYCLE = ['hidden', 'dot', 'line', 'card', 'stage'];

export function createLumen(tokens, canvas) {
  const W = tokens.meta.display.widthPx;
  const H = tokens.meta.display.heightPx;
  const PPD = tokens.meta.display.ppd;
  const FOCAL = (W / 2) / Math.tan((12 * Math.PI) / 180);
  canvas.width = W; canvas.height = H;
  const mainCtx = canvas.getContext('2d', { willReadFrequently: true });
  let ctx = mainCtx;
  const C = tokens.color, TY = tokens.type, ST = tokens.stroke, Z = tokens.zones, M = tokens.motion;

  // ───────────────────────── token access ─────────────────────────
  const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const SEM = {
    neutral: hexRgb(C.ink.base),
    vector: hexRgb(C.signal.vector),
    memory: hexRgb(C.signal.memory),
    intel: hexRgb(C.signal.intel),
    alert: hexRgb(C.signal.alert),
  };
  function color(sem = 'neutral', ink = 'primary', k = 1) {
    const c = SEM[sem];
    if (!c) throw new Error(`Lumen: semantic "${sem}" is not a token`);
    const I = typeof ink === 'number' ? ink : C.ink[ink];
    if (typeof I !== 'number' || ink === 'base') throw new Error(`Lumen: ink "${ink}" is not a token`);
    return `rgba(${c},${Math.max(0, Math.min(1, I * k)).toFixed(3)})`;
  }
  function zone(id) {
    const z = Z[id];
    if (!z) throw new Error(`Lumen: zone "${id}" is not a token`);
    if (z.shape === 'circle') return { ...z, id };
    const x = z.x ?? z.cx - z.w / 2, y = z.y ?? z.cy - z.h / 2;
    return { ...z, id, x, y, w: z.w, h: z.h, x1: x + z.w, y1: y + z.h, cx: x + z.w / 2, cy: y + z.h / 2 };
  }

  // ───────────────────────── spatial, 6DoF SLAM & pitch-shelf resolvers ─────────────────────────
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  function project6DoF(worldHeadingDeg, worldPitchDeg, head = { yawDeg: 0, pitchDeg: 0 }) {
    const dyaw = ((worldHeadingDeg - head.yawDeg + 540) % 360) - 180;
    const dpitch = worldPitchDeg - head.pitchDeg;
    const x = W / 2 + dyaw * PPD;
    const y = H / 2 - dpitch * PPD;
    const distDeg = Math.hypot(dyaw, dpitch);
    return { x, y, visible: x >= -60 && x <= W + 60 && y >= -60 && y <= H + 60, distDeg, inDwellCone: distDeg <= tokens.attention.dwellConeDeg };
  }

  /** Build 3D orthonormal basis (R, U, N) for a 6DoF SLAM physical marker plane in world meters. */
  function buildSlamBasis(pose) {
    const cy = Math.cos(((pose.yawDeg || 0) * Math.PI) / 180), sy = Math.sin(((pose.yawDeg || 0) * Math.PI) / 180);
    const ct = Math.cos(((pose.tiltDeg || 0) * Math.PI) / 180), st = Math.sin(((pose.tiltDeg || 0) * Math.PI) / 180);
    const cr = Math.cos(((pose.rollDeg || 0) * Math.PI) / 180), sr = Math.sin(((pose.rollDeg || 0) * Math.PI) / 180);
    const rotTilt = ([x, y, z]) => [x, y * ct - z * st, y * st + z * ct];
    const rotYaw = ([x, y, z]) => [x * cy + z * sy, y, -x * sy + z * cy];
    const xform = (v) => rotYaw(rotTilt(v));
    return { pos: pose.posM || pose.pos || [0, 0, 0.72], R: xform([cr, sr, 0]), U: xform([-sr, cr, 0]), N: xform([0, 0, -1]) };
  }

  /** Create exact pinhole 6DoF 3D->2D projector (supports camera translation head.camM + yaw/pitch!). */
  function makeSlamProjector(basis, head = { yawDeg: 0, pitchDeg: 0, camM: [0, 0, 0] }, focal = FOCAL) {
    const cam = head.camM || [0, 0, 0];
    const cy = Math.cos(((head.yawDeg || 0) * Math.PI) / 180), sy = Math.sin(((head.yawDeg || 0) * Math.PI) / 180);
    const cp = Math.cos(((head.pitchDeg || 0) * Math.PI) / 180), sp = Math.sin(((head.pitchDeg || 0) * Math.PI) / 180);
    return function proj(u, v, n = 0) {
      const wx = basis.pos[0] + u * basis.R[0] + v * basis.U[0] + n * basis.N[0] - cam[0];
      const wy = basis.pos[1] + u * basis.R[1] + v * basis.U[1] + n * basis.N[1] - cam[1];
      const wz = basis.pos[2] + u * basis.R[2] + v * basis.U[2] + n * basis.N[2] - cam[2];
      const cx = wx * cy - wz * sy;
      const z1 = wx * sy + wz * cy;
      const cy2 = wy * cp - z1 * sp;
      const cz = wy * sp + z1 * cp;
      if (cz <= 0.08) return { x: -9999, y: -9999, z: cz, visible: false };
      return { x: W / 2 + (cx / cz) * focal, y: H / 2 - (cy2 / cz) * focal, z: cz, visible: true };
    };
  }

  function drawAffineTri(g, img, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
    const denom = (sx0 - sx2) * (sy1 - sy2) - (sx1 - sx2) * (sy0 - sy2);
    if (Math.abs(denom) < 1e-4) return;
    const cx = (dx0 + dx1 + dx2) / 3, cy = (dy0 + dy1 + dy2) / 3;
    const exp = (x, y) => {
      const vx = x - cx, vy = y - cy, len = Math.hypot(vx, vy) || 1;
      return [x + (vx / len) * 0.65, y + (vy / len) * 0.65];
    };
    const [ex0, ey0] = exp(dx0, dy0), [ex1, ey1] = exp(dx1, dy1), [ex2, ey2] = exp(dx2, dy2);
    const a = ((dx0 - dx2) * (sy1 - sy2) - (dx1 - dx2) * (sy0 - sy2)) / denom;
    const b = ((dy0 - dy2) * (sy1 - sy2) - (dy1 - dy2) * (sy0 - sy2)) / denom;
    const c = ((sx0 - sx2) * (dx1 - dx2) - (sx1 - sx2) * (dx0 - dx2)) / denom;
    const d = ((sx0 - sx2) * (dy1 - dy2) - (sx1 - sx2) * (dy0 - dy2)) / denom;
    const e = dx2 - a * sx2 - c * sy2;
    const f = dy2 - b * sx2 - d * sy2;
    g.save();
    g.beginPath(); g.moveTo(ex0, ey0); g.lineTo(ex1, ey1); g.lineTo(ex2, ey2); g.closePath(); g.clip();
    g.transform(a, b, c, d, e, f);
    g.drawImage(img, 0, 0);
    g.restore();
  }

  /** Subdivided projective-correct 3D canvas quad warp (preserves #000 transparency for additive waveguide). */
  function drawWarpedCanvas(g, srcCanvas, proj, rect, cols = 10, rows = 6) {
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const grid = [];
    for (let j = 0; j <= rows; j++) {
      const row = [];
      const tv = j / rows;
      const v = rect.v1 + (rect.v0 - rect.v1) * tv;
      for (let i = 0; i <= cols; i++) {
        const tu = i / cols;
        const u = rect.u0 + (rect.u1 - rect.u0) * tu;
        const p = proj(u, v, rect.n);
        if (!p.visible) return false;
        row.push(p);
      }
      grid.push(row);
    }
    for (let j = 0; j < rows; j++) {
      const sy0 = (j / rows) * sh, sy1 = ((j + 1) / rows) * sh;
      for (let i = 0; i < cols; i++) {
        const sx0 = (i / cols) * sw, sx1 = ((i + 1) / cols) * sw;
        const p00 = grid[j][i], p10 = grid[j][i + 1], p11 = grid[j + 1][i + 1], p01 = grid[j + 1][i];
        drawAffineTri(g, srcCanvas, sx0, sy0, sx1, sy0, sx1, sy1, p00.x, p00.y, p10.x, p10.y, p11.x, p11.y);
        drawAffineTri(g, srcCanvas, sx0, sy0, sx1, sy1, sx0, sy1, p00.x, p00.y, p11.x, p11.y, p01.x, p01.y);
      }
    }
    return true;
  }

  const slamCardCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let slamCardCtx = null;

  function renderSlamHologram(p, { pose, head, sem = 'intel', cardW = 320, cardH = 236, markerHalfW = 0.036, markerHalfH = 0.036, drawCard, drawFront3D = null }) {
    const effHead = head || { yawDeg: 0, pitchDeg: 0, camM: [0, 0, 0] };
    const cam = effHead.camM || [0, 0, 0];
    const basis = buildSlamBasis(pose);
    const proj = makeSlamProjector(basis, effHead);
    const hw = (pose.widthM || 0.112) / 2;
    const hh = (pose.heightM || 0.084) / 2;
    const ec = pose.elevM ?? 0.084;
    const u0 = -hw, u1 = hw, v0 = ec - hh, v1 = ec + hh;
    const nb = pose.backOffsetM ?? 0.012;
    const nf = pose.frontOffsetM ?? 0.034;

    // 1. Project Back Etched Plane (nb) & Front Coplanar Window Plane (nf)
    const bTL = proj(u0, v1, nb), bTR = proj(u1, v1, nb), bBR = proj(u1, v0, nb), bBL = proj(u0, v0, nb);
    const fTL = proj(u0, v1, nf), fTR = proj(u1, v1, nf), fBR = proj(u1, v0, nf), fBL = proj(u0, v0, nf);
    if (!bTL.visible || !bTR.visible || !bBR.visible || !bBL.visible || !fTL.visible || !fTR.visible || !fBR.visible || !fBL.visible) return;

    // Camera relative lateral vector along basis.R -> highlight camera-facing 3D thickness side wall!
    const centerW = [basis.pos[0] + ec * basis.U[0], basis.pos[1] + ec * basis.U[1], basis.pos[2] + ec * basis.U[2]];
    const vToCam = [cam[0] - centerW[0], cam[1] - centerW[1], cam[2] - centerW[2]];
    const viewDotR = vToCam[0] * basis.R[0] + vToCam[1] * basis.R[1] + vToCam[2] * basis.R[2];

    // 2. 3D Conical Light-Tethers rising from physical marker (n=0) to back etched frame (nb)
    const mTL = proj(-markerHalfW, markerHalfH, 0.001), mTR = proj(markerHalfW, markerHalfH, 0.001);
    const mBL = proj(-markerHalfW * 0.72, 0, 0.001), mBR = proj(markerHalfW * 0.72, 0, 0.001);
    if (mTL.visible && mTR.visible) {
      p.path([[mTL.x, mTL.y], [bBL.x, bBL.y]], { sem, ink: 'tertiary', stroke: 'hair', dash: [4, 4] });
      p.path([[mTR.x, mTR.y], [bBR.x, bBR.y]], { sem, ink: 'tertiary', stroke: 'hair', dash: [4, 4] });
      p.path([[mBL.x, mBL.y], [bTL.x, bTL.y]], { sem, ink: 'ghost', stroke: 'hair', dash: [3, 6] });
      p.path([[mBR.x, mBR.y], [bTR.x, bTR.y]], { sem, ink: 'ghost', stroke: 'hair', dash: [3, 6] });
    }

    // 3. Back Etched Depth Perimeter (nb) + Dynamic 3D Side Facet + 4 Corner Z-Struts (nb -> nf)
    p.path([[bTL.x, bTL.y], [bTR.x, bTR.y], [bBR.x, bBR.y], [bBL.x, bBL.y]], { closed: true, sem, ink: 'ghost', stroke: 'hair' });
    if (viewDotR < -0.025) {
      p.path([[bTL.x, bTL.y], [fTL.x, fTL.y], [fBL.x, fBL.y], [bBL.x, bBL.y]], { closed: true, sem, ink: 'secondary', stroke: 'hair' });
    } else if (viewDotR > 0.025) {
      p.path([[bTR.x, bTR.y], [fTR.x, fTR.y], [fBR.x, fBR.y], [bBR.x, bBR.y]], { closed: true, sem, ink: 'secondary', stroke: 'hair' });
    }
    [[bTL, fTL], [bTR, fTR], [bBR, fBR], [bBL, fBL]].forEach(([a, b]) => {
      p.path([[a.x, a.y], [b.x, b.y]], { sem, ink: 'tertiary', stroke: 'hair' });
    });

    // 4. Render single-module Lumen Kit UI onto transparent offscreen buffer & warp COPLANAR with window frame (nf)!
    if (slamCardCanvas && drawCard) {
      if (slamCardCanvas.width !== cardW || slamCardCanvas.height !== cardH) {
        slamCardCanvas.width = cardW; slamCardCanvas.height = cardH;
        slamCardCtx = slamCardCanvas.getContext('2d');
      }
      if (!slamCardCtx) slamCardCtx = slamCardCanvas.getContext('2d');
      slamCardCtx.setTransform(1, 0, 0, 1, 0, 0);
      slamCardCtx.clearRect(0, 0, cardW, cardH);
      const prevCtx = ctx;
      const prevSuppress = frame.suppressMarks;
      try {
        ctx = slamCardCtx;
        frame.suppressMarks = true;
        drawCard(p, cardW, cardH);
      } finally {
        ctx = prevCtx;
        frame.suppressMarks = prevSuppress;
      }
      drawWarpedCanvas(ctx, slamCardCanvas, proj, { u0, u1, v0, v1, n: nf }, 10, 6);
    }

    // 5. Razor-sharp Coplanar 3D Front Window Perimeter & L-Brackets strictly on plane (nf) (100% identical vanishing points!)
    p.path([[fTL.x, fTL.y], [fTR.x, fTR.y], [fBR.x, fBR.y], [fBL.x, fBL.y]], { closed: true, sem: 'neutral', ink: 'tertiary', stroke: 'hair' });
    const kL = (u1 - u0) * 0.11;
    const drawCorner3D = (cu, cv, su, sv) => {
      const c0 = proj(cu + su * kL, cv, nf), c1 = proj(cu, cv, nf), c2 = proj(cu, cv + sv * kL, nf);
      p.path([[c0.x, c0.y], [c1.x, c1.y], [c2.x, c2.y]], { sem, ink: 'primary', stroke: 'base' });
    };
    drawCorner3D(u0, v1, 1, -1); drawCorner3D(u1, v1, -1, -1);
    drawCorner3D(u1, v0, -1, 1); drawCorner3D(u0, v0, 1, 1);

    // 6. Optional 3rd Popped-Out 3D Volumetric Layer (+1.6cm forward along +N) for vivid 6DoF stereo parallax!
    if (drawFront3D) {
      drawFront3D(proj, p, { u0, u1, v0, v1, hw, hh, ec, nb, nf, front3dN: nf + 0.016, viewDotR });
    }
  }

  function offset3DoF(head = { yawDeg: 0, pitchDeg: 0 }, bodyYawDeg = 0) {
    const rel = ((head.yawDeg - bodyYawDeg + 540) % 360) - 180;
    const dz = M.lazyFollow.deadzoneYawDeg;
    const eff = Math.abs(rel) <= dz ? 0 : (rel - Math.sign(rel) * dz) * 0.55;
    return { dx: -eff * PPD, dy: head.pitchDeg * PPD * 0.25, relYawDeg: rel };
  }

  /** Resolve vertical Pitch-Gated Spatial Shelf state (ADR-002): mutually exclusive with horizon UI (P0 exempt). */
  function resolvePitchShelf(pitchDeg = 0) {
    const ps = tokens.pitchShelves || { horizonFadeStartDeg: 14, horizonFadeEndDeg: 21, skyEnterDeg: 18, skyFullDeg: 24, groundEnterDeg: -22, groundFullDeg: -28 };
    const skyReveal = smooth(ps.skyEnterDeg, ps.skyFullDeg, pitchDeg);
    const groundReveal = smooth(-ps.groundEnterDeg, -ps.groundFullDeg, -pitchDeg);
    const horizonAlpha = 1 - smooth(ps.horizonFadeStartDeg ?? 8, ps.horizonFadeEndDeg ?? 13.5, Math.abs(pitchDeg));
    const pitchZone = skyReveal > 0.05 ? 'sky' : groundReveal > 0.05 ? 'ground' : 'horizon';
    return { pitchZone, skyReveal, groundReveal, horizonAlpha };
  }

  // ───────────────────────── frame state ─────────────────────────
  const frame = { marks: [], owner: null, weightComp: 0, time: 0, suppressMarks: false };
  const mark = (kind, x, y, w, h) => { if (!frame.suppressMarks) frame.marks.push({ kind, x, y, w, h, owner: frame.owner }); };
  const media = {};

  // ───────────────────────── primitives ─────────────────────────
  const P = {
    text(str, x, y, o = {}) {
      const t = TY[o.type || 'body'];
      if (!t || !t.sizePx) throw new Error(`Lumen: type "${o.type}" is not a token`);
      if (t.sizePx < TY.minSizePx) throw new Error('Lumen: text below minSizePx');
      const wt = Math.min(700, Math.max(300, Math.round((t.weight + frame.weightComp) / 100) * 100));
      ctx.font = `${wt} ${t.sizePx}px ${FONT_STACK}`;
      ctx.textAlign = o.align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color(o.sem, o.ink || 'primary', o.k ?? 1);
      let out = String(str);
      if (o.maxW) while (out.length > 1 && ctx.measureText(out).width > o.maxW) out = out.slice(0, -2) + '…';
      ctx.fillText(out, x, y);
      const w = ctx.measureText(out).width;
      const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
      mark('text', x0, y - t.sizePx * 0.45, w, t.sizePx * 0.9);
      return w;
    },
    measure(str, type = 'body') {
      const t = TY[type];
      ctx.font = `${Math.round(t.weight / 100) * 100} ${t.sizePx}px ${FONT_STACK}`;
      return ctx.measureText(str).width;
    },
    hair(x1, y1, x2, y2, o = {}) { P.path([[x1, y1], [x2, y2]], { stroke: 'hair', ...o }); },
    path(pts, o = {}) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (o.closed) ctx.closePath();
      ctx.lineWidth = ST[o.stroke || 'base'];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = color(o.sem, o.ink || 'tertiary', o.k ?? 1);
      if (o.dash) ctx.setLineDash(o.dash);
      ctx.stroke();
      if (o.dash) ctx.setLineDash([]);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      mark('graphic', Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    },
    dot(x, y, o = {}) {
      const r = o.r ?? 3;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color(o.sem, o.ink || 'primary', o.k ?? 1); ctx.fill();
      mark('graphic', x - r, y - r, 2 * r, 2 * r);
    },
    ring(x, y, r, o = {}) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.lineWidth = ST[o.stroke || 'base'];
      ctx.strokeStyle = color(o.sem, o.ink || 'primary', o.k ?? 1);
      if (o.dash) ctx.setLineDash(o.dash);
      ctx.stroke();
      if (o.dash) ctx.setLineDash([]);
      mark('graphic', x - r, y - r, 2 * r, 2 * r);
    },
    ellipse(x, y, rx, ry, o = {}) {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = ST[o.stroke || 'hair'];
      ctx.strokeStyle = color(o.sem, o.ink || 'ghost', o.k ?? 1);
      if (o.dash) ctx.setLineDash(o.dash);
      ctx.stroke();
      if (o.dash) ctx.setLineDash([]);
      mark('graphic', x - rx, y - ry, 2 * rx, 2 * ry);
    },
    arc(x, y, r, a0, a1, o = {}) {
      ctx.beginPath(); ctx.arc(x, y, r, a0, a1);
      ctx.lineWidth = ST[o.stroke || 'base']; ctx.lineCap = 'round';
      ctx.strokeStyle = color(o.sem, o.ink || 'secondary', o.k ?? 1); ctx.stroke();
      mark('graphic', x - r, y - r, 2 * r, 2 * r);
    },
    pill(x, y, w, h, o = {}) {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
      if (o.selected) { ctx.fillStyle = color(o.sem, C.rules.selectedFill); ctx.fill(); }
      ctx.lineWidth = ST.capsuleOutline;
      ctx.strokeStyle = color(o.sem, o.selected ? 'primary' : 'tertiary');
      ctx.stroke();
      mark('graphic', x, y, w, h);
    },
    brackets(x, y, w, h, o = {}) {
      const L = 10;
      [
        [[x, y + L], [x, y], [x + L, y]], [[x + w - L, y], [x + w, y], [x + w, y + L]],
        [[x + w, y + h - L], [x + w, y + h], [x + w - L, y + h]], [[x + L, y + h], [x, y + h], [x, y + h - L]],
      ].forEach((c) => P.path(c, { stroke: 'base', ink: o.ink || 'secondary', sem: o.sem }));
    },
    glyph(name, x, y, o = {}) {
      const g = GLYPHS[name];
      if (!g) throw new Error(`Lumen: glyph "${name}" not in set`);
      ctx.save(); ctx.translate(x - 12, y - 12);
      ctx.lineWidth = tokens.icon.strokePx; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = color(o.sem, o.ink || 'primary', o.k ?? 1);
      ctx.beginPath(); g(ctx); ctx.stroke();
      ctx.restore();
      mark('graphic', x - 12, y - 12, 24, 24);
    },
    media(img, s, d, o = {}) {
      const { highlightClamp, edgeFeatherPx: f } = tokens.optics.media;
      const off = media._c || (media._c = document.createElement('canvas'));
      off.width = d.w; off.height = d.h;
      const m = off.getContext('2d');
      m.clearRect(0, 0, d.w, d.h);
      m.globalCompositeOperation = 'source-over';
      m.drawImage(img, s.x, s.y, s.w, s.h, 0, 0, d.w, d.h);
      m.globalCompositeOperation = 'multiply';
      const k = Math.round(255 * highlightClamp * (o.gain ?? 1));
      m.fillStyle = `rgb(${k},${k},${k})`; m.fillRect(0, 0, d.w, d.h);
      m.globalCompositeOperation = 'destination-in';
      const fx = Math.min(0.45, f / d.w), fy = Math.min(0.45, f / d.h);
      const gx = m.createLinearGradient(0, 0, d.w, 0);
      gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(fx, '#000'); gx.addColorStop(1 - fx, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = gx; m.fillRect(0, 0, d.w, d.h);
      const gy = m.createLinearGradient(0, 0, 0, d.h);
      gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(fy, '#000'); gy.addColorStop(1 - fy, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = gy; m.fillRect(0, 0, d.w, d.h);
      ctx.drawImage(off, d.x, d.y);
      mark('media', d.x, d.y, d.w, d.h);
    },
  };

  const GLYPHS = {
    turnRight: (g) => { g.moveTo(7, 21); g.lineTo(7, 11); g.quadraticCurveTo(7, 7, 11, 7); g.lineTo(19, 7); g.moveTo(15, 3); g.lineTo(19, 7); g.lineTo(15, 11); },
    straight: (g) => { g.moveTo(12, 21); g.lineTo(12, 4); g.moveTo(7, 9); g.lineTo(12, 4); g.lineTo(17, 9); },
    intel: (g) => { g.arc(12, 12, 7, 0, Math.PI * 2); g.moveTo(15, 12); g.arc(12, 12, 3, 0, Math.PI * 2); },
    mic: (g) => { g.moveTo(9, 6); g.arc(12, 6, 3, Math.PI, 0); g.lineTo(15, 12); g.arc(12, 12, 3, 0, Math.PI); g.lineTo(9, 6); g.moveTo(6, 11); g.quadraticCurveTo(6, 18, 12, 18); g.quadraticCurveTo(18, 18, 18, 11); g.moveTo(12, 18); g.lineTo(12, 21); },
    heart: (g) => { g.moveTo(12, 20); g.bezierCurveTo(4, 14, 3, 9, 6, 6.5); g.bezierCurveTo(8.5, 4.5, 11, 5.5, 12, 8); g.bezierCurveTo(13, 5.5, 15.5, 4.5, 18, 6.5); g.bezierCurveTo(21, 9, 20, 14, 12, 20); },
    comment: (g) => { g.moveTo(5, 6); g.lineTo(19, 6); g.lineTo(19, 16); g.lineTo(11, 16); g.lineTo(7, 20); g.lineTo(7, 16); g.lineTo(5, 16); g.closePath(); },
    up: (g) => { g.moveTo(6, 15); g.lineTo(12, 9); g.lineTo(18, 15); },
    alert: (g) => { g.moveTo(12, 3); g.lineTo(22, 20); g.lineTo(2, 20); g.closePath(); g.moveTo(12, 9); g.lineTo(12, 14); g.moveTo(12, 17); g.lineTo(12, 17.2); },
    pin: (g) => { g.moveTo(12, 21); g.lineTo(12, 13); g.moveTo(16, 9); g.arc(12, 9, 4, 0, Math.PI * 2); },
    pause: (g) => { g.moveTo(9, 6); g.lineTo(9, 18); g.moveTo(15, 6); g.lineTo(15, 18); },
    play: (g) => { g.moveTo(8, 5); g.lineTo(19, 12); g.lineTo(8, 19); g.closePath(); },
    cloud: (g) => { g.moveTo(7, 17); g.lineTo(18, 17); g.arc(17, 13.5, 3.5, Math.PI * 0.5, -Math.PI * 0.5, true); g.arc(12, 11, 4.5, 0, Math.PI, true); g.arc(7, 14, 3, -Math.PI * 0.5, Math.PI * 0.5, true); },
    link: (g) => { g.moveTo(10, 14); g.lineTo(14, 10); g.moveTo(13, 7); g.lineTo(17, 7); g.lineTo(17, 11); g.moveTo(11, 17); g.lineTo(7, 17); g.lineTo(7, 13); },
  };

  const iso = (o, s) => (x, y, z = 0) => [o[0] + (x - y) * 0.866 * s, o[1] + (x + y) * 0.5 * s - z * s];

  // ───────────────────────── 23 governed components ─────────────────────────
  const components = {
    LumenFamiliar: {
      meta: { layer: 'agent', zone: 'Z-FAMILIAR', states: ['dormant', 'summoned', 'listening', 'thinking', 'speaking', 'pointing', 'confirm'], maxPush: 'dot', aplCost: '≤0.4%', tiers: [1, 2, 3], rule: '具身光灵伴生体：双谐波流体光环 + 极简光眸；倾听随声压律动、思考聚拢、回答指向右侧 A2UI。' },
      draw(p, { state = 'dormant', voiceLevel = 0.4, pointTo = null }) {
        const z = zone('Z-FAMILIAR'), cx = z.cx, cy = z.cy, t = frame.time / 1000;
        const sem = state === 'confirm' ? 'vector' : state === 'dormant' ? 'memory' : 'intel';
        const rBase = state === 'dormant' ? 8 : 13;
        const pulse = state === 'listening' ? voiceLevel * 6 : state === 'speaking' ? (0.5 + 0.5 * Math.sin(t * 14)) * 4 : Math.sin(t * 2.4) * 1.4;
        // Outer harmonic halo
        if (state === 'thinking') {
          const a = t * 4.2;
          p.arc(cx, cy, rBase + 3, a, a + 1.8, { sem: 'intel', ink: 'primary', stroke: 'base' });
          p.arc(cx, cy, rBase + 3, a + Math.PI, a + Math.PI + 1.4, { sem: 'memory', ink: 'secondary', stroke: 'hair' });
        } else {
          p.ring(cx, cy, rBase + pulse, { sem, ink: state === 'dormant' ? 'tertiary' : 'secondary', stroke: state === 'dormant' ? 'hair' : 'base' });
          if (state === 'listening' || state === 'speaking') {
            p.ring(cx, cy, rBase + pulse + 5.5, { sem, ink: 'ghost', stroke: 'hair' });
          }
        }
        // Expressive micro-eyes (give warm companion presence without cartoonish clutter)
        const gazeX = state === 'pointing' ? 3.5 : state === 'thinking' ? Math.sin(t * 3) * 2.2 : 0;
        const gazeY = state === 'summoned' ? -2 : state === 'thinking' ? -1.8 : 0;
        const blink = (frame.time % 4600) < 120;
        if (state === 'dormant') {
          p.dot(cx, cy, { sem: 'memory', ink: 'secondary', r: 2.6 });
        } else if (blink) {
          p.hair(cx - 5 + gazeX, cy + gazeY, cx - 1.5 + gazeX, cy + gazeY, { sem, ink: 'primary' });
          p.hair(cx + 1.5 + gazeX, cy + gazeY, cx + 5 + gazeX, cy + gazeY, { sem, ink: 'primary' });
        } else {
          p.dot(cx - 3.6 + gazeX, cy + gazeY, { sem: 'neutral', ink: 'primary', r: 2.0 });
          p.dot(cx + 3.6 + gazeX, cy + gazeY, { sem: 'neutral', ink: 'primary', r: 2.0 });
        }
        // Subtle directional light arc pointing toward A2UI board
        if (state === 'pointing' && pointTo) {
          p.path([[cx + 18, cy - 6], [cx + 76, cy - 28], pointTo], { stroke: 'hair', sem: 'intel', ink: 'tertiary', dash: [4, 5] });
        }
      },
    },
    GlanceCapsule: {
      meta: { layer: 'agent', zone: 'Z-CAPSULE', states: ['nav', 'notify', 'answer', 'listening', 'thinking', 'shelf'], maxPush: 'line', aplCost: '1–3%', tiers: [1, 2], rule: '平视态唯一底部信息槽；内容轮流占用，绝不堆叠；无边框。' },
      draw(p, { mode = 'nav', ...d }) {
        const z = zone('Z-CAPSULE'), y = z.cy, x0 = z.x, x1 = z.x1;
        if (mode === 'nav') {
          p.glyph(d.glyph || 'turnRight', x0 + 18, y, { sem: 'vector' });
          const w = p.text(d.dist, x0 + 42, y + 1, { type: 'hero' });
          p.text(d.unit || 'm', x0 + 48 + w, y + 6, { type: 'caption', ink: 'secondary' });
          p.text(d.label, x1 - 10, y, { type: 'body', ink: 'secondary', align: 'right', maxW: 190 });
        } else if (mode === 'notify') {
          let x = x0 + 10;
          if (d.residual) {
            p.glyph(d.residual.glyph || 'turnRight', x + 8, y, { sem: 'vector', ink: 'secondary' });
            x += 22 + p.text(d.residual.dist, x + 22, y, { type: 'caption', ink: 'tertiary' }) + 12;
          }
          p.dot(x + 3, y, { sem: d.sem || 'neutral', r: 3 }); x += 12;
          x += p.text(d.sender, x, y, { type: 'body' }) + 10;
          p.text(d.summary, x, y, { type: 'body', ink: 'secondary', maxW: Math.max(60, x1 - x - 8) });
        } else if (mode === 'answer') {
          p.text(d.text, x0 + 16, y, { type: 'body', sem: 'intel', maxW: z.w - 28 });
        } else if (mode === 'thinking') {
          p.text(d.text || '正在思考与检索…', x0 + 16, y, { type: 'body', ink: 'secondary', sem: 'intel', maxW: z.w - 28 });
        } else if (mode === 'listening') {
          p.text(d.transcript || '请讲…', x0 + 16, y, { type: 'body', ink: 'primary', maxW: z.w - 28 });
        } else if (mode === 'shelf') {
          const items = (d.items || []).slice(0, 4), idx = d.focus ?? 0;
          p.glyph('up', x0 + 18, y, { ink: 'tertiary' });
          p.text(items[idx] || 'Recent Shelf', x0 + 42, y, { type: 'body', ink: 'primary', maxW: z.w - 96 });
          p.text(`${idx + 1}/${items.length || 1}`, x1 - 10, y, { type: 'caption', ink: 'tertiary', align: 'right' });
        }
        if (d.shelf) d.shelf.forEach((s, i) => p.dot(x1 + 10 + i * 10, y, { sem: s, r: 2.5, ink: 'secondary' }));
      },
    },
    SkyCanopy: {
      meta: { layer: 'agent', zone: 'Z-SKY-CANOPY', pitchZone: 'sky', states: ['compass', 'weather-radar', 'status'], maxPush: 'line', aplCost: '2–6%', tiers: [1, 2, 3], rule: '抬头 (Pitch ≥ +11°) 独占上半视场 (y 44..294)，平视完全隐退；下半视野保持通透。' },
      draw(p, { yawDeg = 0, headingLabel = '北向 · 樱花通', timeStr = '14:26', nextEvent = '15:00 设计评审 · 34′', tempC = 18, rainNote = '16:15 阵雨 68%' }) {
        const z = zone('Z-SKY-CANOPY');
        // Wide macro compass ribbon anchored near upper edge
        p.hair(z.x + 16, z.y + 42, z.x1 - 16, z.y + 42, { ink: 'ghost' });
        const marks = [[-90, 'W'], [-45, 'NW'], [0, 'N'], [45, 'NE'], [90, 'E']];
        marks.forEach(([deg, lbl]) => {
          const mx = 400 + (deg - yawDeg) * 5.6;
          if (mx < z.x + 28 || mx > z.x1 - 28) return;
          p.hair(mx, z.y + 34, mx, z.y + 46, { ink: deg === 0 ? 'primary' : 'tertiary' });
          p.text(lbl, mx, z.y + 18, { type: 'caption', align: 'center', ink: deg === 0 ? 'primary' : 'tertiary' });
        });
        p.path([[394, z.y + 52], [400, z.y + 44], [406, z.y + 52]], { sem: 'vector', ink: 'primary', stroke: 'base' });
        p.text(headingLabel, 400, z.y + 74, { type: 'caption', align: 'center', ink: 'secondary' });
        // Left sky weather radar arc (upper hemisphere)
        p.arc(z.x + 92, z.y + 168, 46, Math.PI, 0, { sem: 'intel', ink: 'tertiary', stroke: 'base' });
        p.arc(z.x + 92, z.y + 168, 46, Math.PI * 1.15, Math.PI * 1.72, { sem: 'intel', ink: 'primary', stroke: 'vector' });
        p.text(`${tempC}°`, z.x + 92, z.y + 160, { type: 'title', align: 'center' });
        p.text(rainNote, z.x + 154, z.y + 148, { type: 'body', sem: 'intel', maxW: 210 });
        p.text('抬头天空带 · 下半视场保留给地平线', z.x + 154, z.y + 182, { type: 'caption', ink: 'tertiary', maxW: 270 });
        // Right time & horizon agenda
        p.text(timeStr, z.x1 - 16, z.y + 144, { type: 'hero', align: 'right', ink: 'primary' });
        p.text(nextEvent, z.x1 - 16, z.y + 186, { type: 'caption', align: 'right', ink: 'secondary', maxW: 260 });
      },
    },
    GroundSandbox: {
      meta: { layer: 'agent', zone: 'Z-GROUND-SANDBOX', pitchZone: 'ground', states: ['tactical-map', 'tabletop-dock'], maxPush: 'line', aplCost: '6–22%', tiers: [1, 2], rule: '低头 (Pitch ≤ −11°) 独占下 64% 视场 (y 184..568)，平视完全隐退；顶部 31% 留作前方安全余光窗。' },
      draw(p, { mode = 'tactical-map', yawDeg = 0, progressM = 0, distToTurnM = 85, pois = [], selectedIdx = 0, agenda = [] }) {
        const z = zone('Z-GROUND-SANDBOX');
        if (mode === 'tabletop-dock') {
          p.text('低头桌面工作面 · 顶部留白保留前方视线', z.x + 14, z.y + 20, { type: 'caption', ink: 'tertiary' });
          p.hair(z.x + 14, z.y + 42, z.x1 - 14, z.y + 42, { ink: 'ghost' });
          const items = agenda.length ? agenda : [
            { t: '14:20', title: '窗边手冲小憩 · 进行中', active: true },
            { t: '15:00', title: '光波导设计评审 (A栋 4F)' },
            { t: '18:30', title: '家庭晚餐 · 镰仓线确认' },
          ];
          items.forEach((a, i) => {
            const ry = z.y + 92 + i * 76;
            p.dot(z.x + 26, ry, { sem: a.active ? 'vector' : 'neutral', ink: a.active ? 'primary' : 'tertiary', r: a.active ? 4 : 3 });
            p.text(a.t, z.x + 44, ry, { type: 'caption', ink: 'tertiary' });
            p.text(a.title, z.x + 114, ry, { type: 'body', ink: a.active ? 'primary' : 'secondary', maxW: 320 });
          });
          p.hair(z.x + 452, z.y + 56, z.x + 452, z.y1 - 24, { ink: 'ghost' });
          p.text('待处理 · 2', z.x + 474, z.y + 74, { type: 'caption', ink: 'tertiary' });
          p.text('Lin：我在广场喷泉边等你', z.x + 474, z.y + 118, { type: 'body', maxW: 216 });
          p.text('16:15 阵雨 · 建议提前离座', z.x + 474, z.y + 174, { type: 'body', sem: 'memory', maxW: 216 });
          p.text('抬头平视自动收起', z.x1 - 14, z.y1 - 16, { type: 'caption', ink: 'tertiary', align: 'right' });
          return;
        }
        // Full horizontal 2.5D multi-block tactical map anchored in lower 64% (y 184..568)
        p.text('低头战术沙盘 · 下部视场贴地展开', z.x + 12, z.y + 18, { type: 'caption', ink: 'tertiary' });
        p.text(`前方右转 ${Math.max(5, Math.round(distToTurnM))} m · 樱花通`, z.x1 - 12, z.y + 18, { type: 'caption', sem: 'vector', align: 'right' });
        const cx = z.x + 248, cy = z.y + 216;
        const rad = (-yawDeg * Math.PI) / 180, ca = Math.cos(rad), sa = Math.sin(rad);
        const scroll = (progressM * 2.2) % 45;
        const proj = (wx, wy, wz = 0) => {
          const rx = wx * ca - (wy + scroll) * sa;
          const ry = wx * sa + (wy + scroll) * ca;
          return [cx + (rx - ry) * 0.86, cy + (rx + ry) * 0.43 - wz * 0.68];
        };
        ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y + 38, 468, z.h - 72); ctx.clip();
        for (let g = -180; g <= 180; g += 45) {
          p.path([proj(g, -180), proj(g, 180)], { stroke: 'hair', ink: 'ghost' });
          p.path([proj(-180, g), proj(180, g)], { stroke: 'hair', ink: 'ghost' });
        }
        p.ellipse(cx, cy + 44, 88, 40, { stroke: 'hair', ink: 'tertiary', dash: [4, 5] });
        p.ellipse(cx, cy + 44, 168, 76, { stroke: 'hair', ink: 'ghost', dash: [3, 6] });
        const block = (x0, y0, x1, y1, h) => {
          const b = [proj(x0, y0), proj(x1, y0), proj(x1, y1), proj(x0, y1)];
          const t = [proj(x0, y0, h), proj(x1, y0, h), proj(x1, y1, h), proj(x0, y1, h)];
          p.path(t, { stroke: 'hair', ink: 'tertiary', closed: true });
          [1, 2, 3].forEach((i) => p.path([b[i], t[i]], { stroke: 'hair', ink: 'ghost' }));
        };
        block(-145, -135, -70, -60, 44);
        block(50, -140, 128, -62, 58);
        block(-148, 12, -74, 88, 32);
        block(54, 14, 132, 92, 40);
        block(-46, -165, 22, -108, 36);
        const uPt = proj(0, 86);
        const list = pois.length ? pois : [
          { index: 1, name: '蓝瓶清澄', distanceM: 85, walkMin: 1, note: '安静 · 空位多', mapXY: [84, -42] },
          { index: 2, name: '茑屋书店', distanceM: 140, walkMin: 2, note: '设计选书', mapXY: [108, -96] },
          { index: 3, name: '公园洗手间', distanceM: 110, walkMin: 2, note: '无障碍 · 顺路', mapXY: [-92, -40] },
        ];
        const selIdx = Math.abs(selectedIdx) % list.length;
        const sel = list[selIdx];
        p.path([uPt, proj(0, sel.mapXY[1]), proj(sel.mapXY[0], sel.mapXY[1])], { stroke: 'vector', sem: 'vector', ink: 'primary' });
        list.forEach((poi, idx) => {
          const pt = proj(poi.mapXY[0], poi.mapXY[1], 14);
          const on = idx === selIdx;
          p.ring(pt[0], pt[1], on ? 12 : 8.5, { sem: on ? 'vector' : 'memory', ink: on ? 'primary' : 'secondary', stroke: on ? 'base' : 'hair' });
          p.dot(pt[0], pt[1], { sem: on ? 'vector' : 'memory', r: 2.5 });
        });
        p.path([[uPt[0] - 8, uPt[1] + 9], [uPt[0], uPt[1] - 11], [uPt[0] + 8, uPt[1] + 9]], { closed: true, stroke: 'base', ink: 'primary' });
        ctx.restore();
        // Right POI inspector column inside Z-GROUND-SANDBOX
        p.hair(z.x + 476, z.y + 44, z.x + 476, z.y1 - 34, { ink: 'ghost' });
        p.text('周边地标 (←/→ 选)', z.x + 492, z.y + 60, { type: 'caption', ink: 'tertiary' });
        list.slice(0, 3).forEach((poi, idx) => {
          const py = z.y + 110 + idx * 80;
          const on = idx === selIdx;
          if (on) p.pill(z.x + 486, py - 24, 208, 62, { selected: true, sem: 'vector' });
          p.text(`${poi.index} · ${poi.name}`, z.x + 498, py - 4, { type: 'body', ink: on ? 'primary' : 'secondary', maxW: 186 });
          p.text(`${poi.distanceM}m · ${poi.note}`, z.x + 498, py + 22, { type: 'caption', ink: 'tertiary', maxW: 186 });
        });
        p.text('抬头平视自动收起 · Space 一键导航', z.x + 12, z.y1 - 14, { type: 'caption', ink: 'tertiary' });
      },
    },
    A2UIWeatherBoard: {
      meta: { layer: 'agent', zone: 'Z-FOCUS-WIN|Z-A2UI', exemptCore: true, states: ['forecast', 'rain-alert', 'side-expanded'], maxPush: 'card', aplCost: '3–9%', tiers: [1, 2], rule: 'A2UI 气象对话卡：默认居中紧凑呈现核心结论（高度仅约 176px），用户主动扩展时再展开右侧 Z-A2UI 完整 6 小时曲线。' },
      draw(p, { location = '表参道 · 阴天', tempC = 18, condition = '阴转阵雨 · 74%', bestWindow = '15:40 前出发免打伞', hourly = [], reminded = false, placement = 'center' }) {
        const data = hourly.length ? hourly : [
          { h: '14h', r: 12 }, { h: '15h', r: 22 }, { h: '16h', r: 68 },
          { h: '17h', r: 74 }, { h: '18h', r: 35 }, { h: '19h', r: 15 },
        ];
        if (placement === 'center') {
          const w = 472, h = 178, x0 = 400 - w / 2, y0 = 290 - h / 2;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'intel', ink: 'secondary', stroke: 'hair' });
          p.glyph('cloud', x0 + 24, y0 + 40, { sem: 'intel' });
          p.text(`${tempC}°`, x0 + 44, y0 + 42, { type: 'hero' });
          p.text(condition, x0 + 122, y0 + 34, { type: 'caption', ink: 'primary', maxW: 158 });
          p.text(location, x0 + 122, y0 + 62, { type: 'caption', ink: 'tertiary', maxW: 158 });
          // Compact inline sparkline on the right half (no giant 408px column!)
          const gx0 = x0 + 292, gx1 = x0 + w - 18, gy0 = y0 + 24, gy1 = y0 + 74;
          p.hair(gx0, gy1, gx1, gy1, { ink: 'ghost' });
          const pts = data.map((d, i) => [gx0 + (i / (data.length - 1)) * (gx1 - gx0), gy1 - (d.r / 100) * (gy1 - gy0)]);
          p.path(pts, { stroke: 'vector', sem: 'intel', ink: 'primary' });
          p.text('16:15 阵雨 74%', (gx0 + gx1) / 2, gy1 + 18, { type: 'caption', align: 'center', sem: 'intel', maxW: 166 });
          p.hair(x0 + 16, y0 + 108, x0 + w - 16, y0 + 108, { ink: 'ghost' });
          p.text(bestWindow, x0 + 18, y0 + 132, { type: 'body', sem: 'memory', maxW: 256 });
          p.pill(x0 + w - 180, y0 + 116, 164, 36, { selected: true, sem: reminded ? 'vector' : 'intel' });
          p.text(reminded ? '✓ 已设 16:00 提醒' : 'Space 设提醒', x0 + w - 98, y0 + 134, { type: 'caption', align: 'center', maxW: 156 });
          p.text('Space×3 展开右侧 6 小时降水图 · ×2 返回', x0 + 18, y0 + h - 14, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
          return;
        }
        const z = zone('Z-A2UI'), x = z.x + 12;
        p.text(`A2UI 扩展气象 · ${location}`, x, z.y + 18, { type: 'caption', ink: 'tertiary', maxW: z.w - 24 });
        p.hair(x, z.y + 38, z.x1 - 12, z.y + 38, { ink: 'ghost' });
        p.glyph('cloud', x + 16, z.y + 72, { sem: 'intel' });
        p.text(`${tempC}°`, x + 38, z.y + 74, { type: 'hero' });
        p.text(condition, x + 118, z.y + 74, { type: 'caption', ink: 'secondary', maxW: 146 });
        const gx0 = x + 6, gx1 = z.x1 - 16, gy0 = z.y + 132, gy1 = z.y + 236;
        p.hair(gx0, gy1, gx1, gy1, { ink: 'ghost' });
        p.hair(gx0, gy0 + 48, gx1, gy0 + 48, { ink: 'ghost', dash: [3, 5] });
        const pts = data.map((d, i) => [gx0 + (i / (data.length - 1)) * (gx1 - gx0), gy1 - (d.r / 100) * (gy1 - gy0)]);
        p.path(pts, { stroke: 'vector', sem: 'intel', ink: 'primary' });
        pts.forEach((pt, i) => {
          const peak = data[i].r >= 60;
          p.dot(pt[0], pt[1], { sem: peak ? 'intel' : 'neutral', ink: peak ? 'primary' : 'tertiary', r: peak ? 4 : 2.5 });
          p.text(data[i].h, pt[0], gy1 + 22, { type: 'caption', align: 'center', ink: peak ? 'primary' : 'tertiary' });
        });
        p.text('16:15 阵雨峰值 74%', x, gy0 - 12, { type: 'caption', sem: 'intel' });
        p.text(bestWindow, x, z.y + 306, { type: 'body', sem: 'memory', maxW: z.w - 24 });
        p.pill(x, z.y + 340, 178, 38, { selected: true, sem: reminded ? 'vector' : 'intel' });
        p.text(reminded ? '✓ 已设 16:00 提醒' : 'Space 设 16:00 提醒', x + 89, z.y + 359, { type: 'caption', align: 'center' });
      },
    },
    A2UICitedBrief: {
      meta: { layer: 'agent', zone: 'Z-FOCUS-WIN|Z-A2UI', exemptCore: true, states: ['summary', 'source-focus', 'reader'], maxPush: 'card', aplCost: '4–12%', tiers: [1, 2, 3], rule: 'A2UI 核验对话卡：默认居中呈现核验结论与行内信源胶囊（高度仅约 206px），点击扩展或查阅原文时再展开右侧面板。' },
      draw(p, { topic = '光波导供应链核验', verdict = '多源交叉确认：Q4 放量', bullets = [], sources = [], focusIdx = 0, readerOpen = false, placement = 'center' }) {
        const srcs = sources.length ? sources : [
          { idx: 1, pub: 'Nikkei', excerpt: '高折射率碳化硅良率破 78%，减重 31%。', body: ['日本供应链证实 42g 全彩光波导通过量产验证。', '单眼 3500 nits 入眼亮度在阴天与晴天清晰可读。'] },
          { idx: 2, pub: 'Reuters', excerpt: '两家代工厂 Q4 启动首批十万级出货。', body: ['自动化耦合产线成本同比下降 40%。', '首批终端面向全天候个人 Agent 眼镜。'] },
          { idx: 3, pub: '实测', excerpt: '暗室漏光降至 1.8%，彩虹纹降 62%。', body: ['光学实验室实测四角均匀性升至 0.85。', '配合 APL 治理，综合续航达 6.5 小时。'] },
        ];
        const active = srcs[Math.abs(focusIdx) % srcs.length];
        if (placement === 'center' && !readerOpen) {
          const w = 472, h = 212, x0 = 400 - w / 2, y0 = 290 - h / 2;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'vector', ink: 'secondary', stroke: 'hair' });
          p.text(`AI 核验 · ${topic}`, x0 + 18, y0 + 22, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
          p.text(verdict, x0 + 18, y0 + 54, { type: 'body', sem: 'vector', maxW: w - 36 });
          p.text(active.excerpt, x0 + 18, y0 + 90, { type: 'body', ink: 'primary', maxW: w - 36 });
          p.hair(x0 + 16, y0 + 118, x0 + w - 16, y0 + 118, { ink: 'ghost' });
          let px = x0 + 18;
          srcs.forEach((s, i) => {
            const lbl = `[${s.idx}] ${s.pub}`;
            const pw = Math.min(116, p.measure(lbl, 'caption') + 20);
            const on = i === Math.abs(focusIdx) % srcs.length;
            p.pill(px, y0 + 132, pw, 34, { selected: on, sem: 'intel' });
            p.text(lbl, px + pw / 2, y0 + 149, { type: 'caption', align: 'center', ink: on ? 'primary' : 'secondary' });
            px += pw + 10;
          });
          p.text('↑↓←→ 切信源 · Space×3 展开右侧对照', x0 + 18, y0 + h - 16, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
          return;
        }
        const z = zone('Z-A2UI'), x = z.x + 12, maxW = z.w - 24;
        if (readerOpen) {
          p.text(`信源 [${active.idx}] · ${active.pub}`, x, z.y + 18, { type: 'caption', sem: 'intel', maxW });
          p.hair(x, z.y + 38, z.x1 - 12, z.y + 38, { ink: 'ghost' });
          (active.body || [active.excerpt]).forEach((line, i) => p.text(line, x, z.y + 84 + i * 74, { type: 'body', ink: i === 0 ? 'primary' : 'secondary', maxW }));
          p.text('Space×2 返回多源摘要', x, z.y1 - 24, { type: 'caption', ink: 'tertiary' });
          return;
        }
        p.text(`A2UI 扩展信源 · ${topic}`, x, z.y + 18, { type: 'caption', ink: 'tertiary', maxW });
        p.hair(x, z.y + 38, z.x1 - 12, z.y + 38, { ink: 'ghost' });
        p.text(verdict, x, z.y + 68, { type: 'body', sem: 'vector', maxW });
        const bList = bullets.length ? bullets : ['良率突破 78%，整机进入 42g', '两家代工厂 Q4 十万级出货'];
        bList.slice(0, 2).forEach((b, i) => {
          p.dot(x + 4, z.y + 114 + i * 38, { ink: 'tertiary', r: 2.5 });
          p.text(b, x + 16, z.y + 114 + i * 38, { type: 'body', ink: 'secondary', maxW: maxW - 18 });
        });
        p.text('高价值信源 (←/→ 选)', x, z.y + 206, { type: 'caption', ink: 'tertiary', maxW });
        let px = x;
        srcs.forEach((s, i) => {
          const lbl = `[${s.idx}]${s.pub}`;
          const pw = Math.min(82, p.measure(lbl, 'caption') + 14);
          if (px + pw > z.x1 - 8) return;
          const on = i === Math.abs(focusIdx) % srcs.length;
          p.pill(px, z.y + 228, pw, 34, { selected: on, sem: 'intel' });
          p.text(lbl, px + pw / 2, z.y + 245, { type: 'caption', align: 'center', ink: on ? 'primary' : 'secondary', maxW: pw - 8 });
          px += pw + 6;
        });
        p.text(active.excerpt, x, z.y + 306, { type: 'body', ink: 'primary', maxW });
        p.glyph('link', x + 10, z.y + 362, { sem: 'intel', ink: 'secondary' });
        p.text(`Space 查看 ${active.pub} 原文`, x + 28, z.y + 362, { type: 'caption', sem: 'intel', maxW: maxW - 30 });
      },
    },
    A2UIVideoPlayer: {
      meta: { layer: 'agent', zone: 'Z-FOCUS-WIN|Z-A2UI|Z-INTEL', exemptCore: true, states: ['playing', 'paused', 'chapter-jump', 'pir'], maxPush: 'card', aplCost: '7–20% (PiR ≤5%)', tiers: [1, 2, 3], rule: 'A2UI 可播放视频教程：默认居中轻盈浮窗播放，按需移至右侧伴随边看边做，迈步自动缩为 Z-INTEL PiR 小窗。' },
      draw(p, { img, title = '1 分钟打奶泡拉花', currentSec = 24, durationSec = 60, playing = true, chapters = [], activeCh = 1, pir = false, gain = 0.92, placement = 'center' }) {
        if (pir) {
          const zi = zone('Z-INTEL'), d = { x: zi.x + 14, y: zi.y + 24, w: 160, h: 90 };
          if (img) p.media(img, { x: 0, y: 0, w: img.width, h: img.height }, d, { gain: 0.62 });
          p.glyph(playing ? 'play' : 'pause', d.x + d.w / 2, d.y + d.h / 2, { ink: 'primary' });
          p.text('教程伴随 · 音频继续', zi.x + 14, zi.y + 136, { type: 'caption', ink: 'tertiary', maxW: 168 });
          return;
        }
        const chs = chapters.length ? chapters : [
          { t: 0, lbl: '00:00 进气角度' }, { t: 22, lbl: '00:22 旋涡打绵' }, { t: 40, lbl: '00:40 融合拉花' },
        ];
        if (placement === 'center') {
          const w = 388, h = 258, x0 = 400 - w / 2, y0 = 286 - h / 2;
          p.brackets(x0, y0, w, h, { sem: 'intel', ink: 'secondary', stroke: 'hair' });
          const d = { x: x0 + 14, y: y0 + 14, w: w - 28, h: 174 };
          if (img) p.media(img, { x: 0, y: 0, w: img.width, h: img.height }, d, { gain });
          if (!playing) p.glyph('pause', d.x + d.w / 2, d.y + d.h / 2, { ink: 'primary' });
          const barY = y0 + 206, bx = x0 + 16, bw = w - 32;
          p.hair(bx, barY, bx + bw, barY, { ink: 'ghost' });
          p.path([[bx, barY], [bx + bw * Math.min(1, currentSec / durationSec), barY]], { stroke: 'vector', sem: 'intel', ink: 'primary' });
          chs.forEach((c, i) => p.dot(bx + (c.t / durationSec) * bw, barY, { sem: i === activeCh ? 'vector' : 'neutral', ink: i === activeCh ? 'primary' : 'tertiary', r: i === activeCh ? 4 : 2.5 }));
          p.text(`${(chs[activeCh] || chs[0]).lbl}`, bx, y0 + 234, { type: 'caption', sem: 'intel', maxW: 210 });
          p.text(`Space×3 移至右侧伴随`, x0 + w - 16, y0 + 234, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 150 });
          return;
        }
        const z = zone('Z-A2UI'), x = z.x + 12, maxW = z.w - 24;
        p.text(`A2UI 侧翼视频 · ${title}`, x, z.y + 18, { type: 'caption', ink: 'tertiary', maxW });
        const d = { x: z.x + 10, y: z.y + 42, w: 256, h: 166 };
        if (img) p.media(img, { x: 0, y: 0, w: img.width, h: img.height }, d, { gain });
        if (!playing) p.glyph('pause', d.x + d.w / 2, d.y + d.h / 2, { ink: 'primary' });
        const barY = z.y + 234, barW = maxW;
        p.hair(x, barY, x + barW, barY, { ink: 'ghost' });
        p.path([[x, barY], [x + barW * Math.min(1, currentSec / durationSec), barY]], { stroke: 'vector', sem: 'intel', ink: 'primary' });
        chs.forEach((c, i) => p.dot(x + (c.t / durationSec) * barW, barY, { sem: i === activeCh ? 'vector' : 'neutral', ink: i === activeCh ? 'primary' : 'tertiary', r: i === activeCh ? 4 : 2.5 }));
        p.text(`当前章节：${(chs[activeCh] || chs[0]).lbl}`, x, z.y + 272, { type: 'body', sem: 'intel', maxW });
        p.text(`00:${String(Math.floor(currentSec)).padStart(2, '0')} / 01:00`, x, z.y + 308, { type: 'caption', ink: 'secondary' });
        p.text('←/→ 跳章节 · Space 播/停', x, z.y + 354, { type: 'caption', ink: 'tertiary', maxW });
      },
    },
    A2UIPlaceMap: {
      meta: { layer: 'agent', zone: 'Z-FOCUS-WIN|Z-A2UI', exemptCore: true, states: ['ranked', 'nav-handoff'], maxPush: 'card', aplCost: '4–14%', tiers: [1, 2], rule: 'A2UI 附近推荐对话卡：默认居中紧凑呈现首选结果（高度仅 174px），用户需要比选 3 店或查看小地图时再展开右侧面板。' },
      draw(p, { queryLabel = '安静咖啡店 · 3 家推荐', places = [], selectedIdx = 0, placement = 'center' }) {
        const list = places.length ? places : [
          { index: 1, name: '蓝瓶清澄', distanceM: 85, walkMin: 1, note: '安静 · 空位多', xy: [0.68, 0.34] },
          { index: 2, name: '茑屋咖啡', distanceM: 140, walkMin: 2, note: '窗席 · 有插座', xy: [0.80, 0.18] },
          { index: 3, name: '梧桐手冲', distanceM: 210, walkMin: 3, note: '手冲 · 庭院', xy: [0.24, 0.28] },
        ];
        const selIdx = Math.abs(selectedIdx) % list.length;
        const sel = list[selIdx];
        if (placement === 'center') {
          const w = 456, h = 176, x0 = 400 - w / 2, y0 = 290 - h / 2;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'vector', ink: 'secondary', stroke: 'hair' });
          p.dot(x0 + 20, y0 + 24, { sem: 'vector', r: 3.5 });
          p.text(`AI 首选推荐 · ${selIdx + 1}/${list.length}`, x0 + 32, y0 + 24, { type: 'caption', sem: 'vector', maxW: 220 });
          p.text(`${sel.distanceM} m · 步行 ${sel.walkMin || 1}′`, x0 + w - 18, y0 + 24, { type: 'caption', align: 'right', sem: 'vector', maxW: 160 });
          p.text(sel.name, x0 + 18, y0 + 66, { type: 'title', ink: 'primary', maxW: w - 36 });
          p.text(sel.note, x0 + 18, y0 + 100, { type: 'caption', ink: 'secondary', maxW: 240 });
          p.pill(x0 + w - 156, y0 + 82, 140, 36, { selected: true, sem: 'vector' });
          p.text('Space 导航', x0 + w - 86, y0 + 100, { type: 'caption', align: 'center', maxW: 132 });
          p.hair(x0 + 16, y0 + 132, x0 + w - 16, y0 + 132, { ink: 'ghost' });
          p.text('↑↓←→ 换备选 · Space×3 展开右侧小地图', x0 + 18, y0 + h - 18, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
          return;
        }
        const z = zone('Z-A2UI'), x = z.x + 12, maxW = z.w - 24;
        p.text(`A2UI 扩展地图 · ${queryLabel}`, x, z.y + 18, { type: 'caption', ink: 'tertiary', maxW });
        const mx = x, my = z.y + 42, mw = maxW, mh = 132;
        p.hair(mx, my + mh * 0.5, mx + mw, my + mh * 0.5, { ink: 'ghost' });
        p.hair(mx + mw * 0.45, my, mx + mw * 0.45, my + mh, { ink: 'ghost' });
        const ux = mx + mw * 0.45, uy = my + mh - 18;
        const tx = mx + sel.xy[0] * mw, ty = my + sel.xy[1] * mh;
        p.path([[ux, uy - 6], [ux, ty], [tx, ty]], { stroke: 'vector', sem: 'vector', ink: 'primary' });
        list.forEach((pl, i) => {
          const px = mx + pl.xy[0] * mw, py = my + pl.xy[1] * mh;
          p.ring(px, py, i === selIdx ? 9 : 6, { sem: i === selIdx ? 'vector' : 'memory', ink: i === selIdx ? 'primary' : 'secondary', stroke: i === selIdx ? 'base' : 'hair' });
        });
        p.path([[ux - 6, uy + 6], [ux, uy - 8], [ux + 6, uy + 6]], { closed: true, ink: 'primary', stroke: 'base' });
        list.forEach((pl, i) => {
          const ry = z.y + 206 + i * 54;
          const on = i === selIdx;
          if (on) p.pill(x - 4, ry - 20, maxW + 8, 44, { selected: true, sem: 'vector' });
          p.text(`${pl.index} ${pl.name}`, x + 8, ry - 2, { type: 'body', ink: on ? 'primary' : 'secondary', maxW: 158 });
          p.text(`${pl.distanceM}m`, z.x1 - 16, ry - 2, { type: 'caption', align: 'right', sem: on ? 'vector' : 'neutral', ink: on ? 'primary' : 'tertiary' });
        });
        p.text('Space 导航 · 低头看完整沙盘', x, z.y1 - 20, { type: 'caption', ink: 'tertiary', maxW });
      },
    },
    EdgeCue: {
      meta: { layer: 'agent', zone: null, states: ['dot', 'arc'], maxPush: 'dot', aplCost: '<0.1%', tiers: [1, 2, 3], rule: '主动提示的第一形态：一个语义色光点 + 指向弧，转头才展开。' },
      draw(p, { side = 'R', y = 300, sem = 'memory', mode = 'arc' }) {
        const x = side === 'R' ? 776 : 24, a = side === 'R' ? 0 : Math.PI;
        p.dot(x, y, { sem, r: 4 });
        if (mode !== 'dot') p.arc(x, y, 14, a - 0.7, a + 0.7, { sem, ink: 'tertiary' });
      },
    },
    RailWidget: {
      meta: { layer: 'agent', zone: 'Z-RAIL-L|Z-RAIL-R', dof: 3, states: ['ambient', 'glanced'], maxPush: 'line', aplCost: '≈0.5%/个', tiers: [2], rule: '一个大数字 + 一个小标签；无边框、无图标、无卡片。' },
      draw(p, { side = 'L', slot = 0, value, label, glanced = false, dx = 0, dy = 0 }) {
        const x = (side === 'L' ? 52 : 748) + dx, al = side === 'L' ? 'left' : 'right', y = 110 + slot * 104 + dy;
        p.text(value, x, y, { type: 'hero', ink: glanced ? 'primary' : 'secondary', align: al, maxW: 134 });
        p.text(label, x, y + 38, { type: 'caption', ink: 'tertiary', align: al, maxW: 134 });
      },
    },
    LandmarkPin: {
      meta: { layer: 'world', zone: null, states: ['dot', 'revealed'], maxPush: 'dot', aplCost: '<0.2%', tiers: [1, 2], rule: '6px 光点 + 1px 竖引线；头锥驻留 600ms 才揭示名称。' },
      draw(p, { x, y, revealed = false, name, fact, sem = 'neutral' }) {
        p.dot(x, y, { ink: revealed ? 'primary' : 'secondary', sem: revealed ? 'memory' : sem, r: revealed ? 4 : 3 });
        p.hair(x, y + 5, x, y + 22, { ink: 'tertiary' });
        if (revealed && name) {
          p.text(name, x + 12, y - 2, { type: 'body' });
          if (fact) p.text(fact, x + 12, y + 26, { type: 'caption', ink: 'secondary' });
        }
      },
    },
    WorldTag: {
      meta: { layer: 'world', zone: null, states: ['bracket', 'labeled'], maxPush: 'line', aplCost: '1–2%', tiers: [2], exemptCore: true, rule: '仅被注视 ≥600ms 的物体：四角括号 + 引线 + ≤2 行标签。' },
      draw(p, { box: [x, y, w, h], title, sub, labeled = true }) {
        p.brackets(x, y, w, h);
        if (labeled) {
          p.path([[x + w, y], [x + w + 22, y - 24], [x + w + 30, y - 24]], { stroke: 'hair', ink: 'tertiary' });
          if (title) p.text(title, x + w + 36, y - 26, { type: 'body' });
          if (sub) p.text(sub, x + w + 36, y + 4, { type: 'caption', ink: 'secondary' });
        }
      },
    },
    PathChevrons: {
      meta: { layer: 'world', zone: null, states: ['approach'], maxPush: null, aplCost: '<0.5%', tiers: [1], rule: '只在动作前 30m 出现于地面；纯图形，无文字。' },
      draw(p, { x, items }) {
        items.forEach(([y, s]) => p.path([[x - s, y + s * 0.5], [x, y - s * 0.2], [x + s, y + s * 0.5]], { stroke: 'vector', sem: 'vector', ink: 'secondary' }));
      },
    },
    MicroMap: {
      meta: { layer: 'agent', zone: 'Z-INTEL', states: ['route'], maxPush: 'card', aplCost: '2–4%', tiers: [1], rule: '移动中的 Intelligence UI：航向朝上，只画路线与目标。' },
      draw(p, { query, dist }) {
        const z = zone('Z-INTEL');
        p.text(query, z.x + 8, z.y + 16, { type: 'caption', ink: 'tertiary', maxW: z.w - 16 });
        const ux = z.x + 70, uy = z.y + 146;
        p.hair(ux - 18, z.y + 40, ux - 18, z.y + 156, { ink: 'ghost' });
        p.hair(ux + 18, z.y + 40, ux + 18, z.y + 156, { ink: 'ghost' });
        p.path([[ux, uy - 6], [ux, z.y + 70], [z.x + 150, z.y + 70]], { stroke: 'vector', sem: 'vector' });
        p.ring(z.x + 156, z.y + 70, 7, { sem: 'vector' });
        p.path([[ux - 6, uy + 6], [ux, uy - 8], [ux + 6, uy + 6]], { ink: 'primary', stroke: 'base', closed: true });
        p.text(dist, z.x + 182, z.y + 106, { type: 'caption', align: 'right' });
      },
    },
    MapSandbox: {
      meta: { layer: 'agent', zone: 'Z-PANEL-R', states: ['overview', 'focus'], maxPush: null, aplCost: '5–12%', tiers: [2], rule: '2.5D 航向对齐沙盘：发丝网格 + 线框建筑 + 翡翠路线；禁止底板。' },
      draw(p, { title, dist, place, zoom = 0.68 }) {
        const z = zone('Z-PANEL-R'), q = iso([636, 344], zoom);
        p.text(title, z.x + 12, z.y + 18, { type: 'caption', ink: 'tertiary', maxW: z.w - 24 });
        ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y + 36, z.w, z.h - 36); ctx.clip();
        for (let i = -150; i <= 210; i += 30) { p.path([q(i, -150), q(i, 210)], { stroke: 'hair', ink: 'ghost' }); p.path([q(-150, i), q(210, i)], { stroke: 'hair', ink: 'ghost' }); }
        const box = (x0, y0, x1, y1, h) => {
          const b = [q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1)], t = [q(x0, y0, h), q(x1, y0, h), q(x1, y1, h), q(x0, y1, h)];
          p.path(t, { stroke: 'hair', ink: 'tertiary', closed: true });
          [1, 2, 3].forEach((i) => p.path([b[i], t[i]], { stroke: 'hair', ink: 'tertiary' }));
        };
        box(10, 10, 70, 80, 40); box(120, -50, 160, 30, 55); box(-90, 20, -50, 80, 24);
        const u = q(100, 120), t = q(-40, -10);
        p.path([q(100, 112), q(100, -10), q(-40, -10)], { stroke: 'vector', sem: 'vector' });
        p.ring(t[0], t[1], 8, { sem: 'vector' }); p.dot(t[0], t[1], { sem: 'vector', r: 2.5 });
        p.path([[u[0] - 7, u[1] + 7], [u[0], u[1] - 9], [u[0] + 7, u[1] + 7]], { closed: true, ink: 'primary' });
        ctx.restore();
        p.text(dist, z.x + 16, z.y + 68, { type: 'title' });
        p.text(place, z.x + 16, z.y + 98, { type: 'caption', ink: 'secondary', maxW: z.w - 32 });
      },
    },
    ChipRow: {
      meta: { layer: 'agent', zone: null, states: ['idle', 'focused'], maxPush: null, aplCost: '1–2%', tiers: [2, 3], rule: '描边胶囊，焦点 = 亮度提升 + 4% 微填充；≤ 3 个；1D 指环选择。' },
      draw(p, { items, focus = 0, y = 486, cx = 400 }) {
        const pad = 18, gap = 12, hgt = 40;
        const ws = items.map((s) => p.measure(s, 'body') + pad * 2);
        let x = cx - (ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1)) / 2;
        items.forEach((s, i) => {
          p.pill(x, y - hgt / 2, ws[i], hgt, { selected: i === focus });
          p.text(s, x + ws[i] / 2, y, { type: 'body', align: 'center', ink: i === focus ? 'primary' : 'secondary' });
          x += ws[i] + gap;
        });
      },
    },
    ClutchPill: {
      meta: { layer: 'system', zone: null, states: ['proposed'], maxPush: 'line', aplCost: '<0.5%', tiers: [1, 2, 3], rule: '系统“想”切换形态时只提议；单击确认，3s 不理会即消失。' },
      draw(p, { text }) {
        const w = p.measure(text, 'caption') + 36;
        p.pill(224, 484, w, 30, {});
        p.text(text, 224 + w / 2, 499, { type: 'caption', ink: 'tertiary', align: 'center' });
      },
    },
    SafetyBanner: {
      meta: { layer: 'system', zone: 'Z-TOP', states: ['alert'], maxPush: 'card', aplCost: '1–3%', tiers: [0, 1, 2, 3], rule: 'P0 唯一可占用 Z-TOP 的组件；穿透一切档位与会话锁。' },
      draw(p, { text }) {
        const w = p.measure(text, 'title');
        p.glyph('alert', 400 - w / 2 - 22, 30, { sem: 'alert' });
        p.text(text, 400 - w / 2 + 2, 30, { type: 'title', sem: 'alert' });
      },
    },
    ThreadView: {
      meta: { layer: 'app', zone: 'Z-STAGE', states: ['read', 'compose'], maxPush: null, aplCost: '3–8%', tiers: [3], rule: '无气泡：对方亮、我方暗 + 翡翠竖标；最多 4 条。' },
      draw(p, { title, messages }) {
        const L = 160, R = 640;
        p.text(title, L, 76, { type: 'caption', ink: 'tertiary' });
        p.hair(L, 98, R, 98, { ink: 'ghost' });
        let y = 132;
        messages.slice(-4).forEach((m) => {
          if (m.me) {
            p.text(m.text, R - 14, y + 24, { type: 'body', ink: 'secondary', align: 'right', maxW: 420 });
            p.path([[R, y + 10], [R, y + 38]], { stroke: 'base', sem: 'vector', ink: 'secondary' });
          } else {
            p.text(m.from, L, y, { type: 'caption', ink: 'tertiary' });
            p.text(m.text, L, y + 28, { type: 'body', maxW: 430 });
          }
          y += 74;
        });
      },
    },
    ChunkReader: {
      meta: { layer: 'app', zone: 'Z-STAGE', states: ['digest', 'page'], maxPush: null, aplCost: '5–12%', tiers: [3], rule: '标题 + 3 条摘要 + 1 条“与你有关”；分页不滚动。' },
      draw(p, { source, title, bullets, related, page }) {
        const L = 160, R = 640;
        p.text(source, L, 76, { type: 'caption', ink: 'tertiary' });
        title.forEach((t, i) => p.text(t, L, 118 + i * 38, { type: 'title', maxW: R - L }));
        let y = 118 + title.length * 38 + 26;
        bullets.forEach((b) => { p.hair(L, y, L + 10, y, { ink: 'tertiary', stroke: 'base' }); p.text(b, L + 22, y, { type: 'body', ink: 'secondary', maxW: R - L - 24 }); y += 40; });
        p.text(related, L, y + 14, { type: 'body', sem: 'memory', maxW: R - L });
        p.hair(L, 506, R, 506, { ink: 'ghost' });
        p.hair(L, 506, L + ((R - L) * page[0]) / page[1], 506, { ink: 'secondary', stroke: 'base' });
        p.text(`${page[0]} / ${page[1]}`, R, 482, { type: 'caption', ink: 'tertiary', align: 'right' });
      },
    },
    TreeView: {
      meta: { layer: 'app', zone: 'Z-STAGE', states: ['post', 'level1', 'level2'], maxPush: null, aplCost: '5–12%', tiers: [3], rule: '最多 2 级；层级 = 1px 缩进竖线；投票 = 等宽数字。' },
      draw(p, { sub, post, votes, comments, focus = 0 }) {
        const L = 160, R = 640;
        p.text(sub, L, 76, { type: 'caption', ink: 'tertiary' });
        p.text(post, L, 116, { type: 'title', maxW: R - L });
        p.text(votes, R, 76, { type: 'caption', ink: 'secondary', align: 'right' });
        let y = 172;
        comments.slice(0, 4).forEach((c, i) => {
          const depth = Math.min(2, c.depth || 0), x = L + depth * 28;
          if (depth) p.hair(x - 14, y - 14, x - 14, y + 32, { ink: 'tertiary' });
          p.text(c.text, x, y, { type: 'body', ink: i === focus ? 'primary' : 'secondary', maxW: R - x });
          p.text(c.votes, x, y + 28, { type: 'caption', ink: 'tertiary' });
          y += 74;
        });
      },
    },
    MediaStage: {
      meta: { layer: 'app', zone: 'Z-STAGE|Z-RAIL-R|Z-INTEL', states: ['4x5', '9x16', 'pir'], maxPush: null, aplCost: '10–55% (PiR ≤6%)', tiers: [1, 3], rule: '媒体漂浮于现实：黑位透明、高光 0.75、边缘羽化；步态触发收为 PiR 小窗。' },
      draw(p, { img, src, aspect = '4x5', author, caption, meta = [], gain = 1, liked = false }) {
        if (aspect === 'pir') {
          const z = zone('Z-INTEL'), d = { x: z.x + 14, y: z.y + 28, w: 160, h: 90 };
          if (img) p.media(img, src, d, { gain: Math.min(0.65, gain) });
          p.glyph('pause', d.x + d.w / 2, d.y + d.h / 2, { ink: 'primary' });
          p.text('步态暂停 · 音频继续', z.x + 14, z.y + 138, { type: 'caption', ink: 'tertiary', maxW: 168 });
          return;
        }
        const d = aspect === '9x16' ? { x: 280, y: 52, w: 240, h: 422 } : { x: 230, y: 54, w: 340, h: 420 };
        if (img) p.media(img, src, d, { gain });
        if (author) p.text(author, d.x, d.y + d.h + 24, { type: 'body', maxW: 160 });
        if (caption) p.text(caption, d.x + d.w, d.y + d.h + 24, { type: 'caption', ink: 'secondary', align: 'right', maxW: 190 });
        if (liked) p.glyph('heart', d.x + d.w / 2, d.y + d.h / 2, { sem: 'alert', ink: 'primary' });
        meta.forEach((m, i) => {
          const y = 250 + i * 74;
          p.glyph(m.glyph, 684, y, { ink: m.active ? 'primary' : 'secondary', sem: m.sem });
          p.text(m.value, 684, y + 30, { type: 'caption', ink: 'tertiary', align: 'center' });
        });
      },
    },
    VectorStage: {
      meta: { layer: 'app', zone: 'Z-STAGE', states: ['play', 'paused'], maxPush: null, aplCost: '6–15%', tiers: [3], rule: '矢量发光街机/桌面棋盘：纯线框 + 单一信号色，头部姿态 + 单键控制，APL ≤ 15%。' },
      draw(p, { title = 'ORBIT GLIDE', score = '01,480', steer = 0, gates = [], paused = false }) {
        const L = 150, R = 650, horizon = 210;
        p.text(title, L, 76, { type: 'caption', ink: 'tertiary' });
        p.text(score, R, 76, { type: 'title', align: 'right' });
        p.hair(L, horizon, R, horizon, { ink: 'ghost' });
        for (let i = -3; i <= 3; i++) {
          const bx = 400 + i * 74 - steer * 42;
          p.hair(400 + i * 14, horizon, Math.max(L, Math.min(R, bx)), 490, { ink: 'ghost' });
        }
        const gateList = gates.length ? gates : [[0.28, -28], [0.64, 34]];
        gateList.forEach(([zDepth, offset]) => {
          const gy = horizon + zDepth * 260, gw = 34 + zDepth * 90, gh = 22 + zDepth * 52;
          const gx = 400 + offset * zDepth - steer * 38 * zDepth;
          p.brackets(gx - gw / 2, gy - gh / 2, gw, gh, { sem: 'vector', ink: zDepth > 0.5 ? 'primary' : 'secondary' });
        });
        const px = 400 + steer * 55, py = 446;
        p.path([[px, py - 18], [px - 28, py + 14], [px, py + 6], [px + 28, py + 14]], { closed: true, stroke: 'base', ink: 'primary' });
        p.dot(px, py - 2, { sem: 'vector', r: 3 });
        p.text(paused ? '已暂停 · 单击继续' : '拖动视角偏航转向 · 单击脉冲推进', 400, 504, { type: 'caption', ink: 'tertiary', align: 'center' });
      },
    },

    // ───────── One Day Top-Right Orb, Walking Service Panel & Always-On Companion (ADR-003) ─────────
    TopRightOrb: {
      meta: {
        layer: 'agent', zone: 'Z-ORB-TR', dof: 0,
        states: ['message', 'calendar', 'ai', 'weather'], maxPush: 'dot', aplCost: '0.5–1.3%', tiers: [1, 2, 3],
        rule: 'One Day 风格全局右上角圆形缩略提示（应用类型图标 + 信息类型微标），位于 Z-CLEAR 外，步行无导航时 99% 通透；信息阅读/处理完毕后直接消失（0% APL），不残留“已清空”占位图标。',
      },
      draw(p, { appType = 'message', label = '消息 · 2', count = 2, sem = 'vector', expanded = false }) {
        const z = zone('Z-ORB-TR');
        const cx = z.cx + 2, cy = z.y + 38, r = 25;
        const pulse = 0.72 + 0.28 * Math.sin(frame.time * 2.8);
        // Subtle outer breathing halo & semantic ring (pure light outline, zero solid fill)
        p.ring(cx, cy, r + 5, { sem, ink: 'ghost', stroke: 'hair', k: expanded ? 0.9 : pulse * 0.65 });
        p.ring(cx, cy, r, { sem, ink: 'primary', stroke: expanded ? 'base' : 'capsuleOutline' });
        if (count > 0) {
          p.dot(cx + 18, cy - 18, { sem: appType === 'ai' ? 'memory' : sem, ink: 'primary', r: 4.5 });
        }
        // Crisp optical line icon representing App Type inside the orb
        if (appType === 'message') {
          p.path([[cx - 10, cy - 7], [cx + 10, cy - 7], [cx + 10, cy + 5], [cx - 2, cy + 5], [cx - 8, cy + 10], [cx - 8, cy + 5], [cx - 10, cy + 5]], { closed: true, sem, ink: 'primary', stroke: 'base' });
        } else if (appType === 'calendar') {
          p.path([[cx - 9, cy - 7], [cx + 9, cy - 7], [cx + 9, cy + 9], [cx - 9, cy + 9]], { closed: true, sem, ink: 'primary', stroke: 'base' });
          p.hair(cx - 9, cy - 2, cx + 9, cy - 2, { sem, ink: 'primary' });
          p.dot(cx, cy + 4, { sem, r: 2 });
        } else if (appType === 'ai') {
          p.path([[cx, cy - 11], [cx + 4, cy - 4], [cx + 11, cy], [cx + 4, cy + 4], [cx, cy + 11], [cx - 4, cy + 4], [cx - 11, cy], [cx - 4, cy - 4]], { closed: true, sem, ink: 'primary', stroke: 'base' });
        } else {
          p.arc(cx, cy + 3, 10, Math.PI, 0, { sem, ink: 'primary', stroke: 'base' });
          p.hair(cx - 10, cy + 3, cx + 10, cy + 3, { sem, ink: 'primary' });
        }
        p.text(label, cx, z.y + 84, { type: 'caption', align: 'center', sem, ink: expanded ? 'primary' : 'secondary', maxW: 104 });
      },
    },
    AlwaysOnStrip: {
      meta: {
        layer: 'agent', zone: 'Z-TOP|Z-CAPSULE', dof: 0,
        states: ['top', 'bottom', 'arrived'], maxPush: 'line', aplCost: '1.2–3.0%', tiers: [1, 2],
        rule: '环境识别 Always-On 持续伴随微条（如找洗手间/登机口）：支持顶部上方或底部下方双位切换，全程在 Z-CLEAR 净空外。',
      },
      draw(p, { position = 'top', label = '洗手间 · 前方右转', distText = '28m · B1', glyph = 'turnRight', sem = 'intel', arrived = false }) {
        const isTop = position === 'top';
        const y = isTop ? 30 : 550;
        const w = isTop ? 416 : 374;
        const x0 = 400 - w / 2;
        const effSem = arrived ? 'vector' : sem;
        p.pill(x0, y - 20, w, 40, { selected: arrived, sem: effSem });
        p.dot(x0 + 18, y, { sem: effSem, r: 3.5 });
        p.glyph(glyph, x0 + 38, y, { sem: effSem });
        p.text(arrived ? '✓ 已到达目标附近' : label, x0 + 58, y, { type: 'body', ink: 'primary', maxW: w - 168 });
        p.text(arrived ? '0m' : distText, x0 + w - 14, y, { type: 'caption', sem: effSem, ink: 'primary', align: 'right', maxW: 102 });
      },
    },
    WalkingServicePanel: {
      meta: {
        layer: 'agent', zone: 'Z-FOCUS-WIN', dof: 0, exemptCore: true,
        states: ['feed', 'message-reply', 'schedule-todo', 'dashboard'], maxPush: null, aplCost: '2–12%', tiers: [1, 2],
        rule: '被动避中心、主动居正中：用户从右上角 TopRightOrb 主动展开通知详情、信息列表、消息速回、日程待办或轻看板时，居中呈现于波导黄金中心区 Z-FOCUS-WIN，双眸零斜视。',
      },
      draw(p, {
        mode = 'feed', focusIdx = 0, fromOrb = true,
        items = [
          { type: '消息', app: 'Lin · WhatsApp', time: '刚刚', summary: '我到广场喷泉边了，要帮你带杯热拿铁吗？', short: '广场喷泉边等你', sem: 'vector' },
          { type: '日程', app: '15:00 光波导评审', time: '34′ 后', summary: 'A 栋 4F 会议室 · 已同步第 4 页指标更新', short: 'A 栋 4F · 34′ 后', sem: 'intel' },
          { type: 'AI', app: '附近活动推荐', time: '60m', summary: '蓝瓶清澄限时手冲杯测展，剩 4 席免费品鉴', short: '手冲杯测展 · 60m', sem: 'memory' },
        ],
        messages = [
          { from: 'Lin', text: '我到广场喷泉边了' },
          { from: 'Lin', text: '要帮你带杯热拿铁吗？' },
        ],
        replySent = false,
        todos = [
          { text: '确认 60° 旁观视窗标定', done: true },
          { text: '同步评审 PPT 第 4 页', done: false },
          { text: '出发前带好折叠伞', done: false },
        ],
      }) {
        const z = zone('Z-FOCUS-WIN');
        const x0 = z.x + 4, y0 = z.y + 4, w = z.w - 8, h = z.h - 8;
        const winSem = mode === 'schedule-todo' || mode === 'dashboard' ? 'intel' : 'vector';
        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'tertiary' });
        p.brackets(x0, y0, w, h, { sem: winSem, ink: 'primary', stroke: 'base' });
        if (fromOrb) p.path([[x0 + w, y0 + 18], [730, 120]], { sem: winSem, ink: 'ghost', stroke: 'hair', dash: [4, 4] });

        if (mode === 'feed') {
          p.dot(x0 + 18, y0 + 22, { sem: 'vector', r: 3.5 });
          p.text('通知与信息详情 · 视野正中展开', x0 + 32, y0 + 22, { type: 'caption', sem: 'vector', ink: 'primary', maxW: 290 });
          p.text('←/→ 选条 · Space 进入', x0 + w - 14, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 210 });
          p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });

          const splitX = x0 + 236;
          p.hair(splitX, y0 + 54, splitX, y0 + h - 16, { ink: 'ghost' });
          // Left Column: Full Notification List
          items.forEach((it, i) => {
            const ry = y0 + 88 + i * 94;
            const sel = i === (Math.abs(focusIdx) % items.length);
            if (sel) p.pill(x0 + 12, ry - 30, 212, 74, { selected: true, sem: it.sem });
            p.dot(x0 + 24, ry - 10, { sem: it.sem, r: sel ? 3.5 : 2.5, ink: sel ? 'primary' : 'tertiary' });
            p.text(`${it.type} · ${it.time}`, x0 + 36, ry - 10, { type: 'caption', sem: it.sem, ink: sel ? 'primary' : 'secondary', maxW: 176 });
            p.text(it.short, x0 + 24, ry + 20, { type: 'caption', ink: sel ? 'primary' : 'tertiary', maxW: 188 });
          });

          // Right Column: Expanded Detail Preview of Selected Item
          const cur = items[Math.abs(focusIdx) % items.length];
          const rx = splitX + 18;
          p.text(`${cur.app}`, rx, y0 + 74, { type: 'caption', sem: cur.sem, ink: 'primary', maxW: 262 });
          p.text(cur.type === '消息' ? '最新消息正文' : cur.type === '日程' ? '日程详情' : 'AI 洞察摘要', rx, y0 + 106, { type: 'caption', ink: 'tertiary', maxW: 262 });
          p.text(cur.summary.slice(0, 10), rx, y0 + 150, { type: 'body', ink: 'primary', maxW: 262 });
          if (cur.summary.length > 10) p.text(cur.summary.slice(10), rx, y0 + 184, { type: 'body', ink: 'primary', maxW: 262 });
          p.hair(rx, y0 + 230, x0 + w - 16, y0 + 230, { ink: 'ghost' });
          p.pill(rx, y0 + 256, 256, 40, { selected: true, sem: cur.sem });
          p.text(cur.type === '日程' ? 'Space · 进入日程待办交互' : 'Space · 进入消息回复面板', rx + 128, y0 + 276, { type: 'caption', align: 'center', sem: cur.sem, ink: 'primary', maxW: 244 });
          p.text('读完下滑直接归零 · 0% 透视', rx, y0 + 332, { type: 'caption', ink: 'tertiary', maxW: 262 });
        } else if (mode === 'message-reply') {
          p.dot(x0 + 18, y0 + 22, { sem: 'vector', r: 3.5 });
          p.text('‹ 消息服务交互 · Lin (WhatsApp)', x0 + 32, y0 + 22, { type: 'caption', sem: 'vector', ink: 'primary', maxW: 310 });
          p.text('视野居中 · 步行速回', x0 + w - 14, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 180 });
          p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });

          const splitX = x0 + 286;
          p.hair(splitX, y0 + 54, splitX, y0 + h - 16, { ink: 'ghost' });
          messages.slice(-4).forEach((m, i) => {
            const my = y0 + 76 + i * 74;
            p.text(m.me ? '我 · 已发送' : `${m.from} · 刚刚`, x0 + 16, my, { type: 'caption', sem: m.me ? 'intel' : 'vector', ink: 'secondary', maxW: 254 });
            p.text(m.text, x0 + 16, my + 28, { type: 'body', ink: 'primary', maxW: 256 });
          });

          const rx = splitX + 16;
          p.text('快捷回复 / 语音听写', rx, y0 + 76, { type: 'caption', ink: 'tertiary', maxW: 214 });
          const replies = ['5 分钟到，要热拿铁', '刚过路口，马上见', '🎤 语音听写回复'];
          replies.forEach((rTxt, i) => {
            const py = y0 + 108 + i * 56;
            const sel = !replySent && i === (Math.abs(focusIdx) % replies.length);
            p.pill(rx, py, 214, 42, { selected: sel, sem: sel ? 'vector' : 'neutral' });
            p.text(rTxt, rx + 14, py + 21, { type: 'caption', sem: sel ? 'vector' : 'neutral', ink: sel ? 'primary' : 'secondary', maxW: 192 });
          });
          p.text(replySent ? '✓ 已发出 · 读完直接消失' : '←/→ 选回复 · Space 发送', rx, y0 + 318, { type: 'caption', sem: replySent ? 'vector' : 'neutral', ink: replySent ? 'primary' : 'tertiary', maxW: 214 });
        } else if (mode === 'schedule-todo') {
          p.dot(x0 + 18, y0 + 22, { sem: 'intel', r: 3.5 });
          p.text('‹ 日程与待办交互面板', x0 + 32, y0 + 22, { type: 'caption', sem: 'intel', ink: 'primary', maxW: 280 });
          p.text('←/→ 选待办 · Space 勾选', x0 + w - 14, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 210 });
          p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });

          const splitX = x0 + 236;
          p.hair(splitX, y0 + 54, splitX, y0 + h - 16, { ink: 'ghost' });
          p.text('今日日程', x0 + 16, y0 + 72, { type: 'caption', ink: 'tertiary' });
          [
            { t: '15:00', title: '光波导设计评审', sub: 'A 栋 4F · 34′ 后', active: true },
            { t: '16:30', title: '户外 30°FoV 实测', sub: '表参道步行路线' },
            { t: '19:00', title: '家庭晚餐', sub: '镰仓线已订票' },
          ].forEach((ev, i) => {
            const ey = y0 + 114 + i * 86;
            p.text(ev.t, x0 + 16, ey, { type: 'caption', sem: ev.active ? 'intel' : 'neutral', ink: ev.active ? 'primary' : 'tertiary' });
            p.text(ev.title, x0 + 16, ey + 26, { type: 'body', ink: ev.active ? 'primary' : 'secondary', maxW: 206 });
            p.text(ev.sub, x0 + 16, ey + 52, { type: 'caption', ink: 'tertiary', maxW: 206 });
          });

          const rx = splitX + 16;
          p.text('可交互待办清单', rx, y0 + 72, { type: 'caption', ink: 'tertiary' });
          todos.slice(0, 3).forEach((td, i) => {
            const ty = y0 + 124 + i * 74;
            const sel = i === (Math.abs(focusIdx) % todos.length);
            if (sel) p.pill(rx, ty - 22, 264, 52, { selected: true, sem: td.done ? 'vector' : 'intel' });
            p.text(td.done ? '✓' : '○', rx + 16, ty + 4, { type: 'body', sem: td.done ? 'vector' : 'intel', ink: 'primary' });
            p.text(td.text, rx + 42, ty + 4, { type: 'caption', ink: td.done ? 'tertiary' : 'primary', maxW: 214 });
          });
          p.text('勾选即时同步至个人工作区', rx, y0 + 356, { type: 'caption', ink: 'tertiary', maxW: 264 });
        } else {
          // mode === 'dashboard': Centered Non-Navigation Walking Glance Board
          p.dot(x0 + 18, y0 + 22, { sem: 'intel', r: 3.5 });
          p.text('步行轻信息看板 · 非导航态', x0 + 32, y0 + 22, { type: 'caption', sem: 'intel', ink: 'primary', maxW: 280 });
          p.text('看完下滑即刻归零', x0 + w - 14, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 180 });
          p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });

          const splitX = x0 + 252;
          p.hair(splitX, y0 + 56, splitX, y0 + h - 18, { ink: 'ghost' });
          p.text('14:26', x0 + 18, y0 + 96, { type: 'hero', ink: 'primary', maxW: 160 });
          p.text('阴天 18° · 16:15 阵雨 68%', x0 + 18, y0 + 150, { type: 'caption', sem: 'intel', ink: 'secondary', maxW: 220 });
          p.hair(x0 + 18, y0 + 190, splitX - 18, y0 + 190, { ink: 'ghost' });
          p.text('正在播放', x0 + 18, y0 + 220, { type: 'caption', ink: 'tertiary' });
          p.text('♪ 坂本龙一 · Aqua', x0 + 18, y0 + 256, { type: 'body', sem: 'vector', ink: 'primary', maxW: 220 });
          p.text('耳机空间音频 · 42% 音量', x0 + 18, y0 + 292, { type: 'caption', ink: 'tertiary', maxW: 220 });

          const rx = splitX + 18;
          p.text('下一日程', rx, y0 + 78, { type: 'caption', ink: 'tertiary' });
          p.text('15:00  光波导设计评审', rx, y0 + 114, { type: 'body', ink: 'primary', maxW: 248 });
          p.text('A 栋 4F · 距开始 34 分钟', rx, y0 + 148, { type: 'caption', sem: 'intel', ink: 'secondary', maxW: 248 });
          p.hair(rx, y0 + 186, x0 + w - 18, y0 + 186, { ink: 'ghost' });
          p.text('待办 1/3 完成 · 未读消息 2 条', rx, y0 + 220, { type: 'caption', sem: 'memory', ink: 'primary', maxW: 248 });
          p.pill(rx, y0 + 256, 246, 40, { selected: true, sem: 'intel' });
          p.text('Space · 进入日程待办交互', rx + 123, y0 + 276, { type: 'caption', align: 'center', sem: 'intel', ink: 'primary', maxW: 232 });
          p.text('零导航干扰 · 仅按需瞥见', rx, y0 + 332, { type: 'caption', ink: 'tertiary', maxW: 248 });
        }
      },
    },
    ProactiveA2UIWindow: {
      meta: {
        layer: 'agent', zone: 'Z-FOCUS-WIN', dof: 0, exemptCore: true,
        states: ['open', 'action-focus', 'receipt'], maxPush: null, aplCost: '2–14%', tiers: [1, 2, 3],
        rule: 'AI 主动推荐从小到大闭环的完整 A2UI 窗口：前期仅出微提示，经用户确认后于视野正中 Z-FOCUS-WIN 展开活动详情、AI 推荐理由、方位微图与一键动作回执。',
      },
      draw(p, {
        kicker = 'AI 主动推荐 · 附近精选活动', distanceLabel = '步行 1 分钟 · 60m',
        title = '蓝瓶 · 限时手冲杯测展', badges = '免费入场 · 剩 4 席 · 15:00 前空档',
        reasons = [
          '• 匹配你刚看过的浅烘手冲教程',
          '• 距 15:00 评审还有 34 分钟空档',
          '• 现场免费品鉴 3 款水洗耶加雪菲',
        ],
        actions = ['预约 14:35 席位', '步行引导 60m', '暂不前往'],
        focusAction = 0, stage = 'open', receiptText = '已预留 14:35 快速杯测席位 · 入场码 #A08',
      }) {
        const z = zone('Z-FOCUS-WIN');
        const x0 = z.x + 4, y0 = z.y + 4, w = z.w - 8, h = z.h - 8;
        const isReceipt = stage === 'receipt';
        const mainSem = isReceipt ? 'vector' : 'memory';

        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'tertiary' });
        p.brackets(x0, y0, w, h, { sem: mainSem, ink: 'primary', stroke: 'base' });

        // Top Window Title Bar
        p.dot(x0 + 18, y0 + 22, { sem: mainSem, r: 3.5 });
        p.text(isReceipt ? '✓ AI 推荐已执行 · 服务回执' : kicker, x0 + 32, y0 + 22, { type: 'caption', sem: mainSem, ink: 'primary', maxW: 310 });
        p.text(distanceLabel, x0 + w - 14, y0 + 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 170 });
        p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });

        // Split Body: Left Event & Personalized AI Rationale | Right Mini Spatial Vector Map
        const splitX = x0 + 336;
        p.hair(splitX, y0 + 56, splitX, y0 + 308, { ink: 'ghost' });

        p.text(title, x0 + 16, y0 + 78, { type: 'title', ink: 'primary', maxW: 310 });
        p.text(badges, x0 + 16, y0 + 114, { type: 'caption', sem: 'vector', ink: 'primary', maxW: 310 });
        p.hair(x0 + 16, y0 + 140, splitX - 16, y0 + 140, { ink: 'ghost' });
        p.text('AI 为你推荐的理由', x0 + 16, y0 + 164, { type: 'caption', ink: 'tertiary', maxW: 306 });
        reasons.slice(0, 3).forEach((ln, i) => {
          p.text(ln, x0 + 16, y0 + 200 + i * 36, { type: 'caption', ink: 'primary', maxW: 310 });
        });

        // Right Spatial Orientation Mini-Map (heading-up vector street block)
        const mx0 = splitX + 14, my0 = y0 + 62, mw = w - (splitX - x0) - 26, mh = 236;
        p.text('航向方位图', mx0 + mw / 2, my0 + 10, { type: 'caption', align: 'center', ink: 'tertiary', maxW: mw });
        // Perspective block grid
        p.hair(mx0 + 24, my0 + 40, mx0 + 24, my0 + mh - 24, { ink: 'ghost' });
        p.hair(mx0 + mw - 24, my0 + 40, mx0 + mw - 24, my0 + mh - 24, { ink: 'ghost' });
        p.hair(mx0 + 10, my0 + 96, mx0 + mw - 10, my0 + 96, { ink: 'ghost' });
        p.hair(mx0 + 10, my0 + 166, mx0 + mw - 10, my0 + 166, { ink: 'ghost' });
        // Dotted walking vector from user (bottom) to event pin (upper-right)
        const ux = mx0 + mw * 0.42, uy = my0 + mh - 36;
        const dx = mx0 + mw * 0.72, dy = my0 + 66;
        p.path([[ux, uy], [ux, my0 + 96], [dx, my0 + 96], [dx, dy]], { sem: mainSem, stroke: 'base', ink: 'primary', dash: [5, 4] });
        p.path([[ux, uy - 8], [ux - 7, uy + 6], [ux + 7, uy + 6]], { closed: true, sem: 'vector', stroke: 'base', ink: 'primary' });
        p.ring(dx, dy, 10, { sem: mainSem, ink: 'secondary', stroke: 'hair' });
        p.dot(dx, dy, { sem: mainSem, r: 4 });
        p.text('60m', dx, dy - 22, { type: 'caption', align: 'center', sem: mainSem, ink: 'primary' });
        p.text('东侧拱廊入口', mx0 + mw / 2, my0 + mh - 10, { type: 'caption', align: 'center', ink: 'secondary', maxW: mw });

        // Bottom Interactive Action Bar / Receipt Bar
        p.hair(x0 + 14, y0 + 318, x0 + w - 14, y0 + 318, { ink: 'ghost' });
        if (isReceipt) {
          p.pill(x0 + 16, y0 + 332, w - 32, 40, { selected: true, sem: 'vector' });
          p.text(`✓ ${receiptText}`, x0 + w / 2, y0 + 352, { type: 'caption', align: 'center', sem: 'vector', ink: 'primary', maxW: w - 48 });
        } else {
          const ws = [184, 166, 134];
          let ax = x0 + 16;
          actions.slice(0, 3).forEach((lbl, i) => {
            const pw = ws[i] || 150;
            const sel = i === (Math.abs(focusAction) % 3);
            p.pill(ax, y0 + 332, pw, 38, { selected: sel, sem: sel ? 'memory' : 'neutral' });
            p.text(lbl, ax + pw / 2, y0 + 351, { type: 'caption', align: 'center', sem: sel ? 'memory' : 'neutral', ink: sel ? 'primary' : 'secondary', maxW: pw - 12 });
            ax += pw + 10;
          });
        }
      },
    },

    // ───────── 6DoF SLAM Marker-Based Exclusive Windows (ADR-003 · 3D Perspective + Single-Module Editable) ─────────
    MarkerLockReticle: {
      meta: {
        layer: 'world', zone: null, dof: 6, markerExclusive: true, exemptCore: true,
        states: ['searching', 'acquiring', 'locked'], maxPush: 'dot', aplCost: '< 1%', tiers: [0, 1, 2, 3],
        rule: '识别到手表表盘或桌面训练标靶时的 3D 6DoF SLAM 透视锁焦框 + 空间 XYZ 三轴刻度，严格贴合实体平面倾角。',
      },
      draw(p, { kind = 'watch-face', locked = true, pose = null, head = { yawDeg: 0, pitchDeg: 0 } }) {
        const sem = kind === 'watch-face' ? 'vector' : 'intel';
        const tSec = frame.time > 10000 ? frame.time * 0.001 : frame.time;
        const pulse = 0.72 + 0.28 * Math.sin(tSec * 5.2);
        const effPose = pose || (kind === 'watch-face'
          ? { posM: [0, -0.02, 0.42], yawDeg: -16, tiltDeg: 24, rollDeg: -5 }
          : { posM: [0, -0.03, 0.72], yawDeg: 18, tiltDeg: 18, rollDeg: 0 });
        const basis = buildSlamBasis(effPose);
        const proj = makeSlamProjector(basis, head);
        const o = proj(0, 0, 0.002);
        if (!o.visible) return;

        if (kind === 'watch-face') {
          const r = 0.0285;
          const ringPts = [];
          for (let i = 0; i <= 28; i++) {
            const a = (i / 28) * Math.PI * 2;
            const pt = proj(Math.cos(a) * r, Math.sin(a) * r, 0.002);
            if (pt.visible) ringPts.push([pt.x, pt.y]);
          }
          if (ringPts.length > 4) p.path(ringPts, { closed: true, sem, ink: locked ? 'primary' : 'tertiary', stroke: 'hair', dash: locked ? null : [5, 4], k: locked ? 0.92 : pulse });
          const b = 0.035, l = 0.009;
          [[-b, b, 1, -1], [b, b, -1, -1], [b, -b, -1, 1], [-b, -b, 1, 1]].forEach(([cu, cv, su, sv]) => {
            const p0 = proj(cu + su * l, cv, 0.002), p1 = proj(cu, cv, 0.002), p2 = proj(cu, cv + sv * l, 0.002);
            if (p0.visible && p1.visible && p2.visible) p.path([[p0.x, p0.y], [p1.x, p1.y], [p2.x, p2.y]], { sem, ink: locked ? 'primary' : 'secondary', stroke: 'base' });
          });
          // 3D SLAM XYZ spatial coordinate triad emerging out of the watch dial
          const ax = proj(0.015, 0, 0.002), ay = proj(0, 0.015, 0.002), az = proj(0, 0, 0.018);
          if (ax.visible) p.path([[o.x, o.y], [ax.x, ax.y]], { sem: 'vector', ink: 'secondary', stroke: 'hair' });
          if (ay.visible) p.path([[o.x, o.y], [ay.x, ay.y]], { sem: 'intel', ink: 'secondary', stroke: 'hair' });
          if (az.visible) p.path([[o.x, o.y], [az.x, az.y]], { sem: 'memory', ink: 'primary', stroke: 'hair' });
          p.dot(o.x, o.y, { sem, ink: 'primary', r: 2.2 });
        } else {
          const b = 0.047, l = 0.012;
          [[-b, b, 1, -1], [b, b, -1, -1], [b, -b, -1, 1], [-b, -b, 1, 1]].forEach(([cu, cv, su, sv]) => {
            const p0 = proj(cu + su * l, cv, 0.002), p1 = proj(cu, cv, 0.002), p2 = proj(cu, cv + sv * l, 0.002);
            if (p0.visible && p1.visible && p2.visible) {
              p.path([[p0.x, p0.y], [p1.x, p1.y], [p2.x, p2.y]], { sem, ink: locked ? 'primary' : 'secondary', stroke: 'base', k: locked ? 0.96 : pulse });
              p.dot(p1.x, p1.y, { sem, ink: 'primary', r: 2.2 });
            }
          });
          // 3D SLAM XYZ triad on physical AprilTag stand
          const ax = proj(0.022, 0, 0.002), ay = proj(0, 0.022, 0.002), az = proj(0, 0, 0.026);
          if (ax.visible) p.path([[o.x, o.y], [ax.x, ax.y]], { sem: 'vector', ink: 'secondary', stroke: 'hair' });
          if (ay.visible) p.path([[o.x, o.y], [ay.x, ay.y]], { sem: 'intel', ink: 'secondary', stroke: 'hair' });
          if (az.visible) p.path([[o.x, o.y], [az.x, az.y]], { sem: 'memory', ink: 'primary', stroke: 'base' });
          p.dot(o.x, o.y, { sem, ink: 'primary', r: 2.5 });
        }
      },
    },
    WatchLauncherWindow: {
      meta: {
        layer: 'agent', zone: null, dof: 6, markerExclusive: true, exemptCore: true,
        states: ['launcher', 'jobs', 'service', 'notify'], maxPush: 'line', aplCost: '2–11%', tiers: [0, 1, 2, 3],
        rule: '手表表盘 6DoF SLAM 紧凑立体浮窗（偏心左下腕部，入眼 ≤ 300×400 px）：窗框与文字严格共面同透视倾角，单时刻仅展示 1 个可切换/可编辑模块，具 3D 侧厚与前景视差。',
      },
      draw(p, {
        slot = 'service', timeStr = '14:26', battery = '78%', weather = '阴 18°', focusIdx = 0,
        pinnedApps = ['步行导航', '光灵助手', '日程待办', '语音备忘'],
        jobs = [
          { label: '评审纪要整理', progressPct: 74, sem: 'intel' },
          { label: '16:15 阵雨监测', progressPct: 100, sem: 'memory' },
        ],
        primaryService = { kicker: '当前主服务 · 步行导航', metric: '85 m', title: '右转 · 樱花通', sub: '剩余 3 分钟 · VOR 步行中', isWalking: true },
        event = { tag: 'AI 主动提示', text: '16:15 有阵雨，已规划近屋檐路线', detail: '比原路线仅多 1 分钟，全程避雨', actionLabel: '采纳路线', sem: 'memory', resolved: false },
        pose = null, head = { yawDeg: 0, pitchDeg: 0, camM: [0, 0, 0] },
      }) {
        const tSec = frame.time > 10000 ? frame.time * 0.001 : frame.time;
        const effPose = pose || { posM: [-0.044, -0.046, 0.44], yawDeg: -22, tiltDeg: 26, rollDeg: -8, widthM: 0.064, heightM: 0.048, elevM: 0.044, backOffsetM: 0.010, frontOffsetM: 0.025 };
        const mainSem = slot === 'notify' ? (event.resolved ? 'vector' : (event.sem || 'memory')) : slot === 'jobs' ? 'intel' : 'vector';

        renderSlamHologram(p, {
          pose: effPose, head, sem: mainSem, cardW: 320, cardH: 236, markerHalfW: 0.022, markerHalfH: 0.022,
          drawCard(dp, cw, ch) {
            const x0 = 14, rx = cw - 14;
            dp.dot(x0 + 5, 22, { sem: mainSem, r: 3.5 });
            const titleMap = { launcher: 'WATCH · 快捷启动', jobs: 'WATCH · 后台工作', service: 'WATCH · 主服务', notify: event.resolved ? 'WATCH · 已处理' : `WATCH · ${event.tag}` };
            dp.text(titleMap[slot] || titleMap.launcher, x0 + 16, 22, { type: 'caption', sem: mainSem, ink: 'primary', maxW: 196 });
            dp.text(`${timeStr} ${battery}`, rx, 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 96 });
            dp.hair(x0, 42, rx, 42, { ink: 'ghost' });

            if (slot === 'launcher') {
              dp.text(`${weather} · 自定义入口`, x0, 62, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
              const apps = pinnedApps.length ? pinnedApps.slice(0, 4) : ['步行导航', '光灵助手'];
              apps.forEach((lbl, i) => {
                const col = i % 2, row = Math.floor(i / 2);
                const px = x0 + col * 148, py = 86 + row * 60;
                const sel = i === (Math.abs(focusIdx) % apps.length);
                dp.pill(px, py, 142, 46, { selected: sel, sem: sel ? 'vector' : 'neutral' });
                dp.dot(px + 15, py + 23, { sem: sel ? 'vector' : 'intel', r: 3, ink: sel ? 'primary' : 'secondary' });
                dp.text(lbl, px + 28, py + 23, { type: 'caption', sem: sel ? 'vector' : 'neutral', ink: sel ? 'primary' : 'secondary', maxW: 106 });
              });
              dp.text('放下手腕归零 · 0% APL', x0, ch - 18, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            } else if (slot === 'jobs') {
              dp.text('Agent 后台运转中', x0, 66, { type: 'body', sem: 'intel', ink: 'primary', maxW: cw - 28 });
              jobs.slice(0, 2).forEach((jb, i) => {
                const jy = 108 + i * 54;
                dp.text(jb.label, x0, jy, { type: 'caption', ink: 'primary', maxW: 214 });
                dp.text(`${jb.progressPct}%`, rx, jy, { type: 'caption', align: 'right', sem: jb.sem || 'intel', ink: 'primary', maxW: 64 });
                dp.hair(x0, jy + 22, rx, jy + 22, { ink: 'ghost' });
                const pw = Math.max(10, ((rx - x0) * Math.min(100, jb.progressPct)) / 100);
                dp.path([[x0, jy + 22], [x0 + pw, jy + 22]], { sem: jb.sem || 'intel', stroke: 'vector', ink: 'primary' });
              });
              dp.text('←/→ 切换表盘单模块', x0, ch - 18, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            } else if (slot === 'service') {
              dp.text(primaryService.kicker, x0, 66, { type: 'caption', sem: 'vector', ink: 'secondary', maxW: cw - 28 });
              dp.text(primaryService.metric, x0, 114, { type: 'hero', ink: 'primary', maxW: cw - 28 });
              dp.text(primaryService.title, x0, 162, { type: 'body', ink: 'primary', maxW: cw - 28 });
              dp.text(primaryService.sub, x0, 196, { type: 'caption', ink: 'secondary', maxW: cw - 28 });
            } else {
              const evSem = event.resolved ? 'vector' : (event.sem || 'memory');
              dp.text(event.resolved ? '✓ 表盘已处理完成' : event.text, x0, 76, { type: 'body', ink: 'primary', maxW: cw - 28 });
              dp.text(event.resolved ? (event.resolvedText || '已归档同步') : (event.detail || 'Space 一键确认'), x0, 118, { type: 'caption', ink: 'secondary', maxW: cw - 28 });
              dp.pill(x0, 156, 162, 42, { selected: !event.resolved, sem: evSem });
              dp.text(event.resolved ? '✓ 已完成' : (event.actionLabel || '采纳执行'), x0 + 81, 177, { type: 'caption', align: 'center', sem: evSem, ink: 'primary', maxW: 146 });
              dp.pill(x0 + 174, 156, 114, 42, { selected: false, sem: 'neutral' });
              dp.text('稍后', x0 + 231, 177, { type: 'caption', align: 'center', ink: 'secondary', maxW: 96 });
              dp.text('Space 确认 · 放腕归零', x0, ch - 18, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            }
          },
          drawFront3D(proj, dp, { u1, v1, front3dN }) {
            // Popped-out 3D volumetric beacon floating +1.4cm in front of the tilted wrist pane!
            const cu = u1 - 0.011, cv = v1 - 0.014, fn = front3dN - 0.002;
            const c = proj(cu, cv, fn);
            if (!c.visible) return;
            if (slot === 'service') {
              const a = proj(cu - 0.005, cv - 0.004, fn), b = proj(cu, cv + 0.006, fn), d = proj(cu + 0.005, cv - 0.004, fn);
              if (a.visible && b.visible && d.visible) dp.path([[a.x, a.y], [b.x, b.y], [d.x, d.y]], { sem: 'vector', ink: 'primary', stroke: 'vector' });
            } else if (slot === 'jobs') {
              const pts = [];
              for (let i = 0; i <= 16; i++) {
                const ang = (i / 16) * Math.PI * 2;
                const q = proj(cu + Math.cos(ang) * 0.0065, cv + Math.sin(ang) * 0.0065, fn);
                if (q.visible) pts.push([q.x, q.y]);
              }
              if (pts.length > 4) dp.path(pts, { closed: true, sem: 'intel', ink: 'secondary', stroke: 'hair' });
              const orb = proj(cu + Math.cos(tSec * 3.2) * 0.0065, cv + Math.sin(tSec * 3.2) * 0.0065, fn);
              if (orb.visible) dp.dot(orb.x, orb.y, { sem: 'intel', ink: 'primary', r: 2.8 });
            } else if (slot === 'notify' && !event.resolved) {
              const pts = [proj(cu, cv + 0.006, fn), proj(cu + 0.006, cv, fn), proj(cu, cv - 0.006, fn), proj(cu - 0.006, cv, fn)];
              if (pts.every((q) => q.visible)) dp.path(pts.map((q) => [q.x, q.y]), { closed: true, sem: 'memory', ink: 'primary', stroke: 'base' });
            }
          },
        });
      },
    },
    DeskMarkerWindow: {
      meta: {
        layer: 'agent', zone: null, dof: 6, markerExclusive: true, exemptCore: true,
        states: ['pet', 'widget', 'notify'], maxPush: 'line', aplCost: '2–12%', tiers: [0, 1, 2, 3],
        rule: '桌面训练标靶 6DoF SLAM 紧凑立体服务（偏心右侧桌面，入眼 ≤ 300×400 px）：支持真 3D 体积线框宠物（多视角绕看可见立体经纬/眼神视差）与共面透视可编辑单模块。',
      },
      draw(p, {
        slot = 'pet', timeStr = '14:26', petState = 'working', petProgress = 76,
        petLabel = '工作中 · 整理纪要', petSub = '已汇总 3 份文档 · 指标已对齐',
        enabledWidgets = ['clockWeather', 'schedule', 'todo'],
        todos = [{ text: '同步评审 PPT 第 4 页', done: false }],
        event = { kicker: 'AI 主动提示', title: '评审 PPT 第 4 页已更新', detail: '展开 30 秒关键变更摘要？', actions: ['采纳', '速回', '稍后'], focusAction: 0, sem: 'memory', resolved: false },
        pose = null, head = { yawDeg: 6, pitchDeg: -1.5, camM: [0, 0, 0] },
      }) {
        const tSec = frame.time > 10000 ? frame.time * 0.001 : frame.time;
        const effPose = pose || { posM: [0.145, -0.105, 0.74], yawDeg: 14, tiltDeg: 18, rollDeg: 0, widthM: 0.112, heightM: 0.084, elevM: 0.084, backOffsetM: 0.012, frontOffsetM: 0.034 };
        const effHead = head || { yawDeg: 6, pitchDeg: -1.5, camM: [0, 0, 0] };
        const mainSem = slot === 'notify' ? (event.resolved ? 'vector' : (event.sem || 'memory')) : slot === 'pet' ? (petState === 'confirm' ? 'vector' : petState === 'alerting' ? 'memory' : 'intel') : 'intel';

        if (slot === 'pet') {
          // ── TRUE 3D VOLUMETRIC GEODESIC PET floating above the physical AprilTag desk stand! ──
          // Looks unmistakably different from Left Orbit vs Front vs Right Orbit (6DoF parallax + 3D spherical meridians!)
          const basis = buildSlamBasis(effPose);
          const proj = makeSlamProjector(basis, effHead);
          const petSem = petState === 'confirm' ? 'vector' : petState === 'alerting' ? 'memory' : 'intel';
          const hopM = petState === 'alerting' ? Math.abs(Math.sin(tSec * 5.2)) * 0.009 : Math.sin(tSec * 2.2) * 0.003;
          const pcV = 0.092 + hopM, pcN = 0.026, R = 0.024, Rorb = 0.040;
          const drawLoop3D = (fn, segs, opts) => {
            const pts = [];
            for (let i = 0; i <= segs; i++) {
              const q = fn((i / segs) * Math.PI * 2);
              if (q.visible) pts.push([q.x, q.y]);
            }
            if (pts.length > 4) p.path(pts, { closed: true, ...opts });
          };

          // 1. 3D Holographic Projection Pedestal Ring floating horizontally above the physical stand
          drawLoop3D((a) => proj(Math.cos(a) * 0.040, 0.044, 0.022 + Math.sin(a) * 0.022), 28, { sem: petSem, ink: 'ghost', stroke: 'hair', dash: [4, 4] });
          [[-0.032, 0.032], [0.032, 0.032]].forEach(([mu, mv]) => {
            const a = proj(mu, mv, 0.001), b = proj(mu * 1.15, 0.044, 0.022);
            if (a.visible && b.visible) p.path([[a.x, a.y], [b.x, b.y]], { sem: petSem, ink: 'ghost', stroke: 'hair', dash: [3, 5] });
          });

          // 2. 3D Volumetric Geodesic Sphere (Equator + Prime Meridian + Frontal Ring — reveals true 3D volume as camera orbits!)
          drawLoop3D((a) => proj(Math.cos(a) * R, pcV, pcN + Math.sin(a) * R), 24, { sem: petSem, ink: 'secondary', stroke: 'hair' });
          drawLoop3D((a) => proj(0, pcV + Math.sin(a) * R, pcN + Math.cos(a) * R), 24, { sem: petSem, ink: 'secondary', stroke: 'hair' });
          drawLoop3D((a) => proj(Math.cos(a) * R, pcV + Math.sin(a) * R, pcN), 28, { sem: petSem, ink: 'primary', stroke: 'base' });

          // 3. Two 3D Tilted Orbital Rings + 3 Orbiting 3D Satellite Sparks
          const tiltA = 0.48, spinA = tSec * (petState === 'alerting' ? 2.6 : 1.4);
          drawLoop3D((a) => {
            const x = Math.cos(a) * Rorb, z = Math.sin(a) * Rorb;
            return proj(x, pcV + z * Math.sin(tiltA), pcN + z * Math.cos(tiltA));
          }, 32, { sem: petSem, ink: 'tertiary', stroke: 'hair', dash: petState === 'working' ? [5, 4] : null });
          drawLoop3D((a) => {
            const x = Math.cos(a) * (Rorb * 0.86), z = Math.sin(a) * (Rorb * 0.86);
            return proj(x * Math.cos(0.45), pcV + x * Math.sin(0.45) - z * 0.35, pcN + z * 0.92);
          }, 28, { sem: 'vector', ink: 'ghost', stroke: 'hair' });
          for (let i = 0; i < 3; i++) {
            const a = spinA + (i * Math.PI * 2) / 3;
            const x = Math.cos(a) * Rorb, z = Math.sin(a) * Rorb;
            const sp = proj(x, pcV + z * Math.sin(tiltA), pcN + z * Math.cos(tiltA));
            if (sp.visible) p.dot(sp.x, sp.y, { sem: petSem, ink: 'primary', r: i === 0 ? 3.5 : 2.2 });
          }

          // 4. 3D Front-Hemisphere Eyes & Smile (placed at pcN + R*0.92 so orbiting left/right shifts the pet's face in true 3D!)
          const gx = Math.sin(tSec * 1.4) * 0.0025;
          const eyeL = proj(-0.008 + gx, pcV + 0.003, pcN + R * 0.92);
          const eyeR = proj(0.008 + gx, pcV + 0.003, pcN + R * 0.92);
          if (eyeL.visible) p.dot(eyeL.x, eyeL.y, { sem: 'neutral', ink: 'primary', r: 3 });
          if (eyeR.visible) p.dot(eyeR.x, eyeR.y, { sem: 'neutral', ink: 'primary', r: 3 });
          if (petState === 'confirm') {
            const sm = [];
            for (let i = 0; i <= 8; i++) {
              const a = -0.7 + (i / 8) * 1.4;
              const q = proj(Math.sin(a) * 0.008, pcV - 0.004 - Math.cos(a) * 0.004, pcN + R * 0.95);
              if (q.visible) sm.push([q.x, q.y]);
            }
            if (sm.length > 2) p.path(sm, { sem: 'vector', ink: 'primary', stroke: 'base' });
          }

          // 5. Compact Coplanar 3D Status Plate docked cleanly below the 3D pet (width ~250px, height ~76px!)
          const platePose = { ...effPose, widthM: 0.106, heightM: 0.032, elevM: 0.034, backOffsetM: 0.010, frontOffsetM: 0.026 };
          renderSlamHologram(p, {
            pose: platePose, head: effHead, sem: petSem, cardW: 300, cardH: 92, markerHalfW: 0.034, markerHalfH: 0.034,
            drawCard(dp, cw) {
              const x0 = 14, rx = cw - 14;
              dp.dot(x0 + 5, 22, { sem: petSem, r: 3.5 });
              dp.text(petLabel, x0 + 16, 22, { type: 'caption', sem: petSem, ink: 'primary', maxW: 196 });
              dp.text(`${petProgress}%`, rx, 22, { type: 'caption', align: 'right', sem: petSem, ink: 'primary', maxW: 60 });
              dp.hair(x0, 44, rx, 44, { ink: 'ghost' });
              const pw = Math.max(12, ((rx - x0) * Math.min(100, petProgress)) / 100);
              dp.path([[x0, 44], [x0 + pw, 44]], { sem: petSem, stroke: 'vector', ink: 'primary' });
              dp.text(petSub, x0, 68, { type: 'caption', ink: 'secondary', maxW: cw - 28 });
            },
          });
          return;
        }

        // ── Compact Coplanar 3D Depth-Stacked Window for 'widget' or 'notify' (≤ 285×215 px, off-center right!) ──
        renderSlamHologram(p, {
          pose: effPose, head: effHead, sem: mainSem, cardW: 320, cardH: 236, markerHalfW: 0.038, markerHalfH: 0.038,
          drawCard(dp, cw, ch) {
            const x0 = 14, rx = cw - 14;
            dp.dot(x0 + 5, 22, { sem: mainSem, r: 3.5 });
            dp.text(slot === 'widget' ? 'DESK · 自定义微件' : (event.resolved ? 'DESK · 已处理' : `DESK · ${event.kicker}`), x0 + 16, 22, { type: 'caption', sem: mainSem, ink: 'primary', maxW: 204 });
            dp.text(`${timeStr}`, rx, 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 76 });
            dp.hair(x0, 42, rx, 42, { ink: 'ghost' });

            if (slot === 'widget') {
              const active = enabledWidgets.length ? enabledWidgets.slice(0, 3) : ['clockWeather', 'schedule'];
              const nextTodo = todos.find((t) => !t.done) || todos[0] || { text: '全部待办完成', done: true };
              const doneCnt = todos.filter((t) => t.done).length;
              const catalog = {
                clockWeather: { kicker: '时钟与天气', big: timeStr, sub: '阴 18° · 16:15 阵雨', sem: 'intel' },
                schedule:     { kicker: '下场日程', big: '15:00', sub: '光波导评审 · 34′', sem: 'vector' },
                todo:         { kicker: `待办 ${doneCnt}/${todos.length}`, big: nextTodo.done ? '✓ 完成' : '○ 待办', sub: nextTodo.text, sem: 'memory' },
                focusTimer:   { kicker: '番茄专注', big: '18:40', sub: '免打扰专注中', sem: 'vector' },
              };
              if (active.length === 1) {
                const it = catalog[active[0]] || catalog.clockWeather;
                dp.text(it.kicker, x0, 68, { type: 'caption', ink: 'tertiary' });
                dp.text(it.big, x0, 120, { type: 'hero', sem: it.sem, ink: 'primary', maxW: cw - 28 });
                dp.text(it.sub, x0, 174, { type: 'body', ink: 'secondary', maxW: cw - 28 });
              } else {
                const midX = cw * 0.5;
                dp.hair(midX, 54, midX, active.length === 3 ? 142 : ch - 36, { ink: 'ghost' });
                [0, 1].forEach((i) => {
                  const it = catalog[active[i]] || catalog.clockWeather;
                  const bx = i === 0 ? x0 : midX + 12;
                  dp.text(it.kicker, bx, 64, { type: 'caption', ink: 'tertiary', maxW: 134 });
                  dp.text(it.big, bx, 98, { type: 'title', sem: it.sem, ink: 'primary', maxW: 134 });
                  dp.text(it.sub, bx, 128, { type: 'caption', ink: 'secondary', maxW: 134 });
                });
                if (active.length >= 3) {
                  const it3 = catalog[active[2]] || catalog.todo;
                  dp.hair(x0, 150, rx, 150, { ink: 'ghost' });
                  dp.text(`${it3.kicker} · ${it3.big}`, x0, 172, { type: 'caption', sem: it3.sem, ink: 'primary', maxW: cw - 28 });
                  dp.text(it3.sub, x0, 200, { type: 'caption', ink: 'secondary', maxW: cw - 28 });
                }
              }
              dp.text('✎ 自定义看板 · 移目归零', x0, ch - 14, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            } else {
              const evSem = event.resolved ? 'vector' : (event.sem || 'memory');
              dp.text(event.resolved ? '✓ 展示台已处理' : event.title, x0, 74, { type: 'body', ink: 'primary', maxW: cw - 28 });
              dp.text(event.resolved ? (event.resolvedText || '摘要已归档') : event.detail, x0, 112, { type: 'caption', ink: 'secondary', maxW: cw - 28 });
              const acts = (event.actions || ['采纳', '速回', '稍后']).slice(0, 3);
              const ws = [94, 94, 84];
              let ax = x0;
              acts.forEach((lbl, i) => {
                const pw = ws[i] || 90;
                const sel = !event.resolved && i === (Math.abs(event.focusAction || 0) % acts.length);
                dp.pill(ax, 154, pw, 42, { selected: sel, sem: sel ? evSem : 'neutral' });
                dp.text(lbl, ax + pw / 2, 175, { type: 'caption', align: 'center', sem: sel ? evSem : 'neutral', ink: sel ? 'primary' : 'secondary', maxW: pw - 10 });
                ax += pw + 10;
              });
              dp.text('←/→ 选动作 · Space 执行', x0, ch - 16, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            }
          },
          drawFront3D(proj, dp, { u1, v1, front3dN }) {
            // 3rd floating 3D front layer (+1.6cm forward along +N) so 6DoF left/right head motion reveals clear depth parallax!
            const cu = u1 - 0.015, cv = v1 - 0.014;
            const ring = [];
            for (let i = 0; i <= 16; i++) {
              const a = (i / 16) * Math.PI * 2;
              const q = proj(cu + Math.cos(a) * 0.008, cv + Math.sin(a) * 0.008, front3dN);
              if (q.visible) ring.push([q.x, q.y]);
            }
            if (ring.length > 4) dp.path(ring, { closed: true, sem: mainSem, ink: 'primary', stroke: 'hair' });
            const c = proj(cu, cv, front3dN);
            if (c.visible) dp.dot(c.x, c.y, { sem: mainSem, ink: 'primary', r: 2.8 });
          },
        });
      },
    },

    // ───────── Live Multimodal Vision AI Components (ADR-004 · Cooking / Museum / Shopping / Manual / English / Copilot) ─────────
    LiveVisionTag: {
      meta: {
        layer: 'world', zone: null, dof: 6, exemptCore: true,
        states: ['ring-label', 'badge', 'arrow', 'box-guide'], maxPush: 'line', aplCost: '0.3–1.4%', tiers: [1, 2],
        rule: '实时多模态 Live AI 的 6DoF 视觉空间锚标（食材同心环、展品细节、导购配料签、组装对齐箭头、实景英文词标、棋盘最优招法矢量）；支持注视停留进度环 dwellPct，纯发光墨水零灰底。',
      },
      draw(p, {
        kind = 'ring-label', x = 310, y = 320, tx = 410, ty = 260,
        label = 'pineapple', sub = '', sem = 'intel', focused = true, boxW = 72, boxH = 56, dwellPct = 0,
      }) {
        const tSec = frame.time > 10000 ? frame.time * 0.001 : frame.time;
        const pulse = 0.72 + 0.28 * Math.sin(tSec * 4.2);

        const drawDwellArc = (cx, cy, r) => {
          if (dwellPct <= 0.02 || dwellPct >= 0.995) return;
          const steps = Math.max(4, Math.round(28 * dwellPct));
          const pts = [];
          for (let i = 0; i <= steps; i++) {
            const a = -Math.PI / 2 + (i / 28) * Math.PI * 2;
            pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
          }
          p.path(pts, { sem, ink: 'primary', stroke: 'vector' });
        };

        if (kind === 'arrow') {
          p.ring(x, y, 12, { sem, ink: 'secondary', stroke: 'hair' });
          p.dot(x, y, { sem, ink: 'primary', r: 4 });
          p.path([[x, y], [tx, ty]], { sem, ink: 'primary', stroke: 'vector' });
          const ang = Math.atan2(ty - y, tx - x);
          const ah = 13;
          p.path([
            [tx - Math.cos(ang - 0.5) * ah, ty - Math.sin(ang - 0.5) * ah],
            [tx, ty],
            [tx - Math.cos(ang + 0.5) * ah, ty - Math.sin(ang + 0.5) * ah],
          ], { sem, ink: 'primary', stroke: 'vector' });
          p.ring(tx, ty, 15, { sem, ink: 'primary', stroke: 'hair', dash: [4, 3], k: pulse });
          if (label) {
            const mx = (x + tx) * 0.5, my = Math.min(y, ty) - 22;
            p.text(label, mx, my, { type: 'caption', align: 'center', sem, ink: 'primary', maxW: 168 });
          }
          return;
        }

        if (kind === 'box-guide') {
          p.brackets(x - boxW / 2, y - boxH / 2, boxW, boxH, { sem, ink: 'primary', stroke: 'base', k: focused ? 1 : 0.65 });
          drawDwellArc(x, y, 18);
          if (label) p.text(label, x, y - boxH / 2 - 20, { type: 'caption', align: 'center', sem, ink: 'primary', maxW: 184 });
          if (sub) p.text(sub, x, y + boxH / 2 + 18, { type: 'caption', align: 'center', ink: 'secondary', maxW: 184 });
          return;
        }

        if (kind === 'badge') {
          const bw = Math.max(92, Math.min(168, label.length * 16 + 24));
          const by = y - 48;
          p.dot(x, y, { sem, ink: 'primary', r: 3.5 });
          drawDwellArc(x, y, 15);
          p.hair(x, y - 4, x, by + 28, { sem, ink: 'tertiary' });
          p.pill(x - bw / 2, by, bw, 28, { selected: focused, sem });
          p.text(label, x, by + 14, { type: 'caption', align: 'center', sem, ink: 'primary', maxW: bw - 12 });
          if (sub) p.text(sub, x, by - 16, { type: 'caption', align: 'center', ink: 'secondary', maxW: 168 });
          return;
        }

        p.ring(x, y, focused ? 11 : 8, { sem, ink: 'primary', stroke: 'base', k: focused ? pulse : 0.72 });
        drawDwellArc(x, y, 18);
        p.dot(x, y, { sem: 'neutral', ink: 'primary', r: 3.2 });
        if (label) {
          p.hair(x, y - 12, x, y - 22, { sem, ink: 'tertiary' });
          p.text(label, x, y - 34, { type: 'caption', align: 'center', sem: focused ? sem : 'neutral', ink: 'primary', maxW: 168 });
        }
        if (sub) {
          p.text(sub, x, y + 22, { type: 'caption', align: 'center', ink: 'secondary', maxW: 168 });
        }
      },
    },
    LiveAIPanel: {
      meta: {
        layer: 'agent', zone: 'Z-FOCUS-WIN|Z-A2UI', dof: 0, exemptCore: true,
        states: ['cooking', 'museum', 'shopping', 'manual', 'english', 'copilot'], maxPush: null, aplCost: '2–10%', tiers: [1, 2],
        rule: '多形态自适应 Live AI 生成式画布：拒绝固定高度右侧模板；根据场景语义动态决定居中/侧翼位置、形态（热感温条/工艺标牌/营养柱图/硬件步骤条/音标教练卡/引擎胜率条）与内容贴合高度，仅在用户主动扩展时展开右侧详细面板。',
      },
      draw(p, {
        mode = 'cooking', statusTag = 'LIVE VISION · 24fps',
        title = '菠萝香蕉奇亚籽布丁', sub = '10 分钟 · 已识别 5 项食材',
        feedback = '⚠ 锅温偏高，调小一档搅匀', feedbackSem = 'memory',
        items = ['✓ 菠萝 / 香蕉 / 奇亚籽', '✓ 抹茶粉 / 椰枣 / 蛋白粉', '○ 缺：杏仁奶 · 蜂蜜'],
        stepLabel = '步骤 2/3 · 实时监测中',
        actionLabel = 'Space · 下一步校验',
        visibleBeats = 3,
        voiceProgress = 1,
        stepIdx = 0,
        expandedSide = false,
      }) {
        const tSec = frame.time > 10000 ? frame.time * 0.001 : frame.time;
        const pulse = 0.55 + 0.45 * Math.sin(tSec * 4.5);
        const modeSem = mode === 'copilot' || mode === 'shopping' ? 'vector' : 'intel';
        const progClamped = Math.max(0.05, Math.min(1, voiceProgress));
        const shownCount = Math.max(1, Math.min(3, visibleBeats));

        // ── 1. CENTERED THERMAL GAUGE BAR (Cooking 195°C Skillet Alert · h = 122px) ──
        if (mode === 'cooking' && stepIdx === 2 && !expandedSide) {
          const w = 428, h = 122, x0 = 400 - w / 2, y0 = 110;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, sem: 'memory', ink: 'tertiary', stroke: 'hair' });
          p.brackets(x0, y0, w, h, { sem: 'memory', ink: 'primary', stroke: 'base' });
          p.dot(x0 + 18, y0 + 22, { sem: 'alert', ink: 'primary', r: 4, k: pulse });
          p.text('LIVE 火候预警 · 锅面实时 195°C', x0 + 30, y0 + 22, { type: 'caption', sem: 'memory', ink: 'primary', maxW: 256 });
          p.text('偏高 +25°', x0 + w - 16, y0 + 22, { type: 'caption', align: 'right', sem: 'alert', ink: 'primary', maxW: 110 });
          // Optical Thermal Meter Bar
          const bx = x0 + 18, by = y0 + 50, bw = w - 36;
          p.hair(bx, by, bx + bw, by, { ink: 'ghost' });
          p.path([[bx, by], [bx + bw * 0.86, by]], { sem: 'memory', ink: 'primary', stroke: 'vector' });
          p.dot(bx + bw * 0.86, by, { sem: 'alert', ink: 'primary', r: 4.5, k: pulse });
          p.text(shownCount >= 2 ? '⚠ 立即调小一档火力，快速翻拌 45 秒' : '监测到锅边气泡发褐 · 升温过快', x0 + 18, y0 + 80, { type: 'body', sem: 'memory', ink: 'primary', maxW: w - 36 });
          p.text('居中轻预警 · 0 侧栏遮挡', x0 + 18, y0 + h - 14, { type: 'caption', ink: 'tertiary', maxW: 210 });
          p.text('◫ 展开右侧步骤', x0 + w - 16, y0 + h - 14, { type: 'caption', align: 'right', sem: 'intel', maxW: 150 });
          return;
        }

        // ── 2. CENTERED HARDWARE STEPPER STRIP (Manual · h = 114px, 85% Workbench Clear!) ──
        if (mode === 'manual' && !expandedSide) {
          const w = 446, h = 114, x0 = 400 - w / 2, y0 = 108;
          const sem = stepIdx === 1 ? 'memory' : stepIdx === 2 ? 'vector' : 'intel';
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, sem, ink: 'ghost', stroke: 'hair' });
          p.brackets(x0, y0, w, h, { sem, ink: 'primary', stroke: 'hair' });
          // Horizontal 3-node stepper track
          const sx0 = x0 + 26, sx1 = x0 + 172, sy = y0 + 24;
          p.hair(sx0, sy, sx1, sy, { ink: 'ghost' });
          [0, 1, 2].forEach((n) => {
            const nx = sx0 + (n / 2) * (sx1 - sx0);
            const cur = n === (stepIdx % 3);
            if (cur) p.ring(nx, sy, 8, { sem, ink: 'primary', stroke: 'base' });
            p.dot(nx, sy, { sem: n <= stepIdx ? sem : 'neutral', ink: n <= stepIdx ? 'primary' : 'tertiary', r: cur ? 3.5 : 2.5 });
          });
          p.text(`步骤 ${(stepIdx % 3) + 1}/3 · ${stepIdx === 1 ? '漏装纠错' : stepIdx === 2 ? '水平验收' : '对齐插入'}`, x0 + 190, sy, { type: 'caption', sem, ink: 'primary', maxW: w - 208 });
          // Single sharp visual schematic + bold directive
          if (stepIdx === 1) {
            p.ring(x0 + 30, y0 + 66, 11, { sem: 'memory', ink: 'primary', stroke: 'base', dash: [3, 2] });
            p.ring(x0 + 30, y0 + 66, 5, { sem: 'memory', ink: 'secondary', stroke: 'hair' });
          } else {
            p.dot(x0 + 30, y0 + 66, { sem, ink: 'primary', r: 4.5 });
          }
          p.text(shownCount >= 2 ? feedback : title, x0 + 50, y0 + 66, { type: 'body', sem, ink: 'primary', maxW: w - 66 });
          p.path([[x0 + 18, y0 + h - 22], [x0 + 18 + (w - 36) * progClamped, y0 + h - 22]], { sem, ink: 'primary', stroke: 'hair' });
          p.text('声画同步中 · ◫ 可展开右侧清单', x0 + w - 16, y0 + h - 10, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 260 });
          return;
        }

        // ── 3. CENTERED PHONETIC & PRONUNCIATION COACH (English · h = 134px, clears countertop 6DoF tags!) ──
        if (mode === 'english' && !expandedSide) {
          const w = 462, h = 134, x0 = 400 - w / 2, y0 = 102;
          const sem = stepIdx === 1 ? 'vector' : 'intel';
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem, ink: 'secondary', stroke: 'hair' });
          const word = stepIdx === 0 ? 'whey · matcha' : stepIdx === 1 ? 'chia seed' : 'PINE · ap · ple';
          const ipa = stepIdx === 0 ? '/weɪ/ · /ˈmætʃ.ə/' : stepIdx === 1 ? '/ˈtʃiː.ə siːd/  奇亚籽' : '/ˈpaɪnˌæp.əl/  重音首音节';
          p.dot(x0 + 18, y0 + 18, { sem: 'alert', r: 3.5, k: pulse });
          p.text('LIVE 口语教练 · 居中跟读', x0 + 30, y0 + 18, { type: 'caption', sem, maxW: 240 });
          p.text(word, x0 + 18, y0 + 50, { type: 'title', ink: 'primary', maxW: 310 });
          p.text(ipa, x0 + 18, y0 + 78, { type: 'caption', sem: 'intel', maxW: 310 });
          // Live Pronunciation Score Ring on right half of centered card
          if (stepIdx === 2 && shownCount >= 2) {
            const scx = x0 + w - 58, scy = y0 + 52;
            p.ring(scx, scy, 26, { sem: 'vector', ink: 'primary', stroke: 'base' });
            p.text('92', scx, scy - 2, { type: 'title', align: 'center', sem: 'vector', maxW: 48 });
            p.text('分', scx, scy + 16, { type: 'caption', align: 'center', ink: 'tertiary', maxW: 36 });
          } else {
            // Live phonetic waveform bars
            for (let i = 0; i < 7; i++) {
              const bh = 8 + Math.abs(Math.sin(tSec * 5 + i * 0.9)) * 20;
              const bx = x0 + w - 98 + i * 11;
              p.hair(bx, y0 + 52 - bh / 2, bx, y0 + 52 + bh / 2, { sem, ink: 'primary' });
            }
          }
          p.hair(x0 + 16, y0 + 98, x0 + w - 16, y0 + 98, { ink: 'ghost' });
          p.text(shownCount >= 2 ? feedback : '🎙 看向实景物体自然跟读', x0 + 18, y0 + 116, { type: 'caption', sem: shownCount >= 2 ? feedbackSem : 'neutral', ink: 'primary', maxW: w - 36 });
          return;
        }

        // ── 4. EDITORIAL VARIABLE-HEIGHT CURATORIAL PLACARD (Museum · NO boxy border · h = 136 -> 196 -> 252px!) ──
        if (mode === 'museum' && !expandedSide) {
          const z = zone('Z-A2UI');
          const h = shownCount === 1 ? 136 : shownCount === 2 ? 196 : 254;
          const x0 = z.x + 8, y0 = z.y + 18, w = z.w - 12;
          // Pure minimalist museum left accent rule (no closed 4-sided rectangle!)
          p.path([[x0, y0], [x0, y0 + h]], { sem: feedbackSem, ink: 'primary', stroke: 'vector' });
          p.path([[x0, y0], [x0, y0 + h * progClamped]], { sem: 'intel', ink: 'primary', stroke: 'vector' });
          p.text(`展签 · ${statusTag.replace(/.*· /, '')}`, x0 + 14, y0 + 14, { type: 'caption', sem: feedbackSem, maxW: w - 18 });
          p.text(title, x0 + 14, y0 + 46, { type: 'body', ink: 'primary', maxW: w - 18 });
          p.text(sub, x0 + 14, y0 + 74, { type: 'caption', ink: 'tertiary', maxW: w - 18 });
          p.hair(x0 + 14, y0 + 92, x0 + w - 6, y0 + 92, { ink: 'ghost' });
          items.slice(0, shownCount).forEach((ln, i) => {
            const cur = i === shownCount - 1;
            p.text(ln, x0 + 14, y0 + 112 + i * 48, { type: 'caption', sem: cur ? feedbackSem : 'neutral', ink: cur ? 'primary' : 'secondary', maxW: w - 18 });
          });
          return;
        }

        // ── 5. OPTICAL NUTRITION & PRICE BAR CHART (Shopping · h = 166 -> 228px!) ──
        if (mode === 'shopping' && !expandedSide) {
          const z = zone('Z-A2UI');
          const h = shownCount >= 2 ? 232 : 168;
          const x0 = z.x + 4, y0 = z.y + 16, w = z.w - 8;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'vector', ink: 'secondary', stroke: 'hair' });
          p.text('LIVE 货架配料 · 含糖对比', x0 + 14, y0 + 20, { type: 'caption', sem: 'vector', maxW: w - 28 });
          p.hair(x0 + 12, y0 + 38, x0 + w - 12, y0 + 38, { ink: 'ghost' });
          const bars = [
            { name: '★ 零糖燕麦 ¥14.5', val: '0g 糖', pct: 0.10, sem: 'vector', hi: stepIdx === 0 },
            { name: '⚠ 焦糖拿铁 ¥16.0', val: '18g 糖', pct: 0.88, sem: 'memory', hi: stepIdx === 1 },
            { name: '○ 耶加挂耳 ¥6/杯', val: '0g 糖', pct: 0.08, sem: 'intel', hi: stepIdx === 2 },
          ];
          bars.forEach((b, i) => {
            const by = y0 + 62 + i * 36;
            p.text(b.name, x0 + 14, by, { type: 'caption', sem: b.hi ? b.sem : 'neutral', ink: b.hi ? 'primary' : 'secondary', maxW: 168 });
            p.text(b.val, x0 + w - 14, by, { type: 'caption', align: 'right', sem: b.sem, ink: b.hi ? 'primary' : 'tertiary', maxW: 72 });
            p.hair(x0 + 14, by + 16, x0 + w - 14, by + 16, { ink: 'ghost' });
            p.path([[x0 + 14, by + 16], [x0 + 14 + (w - 28) * b.pct, by + 16]], { sem: b.sem, ink: 'primary', stroke: b.hi ? 'vector' : 'base' });
          });
          if (shownCount >= 2) {
            p.hair(x0 + 12, y0 + 174, x0 + w - 12, y0 + 174, { ink: 'ghost' });
            p.text(feedback, x0 + 14, y0 + 198, { type: 'caption', sem: feedbackSem, ink: 'primary', maxW: w - 28 });
          }
          return;
        }

        // ── 6. ULTRA-SLIM CHESS ENGINE EVAL STRIP (Copilot · Narrow 218×172..216px!) ──
        if (mode === 'copilot' && !expandedSide) {
          const z = zone('Z-A2UI');
          const w = 220, h = shownCount >= 2 ? 216 : 162, x0 = z.x1 - w - 4, y0 = z.y + 20;
          const evs = [{ score: '+2.1', pct: 0.74, mv: 'Nf3 → e5', thr: '⚠ 防黑象 Bb4' }, { score: '+3.4', pct: 0.86, mv: 'Qd1 → h5', thr: '✦ 瞄准 f7 弱点' }, { score: 'M1', pct: 1.0, mv: 'Qh5 × f7#', thr: '✓ 一步将杀' }];
          const ev = evs[stepIdx % 3] || evs[0];
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'vector', ink: 'primary', stroke: 'hair' });
          p.text(`胜率 ${Math.round(ev.pct * 100)}%`, x0 + 14, y0 + 20, { type: 'caption', sem: 'vector', maxW: 120 });
          p.text(ev.score, x0 + w - 14, y0 + 20, { type: 'body', align: 'right', sem: 'vector', maxW: 64 });
          // Win-rate evaluation gauge bar
          p.hair(x0 + 14, y0 + 44, x0 + w - 14, y0 + 44, { ink: 'ghost' });
          p.path([[x0 + 14, y0 + 44], [x0 + 14 + (w - 28) * ev.pct, y0 + 44]], { sem: 'vector', ink: 'primary', stroke: 'vector' });
          p.pill(x0 + 12, y0 + 62, w - 24, 46, { selected: true, sem: 'vector' });
          p.text(ev.mv, x0 + w / 2, y0 + 85, { type: 'title', align: 'center', sem: 'vector', ink: 'primary', maxW: w - 34 });
          p.text(ev.thr, x0 + 14, y0 + 132, { type: 'caption', sem: stepIdx === 0 ? 'memory' : 'vector', ink: 'primary', maxW: w - 28 });
          if (shownCount >= 2) {
            p.hair(x0 + 12, y0 + 154, x0 + w - 12, y0 + 154, { ink: 'ghost' });
            p.text(items[Math.min(shownCount - 1, items.length - 1)] || sub, x0 + 14, y0 + 180, { type: 'caption', ink: 'secondary', maxW: w - 28 });
          }
          return;
        }

        // ── 7. COMPACT CONTENT-HUGGING FLOATING CARD (Cooking Prep & Expanded Side Wing · Variable height 156..388px!) ──
        const z = zone('Z-A2UI');
        const compactH = expandedSide ? z.h : (shownCount === 1 ? 156 : shownCount === 2 ? 216 : 264);
        const x0 = z.x, y0 = z.y + (expandedSide ? 0 : 12), w = z.w, h = compactH;

        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
        p.brackets(x0, y0, w, h, { sem: modeSem, ink: 'secondary', stroke: 'hair' });

        p.dot(x0 + 18, y0 + 22, { sem: 'alert', ink: 'primary', r: 4, k: pulse });
        p.text(expandedSide ? `◫ 扩展详情 · ${statusTag.replace(/.*· /, '')}` : statusTag, x0 + 30, y0 + 22, { type: 'caption', sem: modeSem, ink: 'primary', maxW: w - 42 });
        p.hair(x0 + 12, y0 + 42, x0 + w - 12, y0 + 42, { ink: 'ghost' });
        p.path([[x0 + 12, y0 + 42], [x0 + 12 + (w - 24) * progClamped, y0 + 42]], { sem: modeSem, ink: 'primary', stroke: 'vector' });

        p.text(title, x0 + 14, y0 + 68, { type: 'body', ink: 'primary', maxW: w - 28 });
        p.text(sub, x0 + 14, y0 + 96, { type: 'caption', ink: 'secondary', maxW: w - 28 });

        if (!expandedSide) {
          p.hair(x0 + 12, y0 + 114, x0 + w - 12, y0 + 114, { ink: 'ghost' });
          items.slice(0, shownCount).forEach((ln, i) => {
            const isCur = i === shownCount - 1;
            p.text(ln, x0 + 14, y0 + 134 + i * 44, { type: 'caption', sem: isCur ? modeSem : 'neutral', ink: isCur ? 'primary' : 'secondary', maxW: w - 28 });
          });
          return;
        }

        const ibSem = feedbackSem;
        p.path([[x0 + 12, y0 + 116], [x0 + w - 12, y0 + 116], [x0 + w - 12, y0 + 198], [x0 + 12, y0 + 198]], { closed: true, sem: ibSem, ink: 'tertiary', stroke: 'hair' });
        p.brackets(x0 + 12, y0 + 116, w - 24, 82, { sem: ibSem, ink: 'primary', stroke: 'hair' });
        p.text('AI 声画同步要点', x0 + 20, y0 + 132, { type: 'caption', sem: ibSem, ink: 'secondary', maxW: w - 40 });
        p.text(feedback.slice(0, 11), x0 + 20, y0 + 158, { type: 'caption', sem: ibSem, ink: 'primary', maxW: w - 40 });
        if (feedback.length > 11) p.text(feedback.slice(11), x0 + 20, y0 + 182, { type: 'caption', sem: ibSem, ink: 'primary', maxW: w - 40 });

        const listY = y0 + 216;
        p.hair(x0 + 12, listY - 8, x0 + w - 12, listY - 8, { ink: 'ghost' });
        items.slice(0, shownCount).forEach((ln, i) => {
          const isCurrentBeat = i === shownCount - 1;
          p.text(ln, x0 + 14, listY + 12 + i * 32, { type: 'caption', sem: isCurrentBeat ? modeSem : 'neutral', ink: isCurrentBeat ? 'primary' : 'secondary', maxW: w - 28 });
        });

        p.hair(x0 + 12, y0 + h - 78, x0 + w - 12, y0 + h - 78, { ink: 'ghost' });
        p.text(stepLabel, x0 + 14, y0 + h - 58, { type: 'caption', ink: 'tertiary', maxW: w - 28 });
        p.pill(x0 + 12, y0 + h - 40, w - 24, 30, { selected: true, sem: modeSem });
        p.text(actionLabel, x0 + w / 2, y0 + h - 25, { type: 'caption', align: 'center', sem: modeSem, ink: 'primary', maxW: w - 36 });
      },
    },
    AppLauncherPanel: {
      meta: {
        layer: 'system', zone: 'Z-FOCUS-WIN|Z-CAPSULE', exemptCore: true, supportsMarkerSlam: true,
        states: ['quick-0dof', 'grid-0dof', 'pocket-3dof', 'slam-6dof'], maxPush: null, aplCost: '2–12%', tiers: [0, 1, 2, 3],
        rule: 'V3 应用启动器（ADR-006）：支持「快捷启动（单行高频光环条）」与「常规启动（居中 6 应用光雕网格）」，可在 0DoF / 3DoF 云台与侧袋 / 6DoF 标靶共面平面下无缝启动独立应用。',
      },
      draw(p, {
        mode = 'grid', dofLabel = '0DoF 随眼', selectedIdx = 0,
        apps = [
          { id: 't1-nav', name: '步行导航', shortName: '步行导航', sub: 'Tier 1 矢量', sem: 'vector' },
          { id: 'live-cooking', name: 'Live AI 视觉', shortName: 'Live AI', sub: '6 场景实景', sem: 'intel' },
          { id: 't3-wa', name: 'WhatsApp', shortName: 'WhatsApp', sub: '消息线程', sem: 'vector' },
          { id: 't3-news', name: '科技早报', shortName: '科技早报', sub: '分块阅读', sem: 'intel' },
          { id: 'vui-video', name: '视频教程', shortName: '视频教程', sub: '支持 PiR', sem: 'memory' },
          { id: 'live-copilot', name: '博弈提示器', shortName: '博弈提示', sub: '6DoF 棋盘', sem: 'vector' },
        ],
        slamPose = null, slamHead = null,
      }) {
        const sel = Math.abs(selectedIdx) % apps.length;
        const shortLabel = (a) => a.shortName || (a.name.length > 6 ? a.name.replace(/\s*视觉$/, '') : a.name);
        if (slamPose && slamHead) {
          const isDesk = (slamPose.widthM || 0.08) > 0.08;
          renderSlamHologram(p, {
            pose: slamPose, head: slamHead, sem: 'intel', cardW: 340, cardH: 244,
            markerHalfW: isDesk ? 0.036 : 0.022, markerHalfH: isDesk ? 0.036 : 0.022,
            drawCard(dp, cw, ch) {
              const x0 = 14, rx = cw - 14;
              dp.dot(x0 + 5, 22, { sem: 'intel', r: 3.5 });
              dp.text(mode === 'quick' ? '快捷启动 · 6DoF' : '应用列表 · 6DoF', x0 + 16, 22, { type: 'caption', sem: 'intel', ink: 'primary', maxW: 210 });
              dp.text(`${sel + 1}/${apps.length}`, rx, 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 64 });
              dp.hair(x0, 42, rx, 42, { ink: 'ghost' });
              const show = mode === 'quick' ? apps.slice(0, 4) : apps.slice(0, 6);
              const bw = (cw - 28 - 10) / 2;
              const bh = show.length <= 4 ? 56 : 44;
              const gapY = show.length <= 4 ? 14 : 9;
              show.forEach((a, i) => {
                const col = i % 2, row = Math.floor(i / 2);
                const on = i === (sel % show.length);
                const bx = x0 + col * (bw + 10), by = 54 + row * (bh + gapY);
                dp.pill(bx, by, bw, bh, { selected: on, sem: on ? a.sem : 'neutral' });
                dp.dot(bx + 14, by + bh / 2, { sem: a.sem, r: on ? 3.5 : 2.5, ink: on ? 'primary' : 'secondary' });
                dp.text(shortLabel(a), bx + 26, by + bh / 2, { type: 'caption', sem: on ? a.sem : 'neutral', ink: on ? 'primary' : 'secondary', maxW: bw - 34 });
              });
              dp.text('Space×1 打开 · ×2 返回 · ×3 切视图', x0, ch - 16, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            },
          });
          return;
        }
        if (mode === 'quick') {
          const w = 532, h = 92, x0 = 400 - w / 2, y0 = 398;
          p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
          p.brackets(x0, y0, w, h, { sem: 'intel', ink: 'secondary', stroke: 'hair' });
          p.text(`⚡ 快捷启动 · ${dofLabel}`, x0 + 16, y0 + 18, { type: 'caption', sem: 'intel', maxW: 250 });
          p.text('Space×1 秒开 · ×3 完整列表', x0 + w - 16, y0 + 18, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 220 });
          const qApps = apps.slice(0, 4);
          const cw = (w - 36 - 24) / 4;
          qApps.forEach((a, i) => {
            const on = i === (sel % qApps.length);
            const cx = x0 + 18 + i * (cw + 8);
            p.pill(cx, y0 + 40, cw, 38, { selected: on, sem: a.sem });
            p.text(shortLabel(a), cx + cw / 2, y0 + 59, { type: 'caption', align: 'center', sem: on ? a.sem : 'neutral', ink: on ? 'primary' : 'secondary', maxW: cw - 8 });
          });
          return;
        }
        const w = 496, h = 294, x0 = 400 - w / 2, y0 = 292 - h / 2;
        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
        p.brackets(x0, y0, w, h, { sem: 'intel', ink: 'primary', stroke: 'hair' });
        p.text('⊞ 应用列表 · 常规启动', x0 + 18, y0 + 22, { type: 'caption', sem: 'intel', maxW: 230 });
        p.text(dofLabel, x0 + w - 18, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 190 });
        p.hair(x0 + 16, y0 + 42, x0 + w - 16, y0 + 42, { ink: 'ghost' });
        const cw = (w - 36 - 20) / 3, ch = 84;
        apps.slice(0, 6).forEach((a, i) => {
          const col = i % 3, row = Math.floor(i / 3);
          const on = i === sel;
          const bx = x0 + 18 + col * (cw + 10), by = y0 + 58 + row * (ch + 12);
          p.path([[bx, by], [bx + cw, by], [bx + cw, by + ch], [bx, by + ch]], { closed: true, sem: on ? a.sem : 'neutral', ink: on ? 'primary' : 'ghost', stroke: on ? 'base' : 'hair' });
          if (on) p.brackets(bx, by, cw, ch, { sem: a.sem, ink: 'primary', stroke: 'hair' });
          p.dot(bx + 16, by + 22, { sem: a.sem, ink: on ? 'primary' : 'secondary', r: on ? 4.5 : 3 });
          p.text(a.name, bx + 14, by + 48, { type: 'caption', sem: on ? a.sem : 'neutral', ink: on ? 'primary' : 'secondary', maxW: cw - 24 });
          p.text(a.sub, bx + 14, by + 70, { type: 'caption', ink: 'tertiary', maxW: cw - 24 });
        });
        p.hair(x0 + 16, y0 + h - 38, x0 + w - 16, y0 + h - 38, { ink: 'ghost' });
        p.text(`↑↓←→ 选应用 · Space×1 打开「${apps[sel].name}」· ×2 返回`, x0 + 18, y0 + h - 18, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
      },
    },
    DashboardOverlay: {
      meta: {
        layer: 'system', zone: 'Z-FOCUS-WIN|Z-A2UI', exemptCore: true, supportsMarkerSlam: true,
        states: ['center-0dof', 'gimbal-3dof', 'pocket-3dof', 'slam-6dof'], maxPush: null, aplCost: '4–12%', tiers: [0, 1, 2, 3],
        rule: 'V3 个人轻量看板（ADR-006）：统一呈现时间/天气/下场日程/后台 Agent 进度与设备状态；在 0DoF 居中呼出，在 3DoF 随云台或停靠侧边口袋，在 6DoF 共面吸附于手表/桌面展台。',
      },
      draw(p, {
        dofLabel = '0DoF 居中看板', timeStr = '14:26', weather = '18° 阴转阵雨 74%',
        nextEvent = '15:00 设计评审 · 34′', bgTask = '纪要整理 · 78%',
        batteryPct = 84, focusIdx = 0, slamPose = null, slamHead = null,
      }) {
        if (slamPose && slamHead) {
          const isDesk = (slamPose.widthM || 0.08) > 0.08;
          renderSlamHologram(p, {
            pose: slamPose, head: slamHead, sem: 'intel', cardW: 340, cardH: 244,
            markerHalfW: isDesk ? 0.036 : 0.022, markerHalfH: isDesk ? 0.036 : 0.022,
            drawCard(dp, cw, ch) {
              const x0 = 14, rx = cw - 14;
              dp.dot(x0 + 5, 22, { sem: 'intel', r: 3.5 });
              dp.text('个人看板 · 6DoF', x0 + 16, 22, { type: 'caption', sem: 'intel', ink: 'primary', maxW: 184 });
              dp.text(`${timeStr} ${batteryPct}%`, rx, 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 118 });
              dp.hair(x0, 42, rx, 42, { ink: 'ghost' });
              dp.text('气象摘要', x0, 62, { type: 'caption', ink: 'tertiary', maxW: 120 });
              dp.text(weather, x0, 84, { type: 'caption', sem: 'intel', ink: 'primary', maxW: cw - 28 });
              dp.hair(x0, 104, rx, 104, { ink: 'ghost' });
              dp.text('下场日程', x0, 124, { type: 'caption', ink: 'tertiary', maxW: 120 });
              dp.text(nextEvent, x0, 146, { type: 'caption', sem: 'memory', ink: 'primary', maxW: cw - 28 });
              dp.hair(x0, 166, rx, 166, { ink: 'ghost' });
              dp.text(`⚙ ${bgTask}`, x0, 190, { type: 'caption', sem: 'vector', ink: 'secondary', maxW: cw - 28 });
              dp.text('Space×1 详情 · ×2 返回', x0, ch - 16, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            },
          });
          return;
        }
        const w = 500, h = 266, x0 = 400 - w / 2, y0 = 290 - h / 2;
        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
        p.brackets(x0, y0, w, h, { sem: 'intel', ink: 'primary', stroke: 'hair' });
        p.text(`◫ 个人看板 · ${dofLabel}`, x0 + 18, y0 + 22, { type: 'caption', sem: 'intel', maxW: 280 });
        p.text(`${timeStr} · 🔋 ${batteryPct}%`, x0 + w - 18, y0 + 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 160 });
        p.hair(x0 + 16, y0 + 42, x0 + w - 16, y0 + 42, { ink: 'ghost' });
        const midX = x0 + w / 2;
        p.hair(midX, y0 + 52, midX, y0 + h - 46, { ink: 'ghost' });
        const cards = [
          { x: x0 + 16, y: y0 + 54, w: w / 2 - 26, h: 74, tag: '气象摘要', val: weather, sem: 'intel' },
          { x: x0 + 16, y: y0 + 138, w: w / 2 - 26, h: 74, tag: '即将开始', val: nextEvent, sem: 'memory' },
          { x: midX + 10, y: y0 + 54, w: w / 2 - 26, h: 74, tag: '后台 Agent', val: bgTask, sem: 'vector' },
          { x: midX + 10, y: y0 + 138, w: w / 2 - 26, h: 74, tag: '空间停靠', val: dofLabel, sem: 'intel' },
        ];
        const fi = Math.abs(focusIdx) % cards.length;
        cards.forEach((c, i) => {
          const on = i === fi;
          if (on) p.brackets(c.x, c.y, c.w, c.h, { sem: c.sem, ink: 'primary', stroke: 'hair' });
          p.text(c.tag, c.x + 12, c.y + 20, { type: 'caption', sem: on ? c.sem : 'neutral', ink: on ? 'primary' : 'tertiary', maxW: c.w - 20 });
          p.text(c.val, c.x + 12, c.y + 50, { type: 'caption', sem: on ? c.sem : 'neutral', ink: 'primary', maxW: c.w - 20 });
        });
        p.hair(x0 + 16, y0 + h - 38, x0 + w - 16, y0 + h - 38, { ink: 'ghost' });
        p.text('↑↓←→ 切卡片 · Space×1 详情 · ×2 返回', x0 + 18, y0 + h - 18, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
      },
    },
    ControlCenterPanel: {
      meta: {
        layer: 'system', zone: 'Z-FOCUS-WIN', exemptCore: true, supportsMarkerSlam: true,
        states: ['standard', 'dnd-active', 'privacy-mode', 'slam-6dof'], maxPush: null, aplCost: '4–11%', tiers: [0, 1, 2, 3],
        rule: 'V3 全局控制菜单与设备调控（ADR-006）：提供入眼亮度、语音播报、勿扰专注、防漏光隐私与电量续航实时调控，纯黑无底板光雕交互。',
      },
      draw(p, {
        dofLabel = '0DoF 系统控制', brightnessPct = 78, audioLabel = '神经网络人声',
        dnd = false, privacyGlow = false, batteryPct = 84, focusIdx = 0,
        slamPose = null, slamHead = null,
      }) {
        const toggles = [
          { label: `🔊 ${audioLabel}`, on: audioLabel !== '静音', sem: 'intel' },
          { label: dnd ? '🌙 勿扰：已开' : '🌙 勿扰：关闭', on: dnd, sem: 'memory' },
          { label: privacyGlow ? '🛡 隐私：防漏光' : '🛡 隐私：标准', on: privacyGlow, sem: 'vector' },
          { label: `☀ 亮度 ${brightnessPct}%`, on: brightnessPct >= 50, sem: 'intel' },
        ];
        const fi = Math.abs(focusIdx) % toggles.length;
        if (slamPose && slamHead) {
          const isDesk = (slamPose.widthM || 0.08) > 0.08;
          renderSlamHologram(p, {
            pose: slamPose, head: slamHead, sem: dnd ? 'memory' : 'intel', cardW: 340, cardH: 244,
            markerHalfW: isDesk ? 0.036 : 0.022, markerHalfH: isDesk ? 0.036 : 0.022,
            drawCard(dp, cw, ch) {
              const x0 = 14, rx = cw - 14;
              dp.dot(x0 + 5, 22, { sem: dnd ? 'memory' : 'intel', r: 3.5 });
              dp.text('控制中心 · 6DoF', x0 + 16, 22, { type: 'caption', sem: dnd ? 'memory' : 'intel', ink: 'primary', maxW: 196 });
              dp.text(`🔋 ${batteryPct}%`, rx, 22, { type: 'caption', align: 'right', sem: 'vector', ink: 'secondary', maxW: 88 });
              dp.hair(x0, 42, rx, 42, { ink: 'ghost' });
              const bw = (cw - 28 - 10) / 2, bh = 58;
              toggles.forEach((t, i) => {
                const col = i % 2, row = Math.floor(i / 2);
                const bx = x0 + col * (bw + 10), by = 58 + row * (bh + 14);
                dp.pill(bx, by, bw, bh, { selected: i === fi || t.on, sem: t.sem });
                dp.text(t.label, bx + bw / 2, by + bh / 2, { type: 'caption', align: 'center', sem: t.on ? t.sem : 'neutral', ink: i === fi ? 'primary' : 'secondary', maxW: bw - 12 });
              });
              dp.text('Space×1 切换 · ×2 返回', x0, ch - 16, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            },
          });
          return;
        }
        const w = 492, h = 286, x0 = 400 - w / 2, y0 = 290 - h / 2;
        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
        p.brackets(x0, y0, w, h, { sem: dnd ? 'memory' : 'intel', ink: 'primary', stroke: 'hair' });
        p.text(`⚙ 全局控制 · ${dofLabel}`, x0 + 18, y0 + 22, { type: 'caption', sem: 'intel', maxW: 320 });
        p.text(`🔋 ${batteryPct}% · 5.4h`, x0 + w - 18, y0 + 22, { type: 'caption', align: 'right', sem: 'vector', maxW: 140 });
        p.hair(x0 + 16, y0 + 42, x0 + w - 16, y0 + 42, { ink: 'ghost' });
        const nits = Math.round(50 + (brightnessPct / 100) * 2950);
        p.text(`入眼峰值亮度 · ${brightnessPct}% (${nits} nits)`, x0 + 18, y0 + 64, { type: 'caption', ink: 'secondary', maxW: w - 36 });
        const bx = x0 + 18, by = y0 + 88, bw = w - 36;
        p.hair(bx, by, bx + bw, by, { ink: 'ghost' });
        p.path([[bx, by], [bx + bw * (brightnessPct / 100), by]], { sem: 'intel', ink: 'primary', stroke: 'vector' });
        p.dot(bx + bw * (brightnessPct / 100), by, { sem: 'intel', ink: 'primary', r: 4.5 });
        const pw = (w - 36 - 12) / 2, ph = 52;
        toggles.forEach((t, i) => {
          const col = i % 2, row = Math.floor(i / 2);
          const tx = x0 + 18 + col * (pw + 12), ty = y0 + 112 + row * (ph + 12);
          p.pill(tx, ty, pw, ph, { selected: i === fi || t.on, sem: t.sem });
          p.text(t.label, tx + pw / 2, ty + ph / 2, { type: 'caption', align: 'center', sem: t.on ? t.sem : 'neutral', ink: i === fi ? 'primary' : 'secondary', maxW: pw - 16 });
        });
        p.hair(x0 + 16, y0 + h - 38, x0 + w - 16, y0 + h - 38, { ink: 'ghost' });
        p.text('↑↓←→ 选设备项 · Space×1 切换 · ×2 返回', x0 + 18, y0 + h - 18, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
      },
    },
    NotificationCenterPanel: {
      meta: {
        layer: 'system', zone: 'Z-FOCUS-WIN', exemptCore: true, supportsMarkerSlam: true,
        states: ['unread', 'action-focus', 'cleared-zero', 'slam-6dof'], maxPush: null, aplCost: '0–11%', tiers: [0, 1, 2, 3],
        rule: 'V3 通知中心（ADR-006）：聚合未读消息/日程/AI 主动提示；读完或清空后严格遵守零残留法则（0.00% APL 彻底消失）。',
      },
      draw(p, {
        dofLabel = '0DoF 通知中心', focusIdx = 0, cleared = false,
        items = [
          { app: 'WhatsApp · Lin', text: '我到广场喷泉边了，带热拿铁吗？', action: '速回', sem: 'vector' },
          { app: 'AI 主动 · 气象', text: '16:15 阵雨 74%，建议 15:40 前出发', action: '设提醒', sem: 'memory' },
          { app: '日程 · 34 分钟后', text: '15:00 光波导设计评审 (A栋 4F)', action: '导航', sem: 'intel' },
        ],
        slamPose = null, slamHead = null,
      }) {
        if (cleared || !items.length) return;
        const fi = Math.abs(focusIdx) % items.length;
        if (slamPose && slamHead) {
          const isDesk = (slamPose.widthM || 0.08) > 0.08;
          renderSlamHologram(p, {
            pose: slamPose, head: slamHead, sem: items[fi].sem, cardW: 340, cardH: 244,
            markerHalfW: isDesk ? 0.036 : 0.022, markerHalfH: isDesk ? 0.036 : 0.022,
            drawCard(dp, cw, ch) {
              const x0 = 14, rx = cw - 14;
              dp.dot(x0 + 5, 22, { sem: items[fi].sem, r: 3.5 });
              dp.text(`通知中心 (${items.length})`, x0 + 16, 22, { type: 'caption', sem: items[fi].sem, ink: 'primary', maxW: 210 });
              dp.text('6DoF', rx, 22, { type: 'caption', align: 'right', ink: 'secondary', maxW: 60 });
              dp.hair(x0, 42, rx, 42, { ink: 'ghost' });
              items.slice(0, 3).forEach((it, i) => {
                const on = i === fi;
                const ry = 54 + i * 54;
                if (on) dp.pill(x0, ry, cw - 28, 46, { selected: true, sem: it.sem });
                dp.dot(x0 + 12, ry + 15, { sem: it.sem, r: 3, ink: on ? 'primary' : 'secondary' });
                dp.text(it.app, x0 + 24, ry + 15, { type: 'caption', sem: on ? it.sem : 'neutral', ink: on ? 'primary' : 'secondary', maxW: cw - 60 });
                dp.text(it.text, x0 + 24, ry + 34, { type: 'caption', ink: on ? 'primary' : 'tertiary', maxW: cw - 60 });
              });
              dp.text('Space×1 处理 · ×2 返回', x0, ch - 16, { type: 'caption', ink: 'tertiary', maxW: cw - 28 });
            },
          });
          return;
        }
        const w = 500, h = 112 + items.slice(0, 3).length * 60, x0 = 400 - w / 2, y0 = 290 - h / 2;
        p.path([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], { closed: true, stroke: 'hair', ink: 'ghost' });
        p.brackets(x0, y0, w, h, { sem: items[fi].sem, ink: 'primary', stroke: 'hair' });
        p.text(`🔔 通知中心 · ${items.length} 条未读`, x0 + 18, y0 + 22, { type: 'caption', sem: items[fi].sem, maxW: 260 });
        p.text(dofLabel, x0 + w - 18, y0 + 22, { type: 'caption', align: 'right', ink: 'tertiary', maxW: 180 });
        p.hair(x0 + 16, y0 + 42, x0 + w - 16, y0 + 42, { ink: 'ghost' });
        items.slice(0, 3).forEach((it, i) => {
          const on = i === fi;
          const ry = y0 + 56 + i * 60;
          if (on) p.pill(x0 + 14, ry, w - 28, 50, { selected: true, sem: it.sem });
          p.dot(x0 + 28, ry + 16, { sem: it.sem, ink: on ? 'primary' : 'secondary', r: 3.5 });
          p.text(it.app, x0 + 40, ry + 16, { type: 'caption', sem: on ? it.sem : 'neutral', ink: on ? 'primary' : 'secondary', maxW: 280 });
          if (on) p.text(`Space ${it.action}`, x0 + w - 28, ry + 16, { type: 'caption', align: 'right', sem: it.sem, maxW: 130 });
          p.text(it.text, x0 + 40, ry + 38, { type: 'caption', ink: on ? 'primary' : 'tertiary', maxW: w - 68 });
        });
        p.hair(x0 + 16, y0 + h - 38, x0 + w - 16, y0 + h - 38, { ink: 'ghost' });
        p.text('↑↓ 选通知 · Space×1 处理 · ×2 返回', x0 + 18, y0 + h - 18, { type: 'caption', ink: 'tertiary', maxW: w - 36 });
      },
    },
    GlassesHomeFace: {
      meta: {
        layer: 'system', zone: null, exemptCore: true, supportsMarkerSlam: true,
        states: ['standard', 'live-activity', 'minimal', 'slam-6dof'], maxPush: null, aplCost: '1–3%', tiers: [0, 1, 2, 3],
        rule: 'V3 眼镜点亮主页（单区顶部天幕表盘）：严格遵守 Z-CLEAR 避让中心与底部地面安全法则；取消画面内方向提示文字，将时间/状态/灵动岛/Pin 精炼聚拢于顶部天空安全带（单次扫视即读全，步行态自动折叠静态 Pin，下半屏 75% 视野与左右外侧 100% 留给现实）。',
      },
      draw(p, {
        timeStr = '14:26', dateStr = '12/7 周一', weather = '阴 18°', batteryPct = 84,
        liveActivity = { label: '步行导航 · 85m 右转樱花通', sem: 'vector' },
        pinnedItems = [
          { text: '15:00 设计评审 · 34′', sem: 'memory' },
          { text: '阵雨 16:15', sem: 'intel' },
        ],
        unreadCount = 3, showLiveActivity = true, showPinned = true, moving = false,
        slamPose = null, slamHead = null,
      }) {
        if (slamPose && slamHead) {
          const isDesk = (slamPose.widthM || 0.08) > 0.08;
          renderSlamHologram(p, {
            pose: slamPose, head: slamHead, sem: 'intel', cardW: 320, cardH: 236,
            markerHalfW: isDesk ? 0.036 : 0.022, markerHalfH: isDesk ? 0.036 : 0.022,
            drawCard(dp, cw, ch) {
              const x0 = 14, rx = cw - 14;
              if (showLiveActivity && liveActivity) {
                dp.pill(x0, 14, cw - 28, 32, { selected: true, sem: liveActivity.sem || 'vector' });
                dp.dot(x0 + 14, 30, { sem: liveActivity.sem || 'vector', r: 3 });
                dp.text(liveActivity.label, x0 + 26, 30, { type: 'caption', sem: liveActivity.sem || 'vector', ink: 'primary', maxW: cw - 62 });
              }
              dp.text(timeStr, cw / 2, 98, { type: 'hero', align: 'center', ink: 'primary', maxW: cw - 28 });
              dp.text(`${dateStr} · ${weather} · ${batteryPct}%`, cw / 2, 142, { type: 'caption', align: 'center', ink: 'secondary', maxW: cw - 28 });
              if (showPinned && pinnedItems.length) {
                dp.hair(x0, 166, rx, 166, { ink: 'ghost' });
                dp.text(pinnedItems[0].text, x0, 192, { type: 'caption', sem: pinnedItems[0].sem || 'memory', ink: 'primary', maxW: 176 });
                if (unreadCount > 0) {
                  dp.text(`● ${unreadCount} 未读`, rx, 192, { type: 'caption', align: 'right', sem: 'memory', ink: 'secondary', maxW: 100 });
                } else if (pinnedItems[1]) {
                  dp.text(pinnedItems[1].text, rx, 192, { type: 'caption', align: 'right', sem: pinnedItems[1].sem || 'intel', ink: 'secondary', maxW: 112 });
                }
              }
            },
          });
          return;
        }
        // Single Unified Upper-Sky Peripheral Cluster (strictly outside Z-CLEAR r=217 during locomotion; 0% bottom/center/side clutter)
        const isWalking = !!moving || (frame.speedMps || 0) > 0.35;
        // Row 1 (y = 44..72, strictly above Z-CLEAR y=83): Time (Left) + Dynamic Island Live Activity (Center) + Ambient Status (Right)
        p.text(timeStr, 86, 58, { type: 'title', align: 'left', ink: 'primary', maxW: 120 });
        if (showLiveActivity && liveActivity) {
          const lw = 312, lh = 28, lx = 400 - lw / 2, ly = 44;
          p.pill(lx, ly, lw, lh, { selected: true, sem: liveActivity.sem || 'vector' });
          p.dot(lx + 15, ly + lh / 2, { sem: liveActivity.sem || 'vector', ink: 'primary', r: 3 });
          p.text(liveActivity.label, lx + 27, ly + lh / 2, { type: 'caption', sem: liveActivity.sem || 'vector', ink: 'primary', maxW: lw - 38 });
        }
        p.text(`${weather} · ${batteryPct}%`, 714, 58, { type: 'caption', align: 'right', ink: 'secondary', maxW: 140 });

        // Row 2 (y = 88): Left Date + Right Silent Unread Dot (both dx >= 200, strictly outside Z-CLEAR circle)
        // Center User-Pinned Complication shows ONLY when standing and auto-collapses during walking!
        p.text(dateStr, 86, 88, { type: 'caption', align: 'left', ink: 'tertiary', maxW: 132 });
        if (unreadCount > 0) {
          p.text(`● ${unreadCount} 未读`, 714, 88, { type: 'caption', align: 'right', sem: 'memory', ink: 'secondary', maxW: 112 });
        }
        if (showPinned && pinnedItems.length && !isWalking) {
          const pinLine = pinnedItems.slice(0, 2).map((it) => it.text).join('  ·  ');
          p.text(pinLine, 400, 88, { type: 'caption', align: 'center', sem: pinnedItems[0].sem || 'memory', ink: 'secondary', maxW: 368 });
        }
      },
    },
  };

  // ───────────────────────── shell & zone guard ─────────────────────────
  const inCircle = (m, c) => {
    const nx = Math.max(m.x, Math.min(c.cx, m.x + m.w)), ny = Math.max(m.y, Math.min(c.cy, m.y + m.h));
    return (nx - c.cx) ** 2 + (ny - c.cy) ** 2 < c.r ** 2;
  };
  const inRect = (m, r, tol = 4) => m.x >= r.x - tol && m.y >= r.y - tol && m.x + m.w <= r.x1 + tol && m.y + m.h <= r.y1 + tol;
  const overlaps = (m, r) => m.x < r.x1 && m.x + m.w > r.x && m.y < r.y1 && m.y + m.h > r.y;

  const shell = {
    surfaces: [],
    violations: [],
    clear() { this.surfaces = []; this.violations = []; },
    mount(s) {
      const comp = components[s.component];
      if (!comp) throw new Error(`Lumen: unknown component ${s.component}`);
      const lvl = LIFECYCLE.indexOf(s.level || 'line');
      const max = comp.meta.maxPush ? LIFECYCLE.indexOf(comp.meta.maxPush) : -1;
      const zSpec = comp.meta.zone && Z[comp.meta.zone];
      if (!s.pulled && s.priority !== 'P0' && (lvl > LIFECYCLE.indexOf('line') || (max >= 0 && lvl > max) || (zSpec && zSpec.requiresPull)) && comp.meta.layer !== 'app') {
        this.violations.push({ code: 'PUSH_ABOVE_LINE', id: s.id, msg: `${s.component} 被系统推到 ${s.level}（${comp.meta.zone || 'card'}），必须由用户主动拉取/确认` });
      }
      this.surfaces.push({ ...s, comp });
      return this;
    },
    render(state = {}) {
      const { tier = 1, speedMps = 0, phase = 1, time = 0, antiFog = false, ambientLux = 3000, visibleLayers = null, pitchDeg = 0, markerExclusiveMode = false } = state;
      const allowLayer = visibleLayers ? new Set(visibleLayers) : null;
      const shelf = resolvePitchShelf(pitchDeg);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      frame.marks = []; frame.time = time;
      frame.weightComp = ambientLux > 10000 ? TY.ambientWeightComp.above10000lux : ambientLux < 50 ? TY.ambientWeightComp.below50lux : 0;
      const guard = this.violations.filter((v) => v.code === 'PUSH_ABOVE_LINE');
      const e = 1 - Math.pow(1 - Math.min(1, phase), 3);
      const sc = M.phosphorIn.scale[0] + (1 - M.phosphorIn.scale[0]) * e;
      const feather = 1 - 0.55 * smooth(0.3, 1.4, speedMps);
      const ordered = [...this.surfaces].sort((a, b) => LAYERS.indexOf(a.comp.meta.layer) - LAYERS.indexOf(b.comp.meta.layer));

      for (const s of ordered) {
        if (allowLayer && !allowLayer.has(s.comp.meta.layer)) continue;
        const isSlamHosted = !!(s.comp.meta.supportsMarkerSlam && s.props?.slamPose);
        // Global Mutual Exclusion Guard (ADR-003): Marker-Based Mode forbids standard 0/3/6DoF non-P0 surfaces (off-target EdgeCue dot & coplanar SLAM OS overlays excepted)
        if (markerExclusiveMode && !s.comp.meta.markerExclusive && !isSlamHosted && s.priority !== 'P0' && s.component !== 'EdgeCue') {
          guard.push({ code: 'MARKER_EXCLUSION_BREACH', id: s.id, msg: `6DoF 标靶互斥模式已开启，禁止叠加常规表面（${s.component}）` });
          continue;
        }
        if (!s.comp.meta.tiers.includes(tier)) guard.push({ code: 'TIER', id: s.id, msg: `${s.component} 不允许出现在 Tier ${tier}` });

        const pz = s.comp.meta.pitchZone;
        const isMarker = !!s.comp.meta.markerExclusive || isSlamHosted;
        let pitchAlpha = 1;
        if (markerExclusiveMode) {
          pitchAlpha = 1;
        } else if (pz === 'sky') {
          pitchAlpha = shelf.skyReveal;
        } else if (pz === 'ground') {
          pitchAlpha = shelf.groundReveal;
        } else if (s.priority !== 'P0') {
          pitchAlpha = shelf.horizonAlpha;
        }
        if (pitchAlpha < 0.02) continue;

        frame.owner = s.id;
        const start = frame.marks.length;
        const sdx = s.dx || 0;
        const sdy = s.dy || 0;
        ctx.save();
        ctx.translate(400 + sdx, 300 + sdy); ctx.scale(sc, sc); ctx.translate(-400, -300);
        const surfAlpha = s.alpha ?? 1;
        ctx.globalAlpha = Math.max(0, Math.min(1, e * surfAlpha * pitchAlpha * (s.critical || s.priority === 'P0' || pz || isMarker ? 1 : feather)));
        s.comp.draw(P, s.props || {});
        ctx.restore();
        const mine = frame.marks.slice(start);

        if (antiFog && mine.length && s.comp.meta.layer !== 'world') {
          const x0 = Math.min(...mine.map((m) => m.x)) + sdx - 16, y0 = Math.min(...mine.map((m) => m.y)) + sdy - 12;
          const x1 = Math.max(...mine.map((m) => m.x + m.w)) + sdx + 16, y1 = Math.max(...mine.map((m) => m.y + m.h)) + sdy + 12;
          ctx.save(); ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = 'rgba(195,204,212,0.44)'; ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 18); ctx.fill(); ctx.restore();
        }

        const zid = s.comp.meta.zone;
        const dx3 = s.comp.meta.dof === 3 ? (s.props?.dx || 0) : 0;
        const dy3 = s.comp.meta.dof === 3 ? (s.props?.dy || 0) : 0;
        for (const m of mine.filter((k) => k.kind === 'text')) {
          const mz = dx3 || dy3 ? { ...m, x: m.x - dx3, y: m.y - dy3 } : m;
          if (zid && !isSlamHosted) {
            const allowedZones = zid.split('|').map((id) => zone(id));
            if (!allowedZones.some((z) => inRect(mz, z))) guard.push({ code: 'ZONE_OVERFLOW', id: s.id, msg: `${s.component} 文字越出 ${zid}` });
          }
          // Horizon Z-CLEAR / Z-CORE guard does not block intentional pitch-gated Sky/Ground shelves or gazed 6DoF Marker Windows
          if (!pz && !isMarker) {
            if (tier === 1 && !s.pulled && inCircle(m, zone('Z-CLEAR'))) guard.push({ code: 'TEXT_IN_CLEAR', id: s.id, msg: `移动态 Z-CLEAR 内出现文字（${s.component}）` });
            if (tier === 2 && !s.comp.meta.exemptCore && !s.spatial3DoF && inCircle(mz, zone('Z-CORE'))) guard.push({ code: 'TEXT_IN_CORE', id: s.id, msg: `Z-CORE 内出现非注视物体文字（${s.component}）` });
          }
          if (s.comp.meta.layer === 'app' && (overlaps(m, zone('Z-CAPSULE')) || overlaps(m, zone('Z-TOP')))) guard.push({ code: 'APP_IN_SYSTEM_ZONE', id: s.id, msg: `App 层进入系统 Zone（${s.component}）` });
        }
      }

      const u = tokens.optics.uniformity;
      ctx.save(); ctx.globalCompositeOperation = 'destination-in';
      const g = ctx.createRadialGradient(400, 300, 120, 400, 300, 500);
      g.addColorStop(0, `rgba(0,0,0,${u.center})`); g.addColorStop(1, `rgba(0,0,0,${u.corner})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
      const seen = new Set();
      return { violations: guard.filter((v) => { const k = v.code + v.id; return seen.has(k) ? false : seen.add(k); }), marks: frame.marks, feather, pitchShelf: shelf };
    },
  };

  // ───────────────────────── meters & anatomy ─────────────────────────
  const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  function measureAPL() {
    const d = mainCtx.getImageData(0, 0, W, H).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]; if (!a) continue;
      s += (0.2126 * LIN[d[i]] + 0.7152 * LIN[d[i + 1]] + 0.0722 * LIN[d[i + 2]]) * (a / 255);
    }
    return s / (W * H);
  }

  function drawAnatomy(g, k = 1, ox = 0, oy = 0) {
    g.save(); g.translate(ox, oy); g.scale(k, k);
    g.font = `500 13px ${FONT_STACK}`; g.textBaseline = 'top'; g.lineWidth = 1 / k;
    const col = { world: '237,246,249', agent: '56,189,248', app: '251,191,36', system: '251,113,133' };
    const own = {
      'Z-CAPSULE': 'agent', 'Z-FAMILIAR': 'agent', 'Z-INTEL': 'agent', 'Z-PANEL-R': 'agent', 'Z-A2UI': 'agent', 'Z-FOCUS-WIN': 'agent',
      'Z-SKY-CANOPY': 'agent', 'Z-GROUND-SANDBOX': 'agent', 'Z-MARKER-WIN': 'agent', 'Z-ORB-TR': 'agent', 'Z-EDGE-L': 'agent', 'Z-EDGE-R': 'agent',
      'Z-RAIL-L': 'agent', 'Z-RAIL-R': 'agent', 'Z-STAGE': 'app', 'Z-TOP': 'system', 'Z-CLEAR': 'world', 'Z-CORE': 'world',
    };
    Object.keys(Z).forEach((id) => {
      const z = zone(id), c = col[own[id] || 'world'];
      g.setLineDash([5, 4]); g.strokeStyle = `rgba(${c},0.55)`;
      g.beginPath();
      if (z.shape === 'circle') g.arc(z.cx, z.cy, z.r, 0, Math.PI * 2); else g.rect(z.x, z.y, z.w, z.h);
      g.stroke();
      g.fillStyle = `rgba(${c},0.85)`;
      if (z.shape === 'circle') g.fillText(id, z.cx + 4, z.cy - z.r + 4); else g.fillText(id, z.x + 4, z.y + 4);
    });
    g.restore();
  }

  return { W, H, PPD, ctx: mainCtx, P, components, shell, measureAPL, drawAnatomy, zone, color, project6DoF, buildSlamBasis, makeSlamProjector, offset3DoF, resolvePitchShelf };
}
