import React, { useEffect, useRef } from 'react';
import GUI from 'lil-gui';
import { RaceHUD } from '../components/ui/RaceHUD';
import { DEFAULT_PHYSICS_PARAMS } from './physics';

/**
 * HUD & Debug System (hud.jsx)
 * - Renders RaceHUD with bottom-right/left layout away from rear wheel
 * - Persistent Real-Time Debug HUD Overlay (Speed, Throttle, Brake, RPM, Gear, Contact, FPS)
 * - Embeds live lil-gui physics tuning panel
 */
export function GameHUD({
  progress = 0,
  speedKmh = 0,
  score = 0,
  coinsCollected = 0,
  raceTime = 0,
  nearMissActive = false,
  cameraMode = 0,
  setCameraMode,
  gameState,
  setGameState,
  showTouchControls,
  setShowTouchControls,
  currentStunt,
  comboMultiplier = 1,
  telemetry = {},
  showDebug = false,
  onPhysicsParamsChange,
}) {
  const guiRef = useRef();
  const fpsRef = useRef({ frames: 0, fps: 60, lastTime: performance.now() });

  // FPS Counter
  useEffect(() => {
    let animId;
    const calcFps = () => {
      fpsRef.current.frames++;
      const now = performance.now();
      if (now - fpsRef.current.lastTime >= 1000) {
        fpsRef.current.fps = Math.round((fpsRef.current.frames * 1000) / (now - fpsRef.current.lastTime));
        fpsRef.current.frames = 0;
        fpsRef.current.lastTime = now;
      }
      animId = requestAnimationFrame(calcFps);
    };
    animId = requestAnimationFrame(calcFps);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Initialize lil-gui for live physics tweaking
  useEffect(() => {
    if (!showDebug) {
      if (guiRef.current) {
        guiRef.current.destroy();
        guiRef.current = null;
      }
      return;
    }

    const gui = new GUI({ title: '🏍️ Physics Tuning' });
    guiRef.current = gui;

    const params = { ...DEFAULT_PHYSICS_PARAMS };

    const fChassis = gui.addFolder('Chassis & Mass');
    fChassis.add(params, 'chassisMass', 100, 300, 5).name('Mass (kg)').onChange(() => onPhysicsParamsChange?.(params));
    fChassis.add(params, 'dragCoeff', 0.1, 0.9, 0.02).name('Air Drag').onChange(() => onPhysicsParamsChange?.(params));
    fChassis.add(params, 'downforceCoeff', 0.05, 0.6, 0.02).name('Downforce').onChange(() => onPhysicsParamsChange?.(params));

    const fTire = gui.addFolder('Tire & Suspension');
    fTire.add(params, 'suspensionStiffness', 15000, 80000, 1000).name('Stiffness (N/m)').onChange(() => onPhysicsParamsChange?.(params));
    fTire.add(params, 'suspensionDamping', 1000, 8000, 200).name('Damping').onChange(() => onPhysicsParamsChange?.(params));
    fTire.add(params, 'tireGripAsphalt', 0.7, 1.8, 0.05).name('Grip (Asphalt)').onChange(() => onPhysicsParamsChange?.(params));
    fTire.add(params, 'maxLeanAngle', 0.4, 0.95, 0.02).name('Max Lean (rad)').onChange(() => onPhysicsParamsChange?.(params));

    gui.close();

    return () => {
      gui.destroy();
      guiRef.current = null;
    };
  }, [showDebug, onPhysicsParamsChange]);

  const rpm = telemetry.rpm || 1200;
  const maxRpm = telemetry.maxRpm || 10500;
  const rpmPercent = Math.min(100, (rpm / maxRpm) * 100);
  const gear = telemetry.gear || 1;

  return (
    <>
      <RaceHUD
        progress={progress}
        speedKmh={speedKmh}
        score={score}
        coinsCollected={coinsCollected}
        raceTime={raceTime}
        nearMissActive={nearMissActive}
        cameraMode={cameraMode}
        setCameraMode={setCameraMode}
        gameState={gameState}
        setGameState={setGameState}
        showTouchControls={showTouchControls}
        setShowTouchControls={setShowTouchControls}
        currentStunt={currentStunt}
        comboMultiplier={comboMultiplier}
      />

      {/* PERSISTENT REAL-TIME DEBUG OVERLAY (Top-Left under Score) */}
      <div
        style={{
          position: 'absolute',
          top: '72px',
          left: '14px',
          background: 'rgba(10, 15, 25, 0.88)',
          border: '1px solid #00e5ff',
          borderRadius: '8px',
          padding: '8px 12px',
          color: '#ffffff',
          fontFamily: 'monospace',
          fontSize: '11px',
          lineHeight: '1.45',
          pointerEvents: 'none',
          zIndex: 25,
          boxShadow: '0 4px 20px rgba(0, 229, 255, 0.25)',
        }}
      >
        <div style={{ color: '#00e5ff', fontWeight: 'bold', marginBottom: '2px' }}>📊 TELEMETRY OVERLAY</div>
        <div>THROTTLE: <span style={{ color: telemetry.throttle ? '#00ff88' : '#888' }}>{telemetry.throttle ? '100%' : '0%'}</span></div>
        <div>BRAKE: <span style={{ color: telemetry.brake ? '#ff2255' : '#888' }}>{telemetry.brake ? '100%' : '0%'}</span></div>
        <div>STEER: <span style={{ color: '#f7b500' }}>{telemetry.steer || 0}</span></div>
        <div>SPEED: <span style={{ color: '#00e5ff', fontWeight: 'bold' }}>{speedKmh} km/h</span></div>
        <div>RPM: <span style={{ color: rpmPercent > 80 ? '#ff2255' : '#00e5ff' }}>{Math.round(rpm)}</span> | GEAR: <span style={{ color: '#f7b500' }}>{gear}</span></div>
        <div>FORCE: <span style={{ color: '#ffea00' }}>{telemetry.driveForce || 0} N</span></div>
        <div>CONTACT: <span style={{ color: telemetry.wheelContact ? '#00ff88' : '#ff2255' }}>{telemetry.wheelContact ? 'GROUND' : 'AIR'}</span></div>
        <div>FPS: <span style={{ color: fpsRef.current.fps > 45 ? '#00ff88' : '#ffaa00' }}>{fpsRef.current.fps}</span></div>
      </div>

      {/* TACHOMETER & SPEEDOMETER MOVED TO BOTTOM-RIGHT (Zero Rear-Wheel Obstruction) */}
      {gameState === 'PLAYING' && (
        <div
          style={{
            position: 'absolute',
            bottom: showTouchControls ? '110px' : '24px',
            right: '24px',
            pointerEvents: 'none',
            zIndex: 14,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '6px',
            background: 'rgba(8, 12, 20, 0.88)',
            border: '1px solid rgba(255,255,255,0.18)',
            borderRadius: '12px',
            padding: '10px 16px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.65)',
          }}
        >
          {/* Large Speed Digits */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
            <span
              style={{
                fontSize: '44px',
                fontWeight: '900',
                fontStyle: 'italic',
                color: speedKmh > 120 ? '#ff2255' : speedKmh > 75 ? '#f7b500' : '#00e5ff',
                letterSpacing: '1px',
              }}
            >
              {speedKmh}
            </span>
            <span style={{ fontSize: '12px', color: '#8899aa', fontWeight: 'bold' }}>KM/H</span>
          </div>

          {/* RPM Bar */}
          <div
            style={{
              width: '160px',
              height: '8px',
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${rpmPercent}%`,
                height: '100%',
                background: rpmPercent > 85 ? '#ff2255' : 'linear-gradient(90deg, #00e5ff, #f7b500)',
                transition: 'width 0.04s ease-out',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: '11px', color: '#8899aa', fontWeight: 'bold' }}>
            <span style={{ color: '#00e5ff' }}>GEAR {gear}</span>
            <span>{Math.round(rpm)} RPM</span>
          </div>
        </div>
      )}
    </>
  );
}
