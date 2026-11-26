import React, { useEffect, useRef } from 'react';
import GUI from 'lil-gui';
import { RaceHUD } from '../components/ui/RaceHUD';
import { DEFAULT_PHYSICS_PARAMS } from './physics';

/**
 * HUD & Debug System (hud.js)
 * - Renders the RaceHUD with animated gauges (RPM, speed, gear, timer, minimap, combo)
 * - Embeds a live lil-gui physics tuning panel for senior developers & technical artists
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

      {/* TACHOMETER & ENGINE TELEMETRY OVERLAY */}
      {gameState === 'PLAYING' && (
        <div
          style={{
            position: 'absolute',
            bottom: showTouchControls ? '110px' : '48px',
            left: '50%',
            transform: 'translateX(-50%)',
            pointerEvents: 'none',
            zIndex: 14,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {/* Real-time RPM Bar */}
          <div
            style={{
              width: '180px',
              height: '6px',
              background: 'rgba(20, 25, 35, 0.75)',
              borderRadius: '4px',
              border: '1px solid #334',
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

          <div
            style={{
              fontSize: '10px',
              color: '#8899aa',
              letterSpacing: '1px',
              fontWeight: '700',
              fontFamily: 'monospace',
            }}
          >
            RPM {Math.round(rpm)} • GEAR {gear}
          </div>
        </div>
      )}
    </>
  );
}
