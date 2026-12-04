import { useEffect, useRef } from 'react';
import GUI from 'lil-gui';
import { RaceHUD } from '../components/ui/RaceHUD';
import { DEFAULT_PHYSICS_PARAMS } from './physics';
import { raceTelemetry } from './store';

const RPM_ARC_LENGTH = 226.2;

/**
 * HUD & Debug System (hud.jsx)
 * - Updates Speedometer, SVG RPM Arc, Gear, and Nitro Bar at 60 FPS via direct DOM refs (zero React re-renders)
 * - Slow-changing HUD data (minimap, score, coins) renders via React props (~10 Hz)
 * - Hides both lil-gui and telemetry debug overlay unless toggled with F1 or `
 */
export function GameHUD({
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
  showDebug = false,
  onPhysicsParamsChange,
  selectedBikeId = 'pulsar220f',
}) {
  const guiRef = useRef(null);
  const fpsState = useRef({ frames: 0, fps: 60, lastTime: 0 });

  // Direct DOM refs for 60 FPS Speedometer / SVG RPM Arc / Gear / Nitro
  const speedValueRef = useRef(null);
  const rpmArcRef = useRef(null);
  const gearTextRef = useRef(null);
  const nitroWrapRef = useRef(null);
  const nitroFillRef = useRef(null);

  // Direct DOM refs for Debug Telemetry Overlay (when showDebug === true)
  const dbgThrottleRef = useRef(null);
  const dbgBrakeRef = useRef(null);
  const dbgSteerRef = useRef(null);
  const dbgSpeedRef = useRef(null);
  const dbgRpmGearRef = useRef(null);
  const dbgForceRef = useRef(null);
  const dbgContactRef = useRef(null);
  const dbgFpsRef = useRef(null);
  const dbgRendersRef = useRef(null);

  // 60 FPS DOM-ref HUD & FPS updater (zero React re-renders)
  useEffect(() => {
    fpsState.current.lastTime = performance.now();
    let animId;
    const tick = () => {
      fpsState.current.frames++;
      const now = performance.now();
      if (now - fpsState.current.lastTime >= 1000) {
        fpsState.current.fps = Math.round(
          (fpsState.current.frames * 1000) / (now - fpsState.current.lastTime)
        );
        fpsState.current.frames = 0;
        fpsState.current.lastTime = now;
      }

      const speed = raceTelemetry.speedKmh;
      const rpm = raceTelemetry.rpm;
      const maxRpm = raceTelemetry.maxRpm || 10500;
      const rpmRatio = Math.max(0, Math.min(1, rpm / maxRpm));
      const gear = raceTelemetry.gear;
      const nitroRatio = raceTelemetry.nitroRatio || 0;

      // Update Speedometer DOM directly
      if (speedValueRef.current) {
        speedValueRef.current.textContent = String(speed);
      }
      if (rpmArcRef.current) {
        rpmArcRef.current.style.strokeDashoffset = (RPM_ARC_LENGTH * (1 - rpmRatio)).toFixed(1);
        rpmArcRef.current.style.stroke = rpmRatio > 0.88 ? '#e0483a' : '#0066cc';
      }
      if (gearTextRef.current) {
        gearTextRef.current.textContent = `GEAR ${gear}`;
      }
      if (nitroWrapRef.current && nitroFillRef.current) {
        if (nitroRatio > 0.005) {
          nitroWrapRef.current.style.display = 'flex';
          nitroFillRef.current.style.width = `${Math.min(100, nitroRatio * 100).toFixed(1)}%`;
        } else {
          nitroWrapRef.current.style.display = 'none';
        }
      }

      // Update Debug Overlay DOM directly (only mounted when showDebug is true)
      if (showDebug) {
        if (dbgThrottleRef.current) {
          dbgThrottleRef.current.textContent = raceTelemetry.throttle ? '100%' : '0%';
          dbgThrottleRef.current.style.color = raceTelemetry.throttle ? '#00ff88' : '#888';
        }
        if (dbgBrakeRef.current) {
          dbgBrakeRef.current.textContent = raceTelemetry.brake ? '100%' : '0%';
          dbgBrakeRef.current.style.color = raceTelemetry.brake ? '#ff2255' : '#888';
        }
        if (dbgSteerRef.current) {
          dbgSteerRef.current.textContent = String(raceTelemetry.steer);
        }
        if (dbgSpeedRef.current) {
          dbgSpeedRef.current.textContent = `${speed} km/h`;
        }
        if (dbgRpmGearRef.current) {
          dbgRpmGearRef.current.textContent = `${Math.round(rpm)} | GEAR ${gear}`;
        }
        if (dbgForceRef.current) {
          dbgForceRef.current.textContent = `${raceTelemetry.driveForce} N`;
        }
        if (dbgContactRef.current) {
          dbgContactRef.current.textContent = raceTelemetry.wheelContact ? 'GROUND' : 'AIR';
          dbgContactRef.current.style.color = raceTelemetry.wheelContact ? '#00ff88' : '#ff2255';
        }
        if (dbgFpsRef.current) {
          dbgFpsRef.current.textContent = String(fpsState.current.fps);
          dbgFpsRef.current.style.color = fpsState.current.fps > 45 ? '#00ff88' : '#ffaa00';
        }
        if (dbgRendersRef.current) {
          dbgRendersRef.current.textContent = `${raceTelemetry.appRendersPerSec}/s | CALLS: ${raceTelemetry.drawCalls || 0}`;
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [showDebug]);

  // Initialize lil-gui for live physics tweaking (hidden unless showDebug === true)
  useEffect(() => {
    if (!showDebug) {
      if (guiRef.current) {
        guiRef.current.destroy();
        guiRef.current = null;
      }
      return;
    }

    const gui = new GUI({ title: 'Physics Tuning (F1)' });
    guiRef.current = gui;

    const params = { ...DEFAULT_PHYSICS_PARAMS };
    const emitChange = () => onPhysicsParamsChange?.({ ...params });

    const fChassis = gui.addFolder('Chassis & Mass');
    fChassis.add(params, 'chassisMass', 100, 300, 5).name('Mass (kg)').onChange(emitChange);
    fChassis.add(params, 'dragCoeff', 0.1, 0.9, 0.02).name('Air Drag').onChange(emitChange);
    fChassis.add(params, 'downforceCoeff', 0.05, 0.6, 0.02).name('Downforce').onChange(emitChange);
    fChassis.add(params, 'engineBraking', 5, 50, 1).name('Engine Braking').onChange(emitChange);

    const fTire = gui.addFolder('Tire & Suspension');
    fTire.add(params, 'suspensionStiffness', 15000, 80000, 1000).name('Stiffness (N/m)').onChange(emitChange);
    fTire.add(params, 'suspensionDamping', 1000, 8000, 200).name('Damping').onChange(emitChange);
    fTire.add(params, 'tireGripAsphalt', 0.7, 1.8, 0.05).name('Grip (Asphalt)').onChange(emitChange);
    fTire.add(params, 'maxLeanAngle', 0.4, 0.95, 0.02).name('Max Lean (rad)').onChange(emitChange);

    return () => {
      gui.destroy();
      guiRef.current = null;
    };
  }, [showDebug, onPhysicsParamsChange]);

  return (
    <>
      <RaceHUD
        progress={progress}
        score={score}
        coinsCollected={coinsCollected}
        nearMissActive={nearMissActive}
        cameraMode={cameraMode}
        setCameraMode={setCameraMode}
        gameState={gameState}
        setGameState={setGameState}
        showTouchControls={showTouchControls}
        currentStunt={currentStunt}
        comboMultiplier={comboMultiplier}
        selectedBikeId={selectedBikeId}
      />

      {/* TELEMETRY DEBUG OVERLAY (Hidden unless toggled with F1 or `) */}
      {showDebug && (
        <div
          style={{
            position: 'absolute',
            top: '72px',
            left: '14px',
            background: 'rgba(10, 15, 25, 0.88)',
            border: '1px solid #0066cc',
            borderRadius: '8px',
            padding: '8px 12px',
            color: '#ffffff',
            fontFamily: 'monospace',
            fontSize: '11px',
            lineHeight: '1.45',
            pointerEvents: 'none',
            zIndex: 25,
            boxShadow: '0 4px 20px rgba(0, 102, 204, 0.25)',
          }}
        >
          <div style={{ color: '#6fb3ff', fontWeight: 'bold', marginBottom: '2px' }}>
            TELEMETRY DEBUG (F1)
          </div>
          <div>THROTTLE: <span ref={dbgThrottleRef}>0%</span></div>
          <div>BRAKE: <span ref={dbgBrakeRef}>0%</span></div>
          <div>STEER: <span ref={dbgSteerRef} style={{ color: '#f7b500' }}>0</span></div>
          <div>SPEED: <span ref={dbgSpeedRef} style={{ color: '#6fb3ff', fontWeight: 'bold' }}>0 km/h</span></div>
          <div>RPM / GEAR: <span ref={dbgRpmGearRef} style={{ color: '#6fb3ff' }}>1200 | GEAR 1</span></div>
          <div>FORCE: <span ref={dbgForceRef} style={{ color: '#ffea00' }}>0 N</span></div>
          <div>CONTACT: <span ref={dbgContactRef} style={{ color: '#00ff88' }}>GROUND</span></div>
          <div>FPS: <span ref={dbgFpsRef} style={{ color: '#00ff88' }}>60</span> | RE-RENDERS: <span ref={dbgRendersRef} style={{ color: '#6fb3ff' }}>0/s</span></div>
        </div>
      )}

      {/* TACHOMETER & SPEEDOMETER AT BOTTOM-RIGHT (DOM-ref updated at 60 FPS) */}
      {gameState === 'PLAYING' && (
        <div
          style={{
            position: 'absolute',
            bottom: showTouchControls ? '112px' : '24px',
            right: '24px',
            pointerEvents: 'none',
            zIndex: 14,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            fontFamily: 'var(--font-ui)',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '148px',
              height: '124px',
              background: 'var(--surface, rgba(16, 19, 24, 0.82))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
              borderRadius: '12px',
              boxShadow: '0 8px 28px rgba(0, 0, 0, 0.55)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Thin SVG RPM Arc */}
            <svg
              viewBox="0 0 140 120"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
              }}
            >
              <circle
                cx="70"
                cy="66"
                r="54"
                fill="none"
                stroke="rgba(255, 255, 255, 0.12)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${RPM_ARC_LENGTH} 360`}
                transform="rotate(150 70 66)"
              />
              <circle
                ref={rpmArcRef}
                cx="70"
                cy="66"
                r="54"
                fill="none"
                stroke="#0066cc"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${RPM_ARC_LENGTH} 360`}
                strokeDashoffset={RPM_ARC_LENGTH}
                transform="rotate(150 70 66)"
              />
            </svg>

            {/* Speed & Gear inside Arc */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                marginTop: '6px',
                zIndex: 1,
              }}
            >
              <span
                ref={speedValueRef}
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '46px',
                  fontWeight: 800,
                  lineHeight: 0.95,
                  color: '#ffffff',
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '-0.5px',
                  textShadow: '0 2px 10px rgba(0, 0, 0, 0.6)',
                }}
              >
                0
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--text-secondary, #9aa4b2)',
                  letterSpacing: '1.2px',
                  marginTop: '3px',
                }}
              >
                KM/H
              </span>
              <span
                ref={gearTextRef}
                style={{
                  marginTop: '6px',
                  background: 'var(--accent, #0066cc)',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                }}
              >
                GEAR 1
              </span>
            </div>
          </div>

          {/* Nitro Bar (only visible when nitro is available or active) */}
          <div
            ref={nitroWrapRef}
            style={{
              display: 'none',
              width: '148px',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--surface, rgba(16, 19, 24, 0.85))',
              border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
              borderRadius: '6px',
              padding: '4px 8px',
              boxSizing: 'border-box',
            }}
          >
            <span
              style={{
                fontSize: '9px',
                fontWeight: 700,
                color: '#6fb3ff',
                letterSpacing: '0.8px',
              }}
            >
              NITRO
            </span>
            <div
              style={{
                flex: 1,
                height: '5px',
                background: 'rgba(255, 255, 255, 0.14)',
                borderRadius: '3px',
                overflow: 'hidden',
              }}
            >
              <div
                ref={nitroFillRef}
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'linear-gradient(90deg, #0066cc, #4da6ff)',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
