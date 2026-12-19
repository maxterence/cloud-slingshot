import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SlingshotAudio } from './game/audio';
import { SKINS, VIEWPORT } from './game/constants';
import { drawHeroPreview } from './game/drawHero';
import { CloudSlingshotEngine } from './game/engine';
import { renderSlingshotFrame } from './game/renderer';
import { loadProgress, saveProgress } from './game/storage';
import type { HudSnapshot, SkinId } from './game/types';

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      className={`heart-svg${filled ? '' : ' empty'}`}
      viewBox="0 0 24 24"
      fill={filled ? '#FF7D9A' : '#E5CFC3'}
      stroke={filled ? '#C95472' : '#BBA396'}
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 20.5s-7.5-4.7-9.5-9.2C1.2 8.2 3.2 4.8 6.8 4.8c2 0 3.7 1.1 5.2 2.9 1.5-1.8 3.2-2.9 5.2-2.9 3.6 0 5.6 3.4 4.3 6.5-2 4.5-9.5 9.2-9.5 9.2z" />
    </svg>
  );
}

function SkinIconSvg() {
  return (
    <svg className="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13.5" r="7" fill="#FFD9B0" />
      <path d="M6.5 9L5.5 4.5 10 7" fill="#FFD9B0" />
      <path d="M17.5 9l1-4.5L14 7" fill="#FFD9B0" />
      <circle cx="9.6" cy="13.2" r="0.9" fill="#5B4333" stroke="none" />
      <circle cx="14.4" cy="13.2" r="0.9" fill="#5B4333" stroke="none" />
    </svg>
  );
}

function SoundOnSvg() {
  return (
    <svg className="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="#FCE7D0" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.8 5.8a8.5 8.5 0 0 1 0 12.4" />
    </svg>
  );
}

function SoundOffSvg() {
  return (
    <svg className="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="#F2E4D5" />
      <path d="M16 9l5 6" />
      <path d="M21 9l-5 6" />
    </svg>
  );
}

function RestartSvg() {
  return (
    <svg className="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </svg>
  );
}

function StarSvg({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#FFE066" stroke="#C98A28" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5L2.6 9.4l6.5-.9L12 2.6z" />
    </svg>
  );
}

function HeroPreviewCanvas({ skin, locked }: { skin: SkinId; locked: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      drawHeroPreview(ref.current, skin, locked);
    }
  }, [skin, locked]);
  return <canvas ref={ref} className="skin-canvas" />;
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CloudSlingshotEngine | null>(null);
  const audioRef = useRef<SlingshotAudio | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pausedByModalRef = useRef(false);
  const lastSavedRef = useRef({
    bestScore: 0,
    bestCloud: 0,
    totalStars: 0,
    activeSkin: 'cat' as SkinId,
  });

  const [muted, setMuted] = useState<boolean>(() => loadProgress().muted);
  const [skinDrawerOpen, setSkinDrawerOpen] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  if (!audioRef.current) {
    audioRef.current = new SlingshotAudio(muted);
  }
  if (!engineRef.current) {
    const saved = loadProgress();
    lastSavedRef.current = {
      bestScore: saved.bestScore,
      bestCloud: saved.bestCloud,
      totalStars: saved.totalStars,
      activeSkin: saved.activeSkin,
    };
    engineRef.current = new CloudSlingshotEngine({
      initialBestScore: saved.bestScore,
      initialBestCloud: saved.bestCloud,
      initialTotalStars: saved.totalStars,
      initialSkin: saved.activeSkin,
      onEvent: (event, detail) => {
        audioRef.current?.play(event, detail);
      },
    });
  }

  const [hud, setHud] = useState<HudSnapshot>(() =>
    engineRef.current!.getHudSnapshot(),
  );

  useEffect(() => {
    pausedByModalRef.current = skinDrawerOpen || confirmRestart;
  }, [skinDrawerOpen, confirmRestart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      canvas.width = Math.round(VIEWPORT.width * dpr);
      canvas.height = Math.round(VIEWPORT.height * dpr);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudPush = 0;

    const loop = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - lastTime));
      lastTime = now;

      if (!pausedByModalRef.current) {
        engine.step(dt);
      }

      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      renderSlingshotFrame(ctx, engine, { dpr, timeMs: now });

      const snap = engine.getHudSnapshot();
      const prev = lastSavedRef.current;
      if (
        snap.bestScore > prev.bestScore ||
        snap.bestCloud > prev.bestCloud ||
        snap.totalStars > prev.totalStars ||
        snap.activeSkin !== prev.activeSkin
      ) {
        lastSavedRef.current = {
          bestScore: snap.bestScore,
          bestCloud: snap.bestCloud,
          totalStars: snap.totalStars,
          activeSkin: snap.activeSkin,
        };
        saveProgress({
          ...lastSavedRef.current,
          muted: audioRef.current?.isMuted() ?? false,
        });
      }

      if (now - lastHudPush >= 65) {
        lastHudPush = now;
        setHud(snap);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const toLogical = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * VIEWPORT.width,
      y: ((clientY - rect.top) / rect.height) * VIEWPORT.height,
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const engine = engineRef.current;
      if (!engine || skinDrawerOpen || confirmRestart) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activePointerIdRef.current !== null) return;

      audioRef.current?.unlock();
      const pt = toLogical(e.clientX, e.clientY);
      if (!pt) return;

      activePointerIdRef.current = e.pointerId;
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      engine.beginAim(pt.x, pt.y);
    },
    [skinDrawerOpen, confirmRestart, toLogical],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      const pt = toLogical(e.clientX, e.clientY);
      if (!pt) return;
      engineRef.current?.updateAim(pt.x, pt.y);
    },
    [toLogical],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const pt = toLogical(e.clientX, e.clientY);
      if (pt) engineRef.current?.updateAim(pt.x, pt.y);
      engineRef.current?.releaseAim();
      setHud(engineRef.current!.getHudSnapshot());
    },
    [toLogical],
  );

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      engineRef.current?.cancelAim();
    },
    [],
  );

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
    saveProgress({
      ...lastSavedRef.current,
      muted: next,
    });
  };

  const handleRestartRequest = () => {
    if (hud.phase === 'gameover' || hud.cloudCount === 0) {
      engineRef.current?.reset();
      setConfirmRestart(false);
      setHud(engineRef.current!.getHudSnapshot());
    } else {
      setConfirmRestart(true);
    }
  };

  const handleConfirmRestart = () => {
    engineRef.current?.reset();
    setConfirmRestart(false);
    setHud(engineRef.current!.getHudSnapshot());
  };

  const handleSelectSkin = (skinId: SkinId) => {
    if (engineRef.current?.selectSkin(skinId)) {
      const snap = engineRef.current.getHudSnapshot();
      lastSavedRef.current.activeSkin = snap.activeSkin;
      saveProgress({
        ...lastSavedRef.current,
        muted,
      });
      setHud(snap);
    }
  };

  const windDirLabel =
    hud.windAccel < 0 ? '← 微风' : hud.windAccel > 0 ? '微风 →' : '';
  const windLevel = Math.abs(hud.windAccel) > 120 ? '较强' : '';

  return (
    <div className="app-shell">
      <main className="game-stage" aria-label="云朵弹弓">
        <canvas
          ref={canvasRef}
          className={`game-canvas${isDragging ? ' dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Floating Top HUD */}
        <header className="hud-overlay">
          <div className="hud-row">
            <div className="hud-pill">
              <span>第 {hud.cloudCount + 1} 朵</span>
              <span className="hud-sub">最佳 {hud.bestCloud}</span>
            </div>
            <div className="hud-pill score-pill">
              <span>{hud.score.toLocaleString()}</span>
            </div>
            <div className="hearts-row" aria-label={`剩余 ${hud.hearts} 颗心`}>
              {Array.from({ length: hud.maxHearts }).map((_, i) => (
                <HeartIcon key={i} filled={i < hud.hearts} />
              ))}
            </div>
          </div>

          <div className="hud-row">
            <div className="hud-pill" title="累计收集星星可自动解锁皮肤">
              <StarSvg size={14} />
              <span>{hud.totalStars}</span>
            </div>

            <div className="icon-group">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSkinDrawerOpen(true)}
                aria-label="切换团子皮肤"
                title="切换团子皮肤"
              >
                <SkinIconSvg />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={handleToggleMute}
                aria-label={muted ? '开启音效' : '静音'}
                title={muted ? '开启音效' : '静音'}
              >
                {muted ? <SoundOffSvg /> : <SoundOnSvg />}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={handleRestartRequest}
                aria-label="重新开始"
                title="重新开始"
              >
                <RestartSvg />
              </button>
            </div>
          </div>

          {hud.windAccel !== 0 && (
            <div className="wind-pill">
              {windDirLabel} {windLevel}
            </div>
          )}

          {hud.perfectStreak >= 1 && (
            <div className="streak-pill">
              Perfect 连击 {hud.perfectStreak}
              {hud.hearts < hud.maxHearts
                ? ` · 再 ${3 - (hud.perfectStreak % 3)} 次回心`
                : ''}
            </div>
          )}
        </header>

        {/* Skin Drawer */}
        {skinDrawerOpen && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setSkinDrawerOpen(false)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h2 className="modal-title">团子伙伴</h2>
              <p className="modal-sub">
                累计收集星星自动解锁（不扣除星星 · 当前 {hud.totalStars}★）
              </p>
              <div className="skin-grid">
                {SKINS.map((skin) => {
                  const unlocked = hud.unlockedSkins.includes(skin.id);
                  const selected = hud.activeSkin === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      disabled={!unlocked}
                      className={`skin-tile${selected ? ' selected' : ''}`}
                      onClick={() => handleSelectSkin(skin.id)}
                    >
                      <HeroPreviewCanvas skin={skin.id} locked={!unlocked} />
                      <span className="skin-name">{skin.name}</span>
                      <span className="skin-req">
                        {unlocked
                          ? selected
                            ? '使用中'
                            : '点击换上'
                          : `需 ${skin.requiredStars}★`}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => setSkinDrawerOpen(false)}
              >
                回去跳跃
              </button>
            </div>
          </div>
        )}

        {/* Restart Confirm */}
        {confirmRestart && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card">
              <h2 className="modal-title">要重新开始吗？</h2>
              <p className="modal-sub">当前云朵进度会重置，已收集星星会保留</p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setConfirmRestart(false)}
                >
                  继续跳
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={handleConfirmRestart}
                >
                  重来一局
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over */}
        {hud.phase === 'gameover' && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card">
              <h2 className="modal-title">小团子累啦！</h2>
              {hud.isNewBest && <div className="new-best-badge">新纪录</div>}
              <div style={{ margin: '10px auto 2px', display: 'flex', justifyContent: 'center' }}>
                <HeroPreviewCanvas skin={hud.activeSkin} locked={false} />
              </div>
              <div className="final-stats">
                <div className="stat-box">
                  <div className="stat-val">{hud.cloudCount}</div>
                  <div className="stat-lbl">跳过云朵</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">{hud.score.toLocaleString()}</div>
                  <div className="stat-lbl">本局 / 最佳 {hud.bestScore}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">+{hud.runStars}</div>
                  <div className="stat-lbl">收集星星</div>
                </div>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={handleConfirmRestart}
              >
                再来一局
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
