# 《云朵弹弓 (Cloud Slingshot)》Design Document

**Date**: 2026-12-19  
**Status**: Pending user approval  
**Project Directory**: `c:\File\code\cloud-slingshot`

---

## 1. Intent & Why

Build a fresh, non-cliché, irresistibly cute, endlessly playable web time-killer game deployable to Vercel that feels effortless on both mobile touchscreens and desktop browsers.

- **Why pivot from merge-jar**: Standard Suika-style merge games feel overdone. A **slingshot island-hopper** gives every single jump a crisp micro-puzzle with fresh geometry, gentle contraptions, and genuine skill expression while keeping the controls down to one universal gesture: **pull back anywhere, release to launch**.
- **Emotional tone**: Cozy Japanese picture-book sky world — bright, airy, bouncy, warm, and rewarding ("just one more cloud").

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Drag-anywhere single-input slingshot**: Players can press and pull anywhere on the playfield (never hunting for a tiny handle), with a generous cancel deadzone so accidental taps never waste a heart.
- **100% mathematically reachable jumps**: Every procedurally generated cloud island is validated against launch physics so impossible jumps never occur.
- **Evolving picture-book atmosphere**: Smooth 4-phase pastel sky gradient cycle (清晨薄荷蓝 → 午后蜜桃粉 → 黄昏橘子汽水 → 星空淡紫) as the player climbs higher.
- **Expressive squishy Mochi Hero + 4 unlockable animal skins**:
  - Live animations: squashed & squinting while charging, open-mouthed flying with pastel rainbow trail, cheerful bounce + stars on landing, startled swirl when falling.
  - Persistent star collection unlocks cute skins (`小橘猫` free default, `小白兔` 8★, `卡皮巴拉` 20★, `小柴犬` 35★).
- **3-Heart forgiving loop + comeback recovery**: Falling costs 1 heart and respawns immediately on the current cloud; **3 consecutive Perfects** restore +1 heart (up to max `3`).
- **Gradual contraptions** *(never overwhelming)*:
  - Floating Stars (`+1★`, `+15` score)
  - Bouncy Mushrooms (extra upward boing!)
  - Windmill Breeze (soft horizontal wind ribbons shown in preview dots!)
  - Drifting Clouds (gentle vertical sine bobbing)
  - Frosty Ice Clouds (pastel ice-blue tint + low-friction landing slide)
- **Zero-config static Vercel build**: Outputs clean `dist/` with no backend required.

### Non-Goals (v1)
- No backend server, user accounts, or cross-device global leaderboard (`localStorage` only for `bestScore`, `bestCloud`, `totalStars`, `unlockedSkins`, `activeSkin`, and `muted`).
- No external raster sprite sheets or audio files — all artwork is rendered procedurally on high-DPI 2D Canvas and all audio is synthesized via Web Audio API.
- No multi-screen menus, ads, or currency shops.

### Anti-Goals
- Impossible jumps or off-screen unseen targets.
- Preview arc disagreeing with the actual flight trajectory (wind or timestep mismatch).
- Tiny hard-to-grab slingshot hitboxes.
- Accidental mobile page scroll, zoom, or pull-to-refresh while aiming.

---

## 3. Constraints

- **Project directory**: `c:\File\code\cloud-slingshot` (fully independent from `c:\File\code\mochi-merge`).
- **Logical coordinate space**: `360 × 600` (`3:5` portrait aspect ratio), scaled uniformly with `devicePixelRatio` (`1..3`) for razor-sharp Retina visuals.
- **Responsive layout**: Mobile fills `100dvh` with zero scroll and safe-area padding; Desktop centers a ~`420px`-wide rounded card over a soft matching sky backdrop.
- **Touch hygiene**: `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none` on the canvas stage.
- **Audio safety**: Unlock Web Audio context on first user gesture; one-tap mute toggle.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs |
| --- | --- | --- |
| **Approach A (Chosen)** | Vite + React + TypeScript + **custom deterministic 2D projectile/surface physics** (`1/120s` fixed substep) + high-DPI Canvas vector renderer + Web Audio API synth. | Zero bundle bloat, **exact mathematical parity** between preview dots and real flight (including wind!), effortless reachability validation, crisp game feel. |
| **Approach B (Rejected)** | `matter-js` rigid-body engine. | Iterative constraint solver makes it harder to guarantee preview dots match real landing points exactly; heavier bundle than needed for a single-hero projectile game. |

**Decision**: The user approved **Approach A**.

---

## 5. Product & Visual Design

> Note: The user approved **《云朵弹弓》**, the evolving pastel sky, gradual contraptions, unlockable cute skins, **3-Heart forgiving loop + 3-Perfect recovery**, and **Approach A**. Exact numerical constants, thresholds, skin prices, and sky hex values below are **builder's calls** for the user to review.

### 5.1 Layout Sketch

```text
┌────────────────────────────────────┐
│ 第 12 朵云  480  最佳 920  ♥♥♥     │  ← Compact top bar
│              [← 微风]   🐱 🔊 ↻    │  ← Wind badge + skin / mute / restart
├────────────────────────────────────┤
│                 ★                  │
│             ╭─(小窝)─╮     🍄      │  ← Target cloud + star / mushroom
│           •                        │
│         •                          │  ← First 0.42s exact preview dots
│       •                            │
│    (🐱) ← 任意位置向后拉           │  ← Current cloud + squished Mochi hero
│   ╭──────╮                         │
│   ╰──────╯                         │
└────────────────────────────────────┘
```

### 5.2 World Framing & Camera *(builder's call)*
- **Current cloud anchor**: Framed at lower-left (`screenX = 88`, `screenY = 430`) so the player always has generous pull-back room downward/leftward AND clear sightlines up and to the right.
- **Target cloud framing**: Always placed strictly on screen inside `screenX ∈ [215, 305]` and `screenY ∈ [225, 445]` (rest center Y for drifting clouds) so the player never aims blindly off-screen.
- **Camera glide**: After landing and settling on the target cloud, the camera smoothly eases over `~0.48s` to anchor on that cloud's **rest center Y**, making it the next lower-left launch anchor while the next generated cloud slides into view.

### 5.3 Slingshot Physics & Exact Preview *(builder's call)*
- **Fixed substep**: `DT = 1 / 120` s (`8.333ms`), clamped frame `dt <= 50ms`.
- **Drag-anywhere input**:
  - `pullVec = startPos - currentPos`, clamped to `maxPull = 115` logical px.
  - **Cancel deadzone**: If `|pullVec| < 16px` on release, cancel the shot silently (no launch, no heart lost).
  - **Launch velocity**: `vx = pullVec.x * 6.2`, `vy = pullVec.y * 6.2` (up to `maxSpeed = 713` px/s).
  - **Gravity**: `g = 920` px/s².
- **Preview dots**: Simulated using the **exact same `stepProjectile()` function** (including active horizontal `windAccel` AND mushroom bounce checks!) for `0.42s` — drawn as ~9 gently shrinking, fading cream-white dots with soft outline.
- **Reachability validation**: Each generated target cloud `(dx, dy)` and active wind is checked so that a **direct, mushroom-free** clean shot at `35%..85%` of `maxSpeed` lands squarely on the target cloud (at rest center Y for drifting clouds).
- **Landing detection & returning to current cloud**: Hero radius `r = 18`. Landing checks top-surface swept crossing (`prevBottom <= prevSurfaceY + 4 && nextBottom >= nextSurfaceY - 2 && vy >= 0`) across the cloud top span `[cx - halfW, cx + halfW]`, with gentle coyote forgiveness (`±6px` edge lip) so near-misses feel fair. The current cloud remains solid during flight: if a short shot, headwind, or mushroom bounce lands back on the **current cloud**, the hero harmlessly resets to aiming (no heart lost, no points, `perfectStreak = 0`).

### 5.4 Scoring, Clouds & Contraptions *(builder's call)*
- **Cloud width**: Starts generous at `104px` (`halfW = 52`), gradually tapers down to a minimum of `76px` (`halfW = 38`) around Cloud 25+.
- **Center Nest Zone (`±16px` from cloud center)**:
  - Drawn as a cute cozy pastel cushion/tuft with subtle golden sparkle.
  - Landing inside triggers **Perfect!** (`+25 × min(4, perfectStreak)` score, ascending chime, golden burst).
  - Landing outside triggers normal landing (`+10` score, resets `perfectStreak = 0`).
- **3-Heart Forgiving Loop**:
  - Start with `3` hearts (`maxHearts = 3`).
  - Falling below `cameraBottom + 60` deducts `1` heart, resets `perfectStreak = 0`, plays a soft descending whoosh:
    - If `hearts > 0`: puffs the hero back onto the current cloud after `450ms`.
    - If `hearts === 0`: opens the Game Over modal (`第 N 朵云`, Score, Best, New Best badge, Stars earned this run, `再来一局`).
  - **Heart recovery**: Every **3 consecutive Perfects** restores `+1` heart (up to `3`) with a cheerful pink heart burst and chime.
- **Gradual Contraptions & Stacking Cap**:
  - **Clouds 1–4**: Classic fluffy clouds + 1 floating golden star along a rewarding high arc.
  - **Clouds 5–8**: Classic or **Bouncy Mushroom (弹性小蘑菇)** — optional high-arc bonus / recovery puff perched between clouds (every jump still passes a direct mushroom-free reachability check!). Contact reflects `vy = -max(390, |vy| * 0.88)`, damps `vx *= 0.85`, and enforces a `0.22s` per-mushroom bounce cooldown with a squishy `0.3s` wobble.
  - **Clouds 9–13**: At most **1** contraption — either Mushroom OR **Windmill Breeze (微风气流)** (`windAccel ∈ [-170, +170]` px/s², drawn as drifting pastel ribbons + top wind pill `← 微风` / `微风 →`, included in preview dots).
  - **Clouds 14+**: At most **1 primary cloud modifier** (**Drifting Cloud** OR **Frosty Ice Cloud**), optionally paired with **at most 1** air/helper contraption (Wind OR Mushroom) — never stacking everything at once:
    - **Drifting Cloud (飘动云)**: Smooth vertical sine bobbing (`amp: 20..32px`, `period: 3.4..4.4s`). Once landed on, it gently settles to its rest center Y over `0.25s` so aiming the next shot is calm and the camera stays steady.
    - **Frosty Ice Cloud (冰霜云)**: Pastel ice-blue tint with snowflakes. On touchdown, horizontal velocity scales by `0.38` and slides with gentle deceleration (`320 px/s²`). Scoring, `Perfect!` check (using final resting X), and camera glide commit **only after the hero comes to a full stop** (`|vx| < 8 px/s`). Sliding off the edge triggers a normal fall (loses 1 heart, respawns on previous cloud).
- **Star Collection (Anti-Farming)**: Touching a floating star mid-flight marks it **pending** (plays sparkle + chime immediately). The star commits (`+1★` persistent `totalStars`, `+15` run score) **only upon landing and settling on the target cloud**; falling off reverts the star so it reappears on retry.

### 5.5 4-Phase Evolving Sky Cycle *(builder's call)*
Smoothly cross-fades every 6 clouds (wrapping gently forever):
1. **清晨薄荷蓝 (Morning Mint)**: `#CFF3EE` → `#FFF8EE`
2. **午后蜜桃粉 (Peach Afternoon)**: `#FFD8D2` → `#FFF2E6`
3. **黄昏橘子汽水 (Sunset Tangerine)**: `#FFB88C` → `#FFE8B6`
4. **星空淡紫 (Lavender Starlight)**: `#8C88C6` → `#E8C9E8` (with softly twinkling pastel stars & crescent moon)

### 5.6 Unlockable Mochi Hero Skins *(builder's call)*
Total stars collected across runs persist in `localStorage` (`cloud_slingshot_total_stars`) as **cumulative lifetime milestones** (skins auto-unlock permanently once your total reaches the threshold — stars are never deducted). Skins are cosmetic and selectable anytime from the cute compact inline Skin Drawer (no extra page):
1. **小橘猫 (Tabby Cat)** — Unlocked by default (`0★`)
2. **小白兔 (Bunny)** — `8★`
3. **卡皮巴拉 (Capybara)** — `20★` (complete with tiny tangerine on head!)
4. **小柴犬 (Shiba)** — `35★`

### 5.7 Persistence & First-Run Polish
- Persist `bestScore`, `bestCloud`, `totalStars`, `unlockedSkins`, `activeSkin`, and `muted` in `localStorage`, safely wrapped in `try/catch` for private browsing.
- **First-jump micro-hint**: Subtle pulsing `"按住向后拉，松手弹射到下一朵云"` caption that auto-hides after the first launch.
- **Restart confirmation**: Inline modal if `cloudCount > 0 && mode !== 'gameover'`.

---

## 6. What's Left to the Builder

- Exact bezier paths for fluffy clouds, spotted mushroom, windmill icon, and the 4 Mochi Hero skin expressions.
- Exact Web Audio synth envelopes (slingshot stretch tick, boing launch, mushroom bounce, star twinkle, Perfect ascending marimba, heart recovery chime, soft fall whoosh, gameover triad).
- Exact React/TypeScript module split under `src/` and Vitest test coverage for physics, exact preview parity, reachability generator, landing/ice slide, mushroom bounce, hearts/recovery, skins, and safe storage.
