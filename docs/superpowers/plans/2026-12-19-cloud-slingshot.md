# 《云朵弹弓 (Cloud Slingshot)》 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify a fresh, cute, endlessly replayable picture-book slingshot island-hopper web game (**《云朵弹弓 (Cloud Slingshot)》**) outputting a pure static `dist/` bundle for Vercel.

**Architecture:** Deterministic TypeScript simulation (`src/game/`) using a `1/120s` fixed substep shared identically between live flight and trajectory preview dots, paired with a high-DPI 2D Canvas vector renderer and procedural Web Audio SFX. A thin React shell (`src/App.tsx`) hosts the responsive warm-sky UI, inline Skin Drawer, wind indicator, and Game Over modal.

**Tech Stack:** Vite, React 18, TypeScript, Web Audio API, Vitest.

**Spec:** [2026-12-19-cloud-slingshot-design.md](../../specs/2026-12-19-cloud-slingshot-design.md)

## Global Constraints

- Project directory: `c:\File\code\cloud-slingshot` (independent of `c:\File\code\mochi-merge`)
- Logical canvas coordinate space: `360 × 600` (`3:5`), `devicePixelRatio` (`1..3`) crisp scaling
- Fixed physics substep `DT = 1 / 120` s (`8.333ms`), frame `dt` clamped to `<= 50ms`
- Mobile `100dvh` zero scroll, desktop ~`420px` centered rounded card, `touch-action: none`, `user-select: none`
- Zero external raster sprites or audio files; unified warm-brown inline SVG UI icons
- Local-only exception-safe persistence via `localStorage`

## Review Focus

1. **Preview dot parity with wind & mushroom bounce** — `computePreviewDots` uses the exact same `stepProjectile()` function as live flight (`physics.test.ts`).
2. **100% direct mushroom-free reachability** — 200 sequential generated stages across Clouds `1..60` must all stay inside `screenX ∈ [215, 305]`, `screenY ∈ [225, 445]`, respect contraption stacking caps, and pass `isCloudReachable` (`generator.test.ts`).
3. **Ice cloud landing commits only on full stop, and slide-off costs 1 heart** — `engine.test.ts`.
4. **Anti-farming star commit-on-landing vs revert-on-fall** — grabbing a star mid-flight and falling reverts both `totalStars` and score (`engine.test.ts`).
5. **Landing back on the current cloud** resets cleanly to `'aiming'` without losing a heart, resetting `perfectStreak = 0` (`engine.test.ts`).

---

## File Structure Map

- `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`
- `src/game/types.ts` — Shared types (`SkinId`, `GamePhase`, `CloudIsland`, `Mushroom`, `FloatingStar`, `HeroState`, `Particle`, `FloatingText`, `HudSnapshot`, `SoundEvent`).
- `src/game/constants.ts` — Exact physics, framing, sky phases, and skin milestone constants.
- `src/game/physics.ts` + `src/game/__tests__/physics.test.ts`
- `src/game/generator.ts` + `src/game/__tests__/generator.test.ts`
- `src/game/storage.ts` + `src/game/__tests__/storage.test.ts`
- `src/game/engine.ts` + `src/game/__tests__/engine.test.ts`
- `src/game/audio.ts` + `src/game/__tests__/audio.test.ts`
- `src/game/drawHero.ts` — High-DPI expressive vector art for all 4 Mochi Hero skins.
- `src/game/renderer.ts` — Evolving 4-phase pastel sky, clouds, nest, mushrooms, wind ribbons, stars, elastic band, preview dots, rainbow trail, particles, floating badges.
- `src/index.css`, `src/App.tsx`, `src/main.tsx`

---

### Task 1: Project Scaffolding, Types & Constants
- [ ] Init git repo, create `.gitignore`, `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, install dependencies.
- [ ] Write `src/game/types.ts` and `src/game/constants.ts`.
- [ ] Commit.

### Task 2: Deterministic Physics, Generator & Safe Storage (TDD)
- [ ] Write failing tests `physics.test.ts`, `generator.test.ts`, `storage.test.ts`.
- [ ] Implement `src/game/physics.ts`, `src/game/generator.ts`, `src/game/storage.ts`.
- [ ] Verify `npx vitest run` PASS and commit.

### Task 3: Slingshot Game Engine & State Machine (TDD)
- [ ] Write failing test `src/game/__tests__/engine.test.ts`.
- [ ] Implement `src/game/engine.ts` (`CloudSlingshotEngine`).
- [ ] Verify `npx vitest run` PASS and commit.

### Task 4: Procedural Web Audio Sound Synthesizer (TDD)
- [ ] Write failing test `src/game/__tests__/audio.test.ts`.
- [ ] Implement `src/game/audio.ts` (`SlingshotAudio`).
- [ ] Verify `npx vitest run` PASS and commit.

### Task 5: High-DPI Sky, Clouds & Expressive Hero Skins
- [ ] Implement `src/game/drawHero.ts` and `src/game/renderer.ts`.
- [ ] Verify `npx tsc --noEmit` exits 0 and commit.

### Task 6: Responsive UI Shell, Skin Drawer, Build & Verification
- [ ] Implement `src/index.css`, `src/main.tsx`, `src/App.tsx` with unified inline SVG icons.
- [ ] Verify `npx vitest run`, `npx tsc --noEmit`, `npm run build` and commit.
- [ ] Final whole-branch code review + live desktop/mobile browser verification.
