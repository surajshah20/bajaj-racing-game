import { useMemo, useEffect, useRef } from 'react';
import { trackCurve, RING_ROAD_CHECKPOINTS } from '../../utils/trackPath';
import { raceTelemetry } from '../../utils/store';
import StuntFeed from './StuntFeed';

function formatLapTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const ms = Math.floor((totalSeconds % 1) * 100);
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}.${ms < 10 ? '0' : ''}${ms}`;
}

/**
 * Minimalist Race HUD
 * Top bar: secondary score/coins, lap timer + best time + thin progress bar, camera & pause controls.
 * Bottom-left: unobtrusive Ring Road minimap.
 */
export function RaceHUD({
  progress = 0,
  score = 0,
  coinsCollected = 0,
  nearMissActive = false,
  cameraMode = 0,
  setCameraMode,
  gameState,
  setGameState,
  showTouchControls = false,
  currentStunt,
  comboMultiplier = 1,
  selectedBikeId = 'pulsar220f',
}) {
  const stopwatchRef = useRef(null);
  const progressClamped = Math.max(0, Math.min(100, progress));
  const progressRatio = (progressClamped / 100) % 1.0;

  const bestLapSeconds = useMemo(() => {
    try {
      const raw = localStorage.getItem(`bajaj_best_lap_${selectedBikeId}`);
      const parsed = raw ? parseFloat(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  }, [selectedBikeId]);

  // Map 3D curve directly to 2D SVG path (North = -Z, East = +X)
  const trackSVGPath = useMemo(() => {
    const points = trackCurve.getSpacedPoints(80);
    return (
      points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }, []);

  // Player live location on the circuit map
  const dotPosition = useMemo(() => {
    const pt = trackCurve.getPointAt(progressRatio);
    return { x: pt.x, z: pt.z };
  }, [progressRatio]);

  const cameraNames = ['CHASE', 'CLOSE', 'FAR', 'HELMET'];

  // Update stopwatch directly via DOM ref (zero React re-renders)
  useEffect(() => {
    let rafId;
    const updateClock = () => {
      if (stopwatchRef.current) {
        stopwatchRef.current.textContent = formatLapTime(raceTelemetry.raceTime);
      }
      rafId = requestAnimationFrame(updateClock);
    };
    rafId = requestAnimationFrame(updateClock);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const mapSize = showTouchControls ? '76px' : '92px';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 12,
        fontFamily: 'var(--font-ui)',
        color: 'var(--text-primary, #f4f6f9)',
      }}
    >
      {/* MINIMAL TOP BAR */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          padding: '12px 16px',
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: '12px',
          background: 'linear-gradient(to bottom, rgba(8, 10, 14, 0.78) 0%, rgba(8, 10, 14, 0) 100%)',
          boxSizing: 'border-box',
        }}
      >
        {/* Left: Small secondary Score & Coins */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '6px',
              background: 'var(--surface, rgba(16, 19, 24, 0.78))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
              borderRadius: 'var(--radius, 8px)',
              padding: '5px 10px',
            }}
          >
            <span style={{ fontSize: '10px', color: 'var(--text-secondary, #9aa4b2)', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
              PTS
            </span>
            <span style={{ fontSize: '13px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {score}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '6px',
              background: 'var(--surface, rgba(16, 19, 24, 0.78))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
              borderRadius: 'var(--radius, 8px)',
              padding: '5px 10px',
            }}
          >
            <span style={{ fontSize: '10px', color: 'var(--text-secondary, #9aa4b2)', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
              COINS
            </span>
            <span style={{ fontSize: '13px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {coinsCollected}
            </span>
          </div>
        </div>

        {/* Center: Lap Time, Best Time & Thin Progress Bar */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            minWidth: '220px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '16px',
              background: 'var(--surface, rgba(16, 19, 24, 0.82))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
              borderRadius: 'var(--radius, 8px)',
              padding: '5px 14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-secondary, #9aa4b2)', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                LAP
              </span>
              <span
                ref={stopwatchRef}
                style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '0.5px',
                }}
              >
                00:00.00
              </span>
            </div>

            <div style={{ width: '1px', height: '14px', background: 'var(--border, rgba(255, 255, 255, 0.14))' }} />

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-secondary, #9aa4b2)', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                BEST
              </span>
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: bestLapSeconds ? '#6fb3ff' : 'var(--text-secondary, #9aa4b2)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {bestLapSeconds ? formatLapTime(bestLapSeconds) : '--:--.--'}
              </span>
            </div>
          </div>

          {/* Thin Lap Progress Bar */}
          <div
            style={{
              width: '100%',
              height: '3px',
              background: 'rgba(255, 255, 255, 0.14)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              className="hud-animated"
              style={{
                width: `${progressClamped}%`,
                height: '100%',
                background: 'var(--accent, #0066cc)',
                transition: 'width 0.12s linear',
              }}
            />
          </div>
        </div>

        {/* Right: Compact Camera & Pause ghost buttons */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', pointerEvents: 'auto' }}>
          {setCameraMode && (
            <button
              onClick={() => setCameraMode((prev) => (prev + 1) % 4)}
              className="garage-btn"
              style={{
                background: 'var(--surface, rgba(16, 19, 24, 0.78))',
                color: 'var(--text-primary, #f4f6f9)',
                border: '1px solid var(--border, rgba(255, 255, 255, 0.16))',
                borderRadius: 'var(--radius, 8px)',
                padding: '6px 10px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 600,
                letterSpacing: '0.6px',
                fontFamily: 'var(--font-ui)',
              }}
              title="Change Camera Angle (C)"
            >
              CAM: {cameraNames[cameraMode] || 'CHASE'}
            </button>
          )}

          <button
            onClick={() => setGameState(gameState === 'PLAYING' ? 'PAUSED' : 'PLAYING')}
            className="garage-btn"
            style={{
              background: 'var(--surface, rgba(16, 19, 24, 0.78))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.16))',
              color: 'var(--text-primary, #f4f6f9)',
              fontSize: '11px',
              fontWeight: 600,
              letterSpacing: '0.6px',
              cursor: 'pointer',
              padding: '6px 10px',
              borderRadius: 'var(--radius, 8px)',
              fontFamily: 'var(--font-ui)',
            }}
            title="Pause Race (Esc)"
          >
            {gameState === 'PAUSED' ? 'RESUME' : 'PAUSE'}
          </button>
        </div>
      </div>

      {/* TOP-RIGHT STUNT / NEAR-MISS NOTIFICATIONS (never blocks center) */}
      <StuntFeed currentStunt={currentStunt} comboMultiplier={comboMultiplier} />

      {nearMissActive && !currentStunt && (
        <div
          className="hud-animated"
          style={{
            position: 'absolute',
            top: '64px',
            right: '16px',
            background: 'var(--surface, rgba(16, 19, 24, 0.88))',
            backdropFilter: 'blur(8px)',
            color: 'var(--text-primary, #f4f6f9)',
            padding: '8px 14px',
            borderRadius: 'var(--radius, 8px)',
            border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
            borderLeft: '3px solid var(--accent, #0066cc)',
            fontWeight: 700,
            fontSize: '12px',
            letterSpacing: '0.8px',
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
            zIndex: 15,
          }}
        >
          NEAR MISS <span style={{ color: '#6fb3ff', marginLeft: '6px' }}>+150</span>
        </div>
      )}

      {/* UNOBTRUSIVE CIRCUIT MINIMAP (Bottom-Left) */}
      <div
        style={{
          position: 'absolute',
          bottom: showTouchControls ? '108px' : '20px',
          left: '16px',
          width: mapSize,
          height: mapSize,
          background: 'var(--surface, rgba(16, 19, 24, 0.78))',
          borderRadius: 'var(--radius, 8px)',
          padding: '8px',
          border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
          pointerEvents: 'none',
          boxSizing: 'border-box',
        }}
      >
        <svg viewBox="-620 -720 1200 1220" style={{ width: '100%', height: '100%' }}>
          <path
            d={trackSVGPath}
            fill="none"
            stroke="rgba(255, 255, 255, 0.12)"
            strokeWidth="85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={trackSVGPath}
            fill="none"
            stroke="rgba(255, 255, 255, 0.42)"
            strokeWidth="30"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {RING_ROAD_CHECKPOINTS.map((cp) => (
            <circle
              key={cp.id}
              cx={cp.x}
              cy={cp.z}
              r="18"
              fill="rgba(255, 255, 255, 0.45)"
            />
          ))}

          <circle
            cx={dotPosition.x}
            cy={dotPosition.z}
            r="46"
            fill="#0066cc"
            stroke="#ffffff"
            strokeWidth="14"
          />
        </svg>
      </div>
    </div>
  );
}
