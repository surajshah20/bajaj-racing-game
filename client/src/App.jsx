import { Canvas } from '@react-three/fiber';
import { useMemo, useState, useEffect, useRef } from 'react';
import { inputState, engineAudio, raceTelemetry, clearInputState } from './utils/store';
import PlayerBike from './components/game/PlayerBike';
import NitroPads from './components/game/NitroPads';
import Collectibles from './components/game/Collectibles';
import MegaRamps from './components/game/MegaRamps';
import { STATIC_MEGA_RAMPS } from './utils/stuntConfig';
import TrafficVehicles from './components/game/TrafficVehicles';
import { GameHUD } from './utils/hud.jsx';
import { GameWorld } from './utils/world.jsx';
import SpeedLines from './components/ui/SpeedLines';
import MainMenu from './components/ui/MainMenu';
import { trackCurve } from './utils/trackPath';
import { BAJAJ_BIKES } from './utils/bikeConfig';
import * as THREE from 'three';

function createRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const obsRng = createRng(42);
const STATIC_OBSTACLES = Array.from({ length: 45 }).map((_, i) => {
  const r = obsRng();
  const t = 0.05 + (i / 46) * 0.9 + (r - 0.5) * 0.015;
  const point = trackCurve.getPointAt(t % 1);
  const tangent = trackCurve.getTangentAt(t % 1);
  const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const lanes = [-6.5, -3.2, 0, 3.2, 6.5];
  const offset = lanes[Math.floor(r * lanes.length)];
  return {
    x: point.x + normal.x * offset,
    y: point.y + 0.02,
    z: point.z + normal.z * offset,
    t,
    rotation: Math.atan2(tangent.x, tangent.z),
  };
});

const STATIC_NITRO_PADS = Array.from({ length: 22 }).map((_, i) => {
  const t = 0.04 + (i / 22) * 0.92;
  const point = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t);
  const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const offset = i % 2 === 0 ? 3.5 : -3.5;
  return {
    x: point.x + normal.x * offset,
    y: point.y + 0.02,
    z: point.z + normal.z * offset,
    rotation: Math.atan2(tangent.x, tangent.z),
  };
});

const STATIC_COLLECTIBLES = Array.from({ length: 60 }).map((_, i) => {
  const t = 0.03 + (i / 61) * 0.94;
  const point = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t);
  const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const offset = Math.sin(i * 0.8) * 6.5;
  return {
    x: point.x + normal.x * offset,
    y: point.y + 0.02,
    z: point.z + normal.z * offset,
    collected: false,
    rotation: Math.atan2(tangent.x, tangent.z),
  };
});

export default function App() {
  const [selectedBike, setSelectedBike] = useState(BAJAJ_BIKES[0]);
  const [gameState, setGameState] = useState('MENU');
  const [countdownSequence, setCountdownSequence] = useState('3');
  const [score, setScore] = useState(0);
  const [coinsCollected, setCoinsCollected] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isFlashing, setIsFlashing] = useState(false);
  const [showGhost, setShowGhost] = useState(true);
  const [cameraMode, setCameraMode] = useState(0); // 0: Chase, 1: Close, 2: Far, 3: Helmet
  const [nearMissActive, setNearMissActive] = useState(false);
  const isTouchDevice = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
    []
  );

  // ROBLOX ARCADE STUNT SYSTEM STATE
  const [currentStunt, setCurrentStunt] = useState(null);
  const [comboMultiplier, setComboMultiplier] = useState(1);
  const [showDebug, setShowDebug] = useState(false);
  const [raceId, setRaceId] = useState(0);
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
  const [sfxVolume, setSfxVolume] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bajaj_audio_settings') || '{}');
      return typeof saved.sfxVolume === 'number' ? saved.sfxVolume : 80;
    } catch {
      return 80;
    }
  });
  const [musicVolume, setMusicVolume] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bajaj_audio_settings') || '{}');
      return typeof saved.musicVolume === 'number' ? saved.musicVolume : 50;
    } catch {
      return 50;
    }
  });
  const [audioMuted, setAudioMuted] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bajaj_audio_settings') || '{}');
      return !!saved.muted;
    } catch {
      return false;
    }
  });
  const [bestLapInfo, setBestLapInfo] = useState({ lapTime: 0, bestTime: null, isNewBest: false });
  const [finalStuntStats, setFinalStuntStats] = useState({
    topSpeedKmh: 0,
    airtimeTotal: 0,
    longestWheelie: 0,
    ringsCollected: 0,
    nearMissCount: 0,
  });

  const physicsInstanceRef = useRef(null);
  const renderCountRef = useRef(0);

  useEffect(() => {
    renderCountRef.current += 1;
  });

  const stuntStatsRef = useRef({
    topSpeedKmh: 0,
    airtimeTotal: 0,
    longestWheelie: 0,
    ringsCollected: 0,
    nearMissCount: 0,
  });

  const stuntTimeoutRef = useRef(null);
  const comboResetTimeoutRef = useRef(null);
  const trafficRef = useRef([]);

  const handleStunt = (stunt) => {
    setCurrentStunt(stunt);
    setComboMultiplier((prev) => Math.min(5, prev + 1));

    if (stuntTimeoutRef.current) clearTimeout(stuntTimeoutRef.current);
    if (comboResetTimeoutRef.current) clearTimeout(comboResetTimeoutRef.current);

    stuntTimeoutRef.current = setTimeout(() => {
      setCurrentStunt(null);
    }, 1800);

    comboResetTimeoutRef.current = setTimeout(() => {
      setComboMultiplier(1);
    }, 4000);
  };

  const triggerNearMiss = () => {
    setNearMissActive(true);
    setTimeout(() => setNearMissActive(false), 900);
  };

  // Shared with <Atmosphere> so the sun's shadow tracks the bike
  const bikeRef = useRef();
  const shadowSize = 1024;

  const obstacles = STATIC_OBSTACLES;
  const nitroPads = STATIC_NITRO_PADS;
  const collectibles = useMemo(() => STATIC_COLLECTIBLES.map((c) => ({ ...c })), []);
  const megaRamps = useMemo(
    () => STATIC_MEGA_RAMPS.map((r) => ({ ...r, ring: { ...r.ring } })),
    []
  );

  // Clear inputState whenever not PLAYING; poll slow HUD progress at ~10 Hz & track App re-renders/sec
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      clearInputState();
    }
    if (gameState !== 'PLAYING') return;

    let lastProgress = -1;
    let lastRenderCount = renderCountRef.current;
    let lastSampleTime = performance.now();

    const interval = setInterval(() => {
      const nextProgress = raceTelemetry.progress;
      if (Math.abs(nextProgress - lastProgress) >= 0.1) {
        lastProgress = nextProgress;
        setProgress(nextProgress);
      }

      const now = performance.now();
      if (now - lastSampleTime >= 1000) {
        const diff = renderCountRef.current - lastRenderCount;
        raceTelemetry.appRendersPerSec = Math.round((diff * 1000) / (now - lastSampleTime));
        lastRenderCount = renderCountRef.current;
        lastSampleTime = now;
      }
    }, 100);

    return () => clearInterval(interval);
  }, [gameState]);

  const resetRaceAndGo = (targetState) => {
    clearInputState();
    engineAudio.stop();
    if (stuntTimeoutRef.current) clearTimeout(stuntTimeoutRef.current);
    if (comboResetTimeoutRef.current) clearTimeout(comboResetTimeoutRef.current);

    collectibles.forEach((c) => { c.collected = false; });
    megaRamps.forEach((r) => { if (r.ring) r.ring.collected = false; });

    stuntStatsRef.current = {
      topSpeedKmh: 0,
      airtimeTotal: 0,
      longestWheelie: 0,
      ringsCollected: 0,
      nearMissCount: 0,
    };

    raceTelemetry.speedKmh = 0;
    raceTelemetry.gear = 1;
    raceTelemetry.rpm = 1200;
    raceTelemetry.progress = 0;
    raceTelemetry.raceTime = 0;
    raceTelemetry.isNitro = false;
    raceTelemetry.isAirborne = false;

    setScore(0);
    setCoinsCollected(0);
    setProgress(0);
    setCountdownSequence('3');
    setShowGhost(true);
    setCurrentStunt(null);
    setComboMultiplier(1);
    setNearMissActive(false);
    setPauseSettingsOpen(false);
    setBestLapInfo({ lapTime: 0, bestTime: null, isNewBest: false });
    setRaceId((id) => id + 1);
    setGameState(targetState);
  };

  // Sync audio settings with engineAudio & localStorage
  useEffect(() => {
    engineAudio.setSfxVolume(sfxVolume / 100);
    engineAudio.setMusicVolume(musicVolume / 100);
    engineAudio.setMuted(audioMuted);
    try {
      localStorage.setItem(
        'bajaj_audio_settings',
        JSON.stringify({ sfxVolume, musicVolume, muted: audioMuted })
      );
    } catch { /* ignore storage errors */ }
  }, [sfxVolume, musicVolume, audioMuted]);

  // Sync audio playback with race gameState (pause/resume/stop)
  useEffect(() => {
    if (gameState === 'PLAYING') {
      engineAudio.init();
      engineAudio.setSfxVolume(sfxVolume / 100);
      engineAudio.setMusicVolume(musicVolume / 100);
      engineAudio.setMuted(audioMuted);
      engineAudio.resume();
      engineAudio.startMusic();
    } else if (gameState === 'PAUSED') {
      engineAudio.pause();
    } else if (gameState === 'MENU' || gameState === 'FINISHED' || gameState === 'COUNTDOWN') {
      engineAudio.stop();
    }
  }, [gameState, sfxVolume, musicVolume, audioMuted]);

  // Capture final stunt stats & localStorage best lap on finish
  useEffect(() => {
    if (gameState === 'FINISHED') {
      const stats = stuntStatsRef.current;
      setFinalStuntStats({
        topSpeedKmh: stats.topSpeedKmh,
        airtimeTotal: stats.airtimeTotal,
        longestWheelie: stats.longestWheelie,
        ringsCollected: stats.ringsCollected,
        nearMissCount: stats.nearMissCount,
      });

      const lapTime = raceTelemetry.raceTime;
      const storageKey = `bajaj_best_lap_${selectedBike.id}`;
      let prevBest = null;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = parseFloat(raw);
          if (!Number.isNaN(parsed) && parsed > 0) prevBest = parsed;
        }
      } catch { /* ignore storage errors */ }

      const isNewBest = lapTime > 0 && (prevBest === null || lapTime < prevBest);
      const bestTime = isNewBest ? lapTime : prevBest;
      if (isNewBest) {
        try {
          localStorage.setItem(storageKey, lapTime.toFixed(2));
        } catch { /* ignore storage errors */ }
      }
      setBestLapInfo({ lapTime, bestTime, isNewBest });
    }
  }, [gameState, selectedBike.id]);

  useEffect(() => {
    let timer;
    if (gameState === 'COUNTDOWN') {
      const sequence = ['3', '2', '1', 'GO!'];
      let step = 0;
      timer = setInterval(() => {
        step++;
        if (step < sequence.length) {
          setCountdownSequence(sequence[step]);
        } else {
          engineAudio.init();
          engineAudio.resume();
          setGameState('PLAYING');
          setTimeout(() => setShowGhost(false), 4000);
          clearInterval(timer);
        }
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [gameState]);

  // KEYBOARD CONTROLS (WASD / Arrows + Space/Shift for Wheelie + H for Horn + C for Camera + Esc for Pause)
  useEffect(() => {
    const down = (e) => {
      if (e.key === 'Escape') {
        if (gameState === 'PLAYING') {
          setPauseSettingsOpen(false);
          setGameState('PAUSED');
          return;
        }
        if (gameState === 'PAUSED') {
          setPauseSettingsOpen(false);
          engineAudio.resume();
          setGameState('PLAYING');
          return;
        }
      }
      if (e.key === 'c' || e.key === 'C') {
        setCameraMode((prev) => (prev + 1) % 4);
      }
      if (e.key === '`' || e.key === '~' || e.key === 'F1') {
        e.preventDefault();
        setShowDebug((prev) => !prev);
      }
      if (gameState !== 'PLAYING') return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === '1') inputState.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === '3') inputState.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w') inputState.gas = true;
      if (e.key === 'ArrowDown' || e.key === 's') inputState.brake = true;
      if (e.key === ' ' || e.key === 'Shift') inputState.wheelie = true;
      if (e.key === 'h' || e.key === 'H') inputState.horn = true;
    };

    const up = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === '1') inputState.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === '3') inputState.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w') inputState.gas = false;
      if (e.key === 'ArrowDown' || e.key === 's') inputState.brake = false;
      if (e.key === ' ' || e.key === 'Shift') inputState.wheelie = false;
      if (e.key === 'h' || e.key === 'H') inputState.horn = false;
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [gameState]);

  const triggerFlash = () => {
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 150);
  };

  const hapticTap = () => {
    if (navigator.vibrate) navigator.vibrate(15);
  };

  return (
    <>
      <div
        id="game-container"
        style={{
          width: '100vw',
          height: '100vh',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
          position: 'relative',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          background: '#0a0d12',
        }}
      >
        {/* Red Collision Flash Overlay */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'red',
            opacity: isFlashing ? 0.4 : 0,
            pointerEvents: 'none',
            zIndex: 14,
            transition: 'opacity 0.1s',
          }}
        />

        {/* HIGH-OCTANE ANIME RADIAL SPEED LINES */}
        {gameState === 'PLAYING' && <SpeedLines />}

        {/* PREMIUM MAIN MENU & 3D GARAGE SHOWROOM */}
        {gameState === 'MENU' && (
          <MainMenu
            selectedBike={selectedBike}
            setSelectedBike={setSelectedBike}
            onStartRace={() => resetRaceAndGo('COUNTDOWN')}
          />
        )}

        {/* IN-GAME RACE HUD (DOM-ref 60fps speedometer, 10Hz minimap, lil-gui) */}
        {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
          <GameHUD
            progress={progress}
            score={score}
            coinsCollected={coinsCollected}
            nearMissActive={nearMissActive}
            cameraMode={cameraMode}
            setCameraMode={setCameraMode}
            gameState={gameState}
            setGameState={setGameState}
            showTouchControls={isTouchDevice}
            currentStunt={currentStunt}
            comboMultiplier={comboMultiplier}
            showDebug={showDebug}
            selectedBikeId={selectedBike.id}
            onPhysicsParamsChange={(params) => physicsInstanceRef.current?.setParams(params)}
          />
        )}

        {/* 3D Race Canvas (mounted during active race states; MENU has its own studio canvas) */}
        {gameState !== 'MENU' && (
          <Canvas key={`race-canvas-${raceId}`} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.75]} camera={{ fov: 56, near: 0.1, far: 4500 }}>
            <GameWorld followRef={bikeRef} shadowSize={shadowSize} obstacles={obstacles} />

            <NitroPads pads={nitroPads} />
            <Collectibles items={collectibles} />
            <MegaRamps ramps={megaRamps} />
            <TrafficVehicles trafficRef={trafficRef} gameState={gameState} />

            <PlayerBike
              bikeRef={bikeRef}
              selectedBike={selectedBike}
              gameState={gameState}
              setGameState={setGameState}
              obstacles={obstacles}
              nitroPads={nitroPads}
              collectibles={collectibles}
              megaRamps={megaRamps}
              trafficRef={trafficRef}
              onCollectCoin={() => setCoinsCollected((c) => c + 1)}
              onNearMiss={triggerNearMiss}
              onStunt={handleStunt}
              cameraMode={cameraMode}
              setScore={setScore}
              triggerFlash={triggerFlash}
              stuntStatsRef={stuntStatsRef}
              onPhysicsReady={(p) => {
                physicsInstanceRef.current = p;
              }}
            />
          </Canvas>
        )}

        {/* COUNTDOWN OVERLAY */}
        {gameState === 'COUNTDOWN' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 20,
              background: 'rgba(0,0,0,0.4)',
            }}
          >
            <h1
              style={{
                fontSize: '130px',
                color: '#f7b500',
                textShadow: '0 8px 30px rgba(0,0,0,0.9)',
                margin: 0,
                fontStyle: 'italic',
                fontWeight: '900',
              }}
            >
              {countdownSequence}
            </h1>
            <div style={{ fontSize: '18px', color: '#ffffff', letterSpacing: '3px', textTransform: 'uppercase' }}>
              कोटेश्वर Start Line
            </div>
          </div>
        )}

        {/* PAUSE MENU OVERLAY (Esc / Pause Button) */}
        {gameState === 'PAUSED' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(8, 10, 13, 0.84)',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 30,
              fontFamily: 'var(--font-ui)',
            }}
          >
            <div
              style={{
                width: '340px',
                maxWidth: '90vw',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}
            >
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontSize: '28px',
                  fontWeight: 700,
                  letterSpacing: '1.2px',
                  textTransform: 'uppercase',
                  color: 'var(--text-primary)',
                  textAlign: 'center',
                }}
              >
                Paused
              </h1>

              {!pauseSettingsOpen ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                  <button
                    type="button"
                    className="garage-btn garage-btn-primary"
                    onClick={() => {
                      engineAudio.resume();
                      setGameState('PLAYING');
                    }}
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    className="garage-btn garage-btn-secondary"
                    onClick={() => resetRaceAndGo('COUNTDOWN')}
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    className="garage-btn garage-btn-secondary"
                    onClick={() => setPauseSettingsOpen(true)}
                  >
                    Settings
                  </button>
                  <button
                    type="button"
                    className="garage-btn garage-btn-ghost"
                    onClick={() => resetRaceAndGo('MENU')}
                  >
                    Quit to Garage
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>SFX Volume</span>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {audioMuted ? 'Muted' : `${sfxVolume}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sfxVolume}
                    onChange={(e) => setSfxVolume(Number(e.target.value))}
                    style={{ accentColor: 'var(--accent)', width: '100%', cursor: 'pointer' }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Music Volume</span>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {audioMuted ? 'Muted' : `${musicVolume}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={musicVolume}
                    onChange={(e) => setMusicVolume(Number(e.target.value))}
                    style={{ accentColor: 'var(--accent)', width: '100%', cursor: 'pointer' }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Mute Audio</span>
                    <button
                      type="button"
                      className={`garage-btn ${audioMuted ? 'garage-btn-primary' : 'garage-btn-secondary'}`}
                      style={{ padding: '6px 14px', fontSize: '12px' }}
                      onClick={() => setAudioMuted((prev) => !prev)}
                    >
                      {audioMuted ? 'Muted' : 'Active'}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="garage-btn garage-btn-secondary"
                    onClick={() => setPauseSettingsOpen(false)}
                  >
                    Back
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MOBILE ON-SCREEN CONTROLS (Only on pointer: coarse touch devices; locked during COUNTDOWN) */}
        {gameState === 'PLAYING' && isTouchDevice && (
          <div
            style={{
              position: 'absolute',
              bottom: '16px',
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              padding: '0 16px',
              pointerEvents: 'none',
              zIndex: 15,
              fontFamily: 'var(--font-ui)',
            }}
          >
            {/* Left Thumb Cluster: Steer Left/Right + Horn */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', pointerEvents: 'auto' }}>
              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.left = true;
                }}
                onPointerUp={() => (inputState.left = false)}
                onPointerLeave={() => (inputState.left = false)}
                className={showGhost ? 'ghost-pulse control-btn' : 'control-btn'}
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '50%',
                  background: 'rgba(16, 19, 24, 0.78)',
                  backdropFilter: 'blur(8px)',
                  border: '1.5px solid rgba(255, 255, 255, 0.35)',
                  color: '#ffffff',
                  fontSize: '20px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
                  cursor: 'pointer',
                }}
              >
                ◀
              </button>
              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.right = true;
                }}
                onPointerUp={() => (inputState.right = false)}
                onPointerLeave={() => (inputState.right = false)}
                className={showGhost ? 'ghost-pulse control-btn' : 'control-btn'}
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '50%',
                  background: 'rgba(16, 19, 24, 0.78)',
                  backdropFilter: 'blur(8px)',
                  border: '1.5px solid rgba(255, 255, 255, 0.35)',
                  color: '#ffffff',
                  fontSize: '20px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
                  cursor: 'pointer',
                }}
              >
                ▶
              </button>
              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.horn = true;
                }}
                onPointerUp={() => (inputState.horn = false)}
                onPointerLeave={() => (inputState.horn = false)}
                className="control-btn"
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(16, 19, 24, 0.78)',
                  backdropFilter: 'blur(8px)',
                  border: '1.5px solid rgba(255, 255, 255, 0.28)',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.5px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
                  cursor: 'pointer',
                }}
                title="Horn"
              >
                HORN
              </button>
            </div>

            {/* Right Thumb Cluster: Wheelie, Brake & Gas */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', pointerEvents: 'auto' }}>
              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.wheelie = true;
                }}
                onPointerUp={() => (inputState.wheelie = false)}
                onPointerLeave={() => (inputState.wheelie = false)}
                className="control-btn"
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(0, 102, 204, 0.78)',
                  backdropFilter: 'blur(8px)',
                  border: '1.5px solid rgba(255, 255, 255, 0.35)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '10px',
                  letterSpacing: '0.5px',
                  boxShadow: '0 4px 14px rgba(0, 102, 204, 0.45)',
                  cursor: 'pointer',
                }}
                title="Wheelie"
              >
                WHEEL
              </button>

              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.brake = true;
                }}
                onPointerUp={() => (inputState.brake = false)}
                onPointerLeave={() => (inputState.brake = false)}
                className="control-btn"
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '50%',
                  background: 'rgba(220, 53, 69, 0.85)',
                  backdropFilter: 'blur(8px)',
                  border: '1.5px solid rgba(255, 255, 255, 0.35)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '12px',
                  letterSpacing: '0.8px',
                  boxShadow: '0 4px 16px rgba(220, 53, 69, 0.45)',
                  cursor: 'pointer',
                }}
              >
                BRK
              </button>

              <button
                onPointerDown={() => {
                  hapticTap();
                  inputState.gas = true;
                }}
                onPointerUp={() => (inputState.gas = false)}
                onPointerLeave={() => (inputState.gas = false)}
                className={showGhost ? 'ghost-pulse control-btn' : 'control-btn'}
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '50%',
                  background: 'rgba(0, 102, 204, 0.92)',
                  backdropFilter: 'blur(8px)',
                  border: '2px solid rgba(255, 255, 255, 0.5)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '14px',
                  letterSpacing: '1px',
                  boxShadow: '0 6px 20px rgba(0, 102, 204, 0.55)',
                  cursor: 'pointer',
                }}
              >
                GAS
              </button>
            </div>
          </div>
        )}

        {/* FINISH SCREEN LAYER */}
        {gameState === 'FINISHED' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(8, 10, 13, 0.92)',
              backdropFilter: 'blur(10px)',
              color: 'var(--text-primary)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 35,
              padding: '24px',
              overflowY: 'auto',
              fontFamily: 'var(--font-ui)',
            }}
          >
            <div
              style={{
                width: '480px',
                maxWidth: '94vw',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-3)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-2)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h1
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '34px',
                    margin: 0,
                    color: 'var(--text-primary)',
                    textTransform: 'uppercase',
                    letterSpacing: '1px',
                  }}
                >
                  Lap Complete
                </h1>
                {bestLapInfo.isNewBest && (
                  <span
                    style={{
                      background: 'var(--accent)',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 'var(--radius)',
                      letterSpacing: '0.8px',
                    }}
                  >
                    NEW BEST
                  </span>
                )}
              </div>

              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {selectedBike.name} &middot; Kathmandu Ring Road
              </div>

              {/* Lap Time & Best Time */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', width: '100%' }}>
                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>Lap Time</span>
                  <span style={{ fontSize: '26px', color: 'var(--text-primary)', fontFamily: 'monospace', fontWeight: 700 }}>
                    {Math.floor(bestLapInfo.lapTime / 60)}:{(bestLapInfo.lapTime % 60).toFixed(2).padStart(5, '0')}
                  </span>
                </div>
                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>Best Time</span>
                  <span style={{ fontSize: '26px', color: 'var(--accent-hover)', fontFamily: 'monospace', fontWeight: 700 }}>
                    {bestLapInfo.bestTime != null
                      ? `${Math.floor(bestLapInfo.bestTime / 60)}:${(bestLapInfo.bestTime % 60).toFixed(2).padStart(5, '0')}`
                      : '--:--.--'}
                  </span>
                </div>
              </div>

              {/* Score, Coins & Top Speed */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', width: '100%' }}>
                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.03)', padding: '8px', borderRadius: 'var(--radius)' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'block' }}>SCORE</span>
                  <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{score}</span>
                </div>
                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.03)', padding: '8px', borderRadius: 'var(--radius)' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'block' }}>COINS</span>
                  <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{coinsCollected}</span>
                </div>
                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.03)', padding: '8px', borderRadius: 'var(--radius)' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'block' }}>TOP SPEED</span>
                  <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{finalStuntStats.topSpeedKmh} km/h</span>
                </div>
              </div>

              {/* Primary & Secondary Actions (No window.location.reload) */}
              <div style={{ display: 'flex', gap: '12px', width: '100%', marginTop: '4px' }}>
                <button
                  type="button"
                  className="garage-btn garage-btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => resetRaceAndGo('MENU')}
                >
                  Back to Garage
                </button>
                <button
                  type="button"
                  className="garage-btn garage-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => resetRaceAndGo('COUNTDOWN')}
                >
                  Restart
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
