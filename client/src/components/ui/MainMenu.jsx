import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { BAJAJ_BIKES } from '../../utils/bikeConfig';
import { CHECKPOINTS } from '../../utils/trackPath';
import { engineAudio } from '../../utils/store';
import ProceduralBike from '../game/ProceduralBike';

/* ------------------------------------------------------------------ */
/*  Subtle Circular Floor Glow Texture (No External Assets)           */
/* ------------------------------------------------------------------ */

function createFloorGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0, 102, 204, 0.22)');
  grad.addColorStop(0.45, 'rgba(30, 60, 100, 0.10)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  3D Studio Showcase Stage (Front-Left Hero Framing + OrbitControls)*/
/* ------------------------------------------------------------------ */

function StudioBikeModel({ bikeId, accentColor, reducedMotion }) {
  const groupRef = useRef();
  const targetYawRef = useRef(0);
  const currentYawRef = useRef(0);
  const prevBikeIdRef = useRef(bikeId);

  const previewStateRef = useRef({
    speedMs: 0,
    speedRatio: 0,
    steerInput: 0.14,
    frontCompression: 0.12,
    rearCompression: 0.15,
  });

  useEffect(() => {
    if (prevBikeIdRef.current !== bikeId) {
      prevBikeIdRef.current = bikeId;
      // Subtle showcase turn transition when switching bikes
      if (!reducedMotion) {
        targetYawRef.current += 0.35;
      }
    }
  }, [bikeId, reducedMotion]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    currentYawRef.current = THREE.MathUtils.lerp(
      currentYawRef.current,
      targetYawRef.current,
      Math.min(1, delta * 5.5)
    );
    groupRef.current.rotation.y = currentYawRef.current;
  });

  return (
    <group ref={groupRef} position={[0, -0.78, 0]}>
      <ProceduralBike bikeStateRef={previewStateRef} accentColor={accentColor} />
    </group>
  );
}

function StudioShowroomCanvas({ bikeId, accentColor, reducedMotion }) {
  const [isDragging, setIsDragging] = useState(false);
  const controlsRef = useRef();
  const floorGlowTex = useMemo(() => createFloorGlowTexture(), []);

  // Smoothly reset camera polar/azimuth slightly when switching bikes
  useEffect(() => {
    if (!controlsRef.current || reducedMotion) return;
    controlsRef.current.update();
  }, [bikeId, reducedMotion]);

  return (
    <div
      className={`garage-canvas-layer ${isDragging ? 'is-dragging' : ''}`}
      aria-label="Interactive 3D motorcycle preview. Drag to rotate."
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [-2.35, 0.58, -2.65], fov: 35, near: 0.1, far: 50 }}
        gl={{
          antialias: true,
          alpha: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        {/* Three-Point Studio Lighting */}
        {/* 1. Soft Key Light (Front-Left) */}
        <directionalLight
          position={[-4, 5, -4]}
          intensity={1.35}
          color="#fff9f0"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        {/* 2. Strong Cool Rim Light (Behind-Right) */}
        <directionalLight position={[4.5, 3.0, 4.5]} intensity={2.2} color="#8bb8ff" />
        {/* 3. Low-Intensity Fill Light */}
        <directionalLight position={[3.5, 1.8, -2.5]} intensity={0.4} color="#c9d6e6" />
        <ambientLight intensity={0.22} />

        {/* Low-Intensity Studio Environment Reflections */}
        <Environment preset="studio" environmentIntensity={0.35} />

        {/* Centered Hero Bike */}
        <StudioBikeModel bikeId={bikeId} accentColor={accentColor} reducedMotion={reducedMotion} />

        {/* Damped OrbitControls (auto-rotate pauses while dragging, no zoom/pan, never goes under floor) */}
        <OrbitControls
          ref={controlsRef}
          target={[0, -0.02, 0]}
          enableDamping
          dampingFactor={0.06}
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI * 0.24}
          maxPolarAngle={Math.PI * 0.47}
          autoRotate={!reducedMotion && !isDragging}
          autoRotateSpeed={0.9}
          onStart={() => setIsDragging(true)}
          onEnd={() => setIsDragging(false)}
        />

        {/* Soft Contact Shadows + Subtle Circular Floor Glow */}
        <ContactShadows
          position={[0, -0.77, 0]}
          opacity={0.68}
          scale={5.5}
          blur={2.2}
          far={2.0}
          color="#000000"
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.778, 0]}>
          <planeGeometry args={[4.4, 4.4]} />
          <meshBasicMaterial map={floorGlowTex} transparent depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]} receiveShadow>
          <circleGeometry args={[3.4, 64]} />
          <meshStandardMaterial color="#0f1217" roughness={0.72} metalness={0.22} />
        </mesh>
      </Canvas>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Minimal Line Icons (No Emoji)                                     */
/* ------------------------------------------------------------------ */

function BrandMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
      <path d="M9 8h4.5a2 2 0 0 1 0 4H9V8zm0 4h5a2 2 0 0 1 0 4H9v-4z" />
    </svg>
  );
}

function ChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Start / Garage Screen                                        */
/* ------------------------------------------------------------------ */

export default function MainMenu({ selectedBike, setSelectedBike, onStartRace }) {
  const [activeTab, setActiveTab] = useState('garage'); // 'garage' | 'track' | 'settings'
  const [isAudioReady, setIsAudioReady] = useState(false);
  const [fps, setFps] = useState(60);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // Listen to prefers-reduced-motion changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Lightweight FPS monitor for Settings panel
  useEffect(() => {
    if (activeTab !== 'settings') return;
    let frames = 0;
    let last = performance.now();
    let rafId;
    const tick = () => {
      frames++;
      const now = performance.now();
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeTab]);

  const handleStart = useCallback(() => {
    engineAudio.init();
    if (onStartRace) onStartRace();
  }, [onStartRace]);

  const selectBikeByOffset = useCallback(
    (offset) => {
      const idx = BAJAJ_BIKES.findIndex((b) => b.id === selectedBike.id);
      const nextIdx = (idx + offset + BAJAJ_BIKES.length) % BAJAJ_BIKES.length;
      setSelectedBike(BAJAJ_BIKES[nextIdx]);
      if (isAudioReady) {
        engineAudio.updatePitch(0.6, true, false);
        setTimeout(() => engineAudio.updatePitch(0.2, false, false), 350);
      }
    },
    [selectedBike.id, setSelectedBike, isAudioReady]
  );

  // Keyboard navigation: Left/Right arrows switch bike, Enter starts race
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectBikeByOffset(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectBikeByOffset(1);
      } else if (e.key === 'Enter') {
        const tag = document.activeElement?.tagName;
        if (tag !== 'BUTTON' && tag !== 'A') {
          e.preventDefault();
          handleStart();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectBikeByOffset, handleStart]);

  const handleRevEngine = () => {
    engineAudio.init();
    setIsAudioReady(true);
    engineAudio.updatePitch(0.85, true, false);
    setTimeout(() => {
      engineAudio.updatePitch(0.2, false, false);
    }, 600);
  };

  const handleTestHorn = () => {
    engineAudio.init();
    setIsAudioReady(true);
    engineAudio.playHorn();
  };

  return (
    <div className="garage-root">
      {/* 1. 3D STUDIO BIKE SHOWCASE */}
      <StudioShowroomCanvas
        bikeId={selectedBike.id}
        accentColor={selectedBike.color}
        reducedMotion={reducedMotion}
      />

      {/* Faint Screen-Corner Vignette */}
      <div className="garage-vignette" aria-hidden="true" />

      {/* 2. FOREGROUND UI LAYER */}
      <div className="garage-ui-layer">
        {/* TOP HEADER: Small Logo + Title (Left), 3 Nav Items (Right) */}
        <header className="garage-header">
          <div className="garage-brand">
            <div className="garage-logo">
              <BrandMark />
            </div>
            <div>
              <h1 className="garage-title">Bajaj Dashain Racing</h1>
              <div className="garage-subtitle">Kathmandu Ring Road</div>
            </div>
          </div>

          <nav className="garage-nav" aria-label="Menu sections">
            {[
              { id: 'garage', label: 'Garage' },
              { id: 'track', label: 'Track' },
              { id: 'settings', label: 'Settings' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`garage-btn garage-tab ${activeTab === tab.id ? 'is-active' : ''}`}
                aria-pressed={activeTab === tab.id}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </header>

        {/* MIDDLE CONTENT: Left Info Block (Garage) OR Secondary Tab Panel */}
        <main className="garage-middle">
          {activeTab === 'garage' && (
            <section className="garage-info-block" aria-label="Selected motorcycle specifications">
              <div>
                <h2 className="garage-bike-name">{selectedBike.name}</h2>
                <div className="garage-bike-meta">
                  {selectedBike.nepali} &middot; {selectedBike.badge}
                </div>
              </div>

              <div className="garage-stats">
                {[
                  { label: 'Speed', value: selectedBike.stats.speed },
                  { label: 'Acceleration', value: selectedBike.stats.accel },
                  { label: 'Handling', value: selectedBike.stats.handling },
                ].map((stat) => (
                  <div key={stat.label} className="garage-stat-row">
                    <div className="garage-stat-label">
                      <span>{stat.label}</span>
                      <span className="garage-stat-value">{stat.value}</span>
                    </div>
                    <div className="garage-stat-track">
                      <div className="garage-stat-fill" style={{ width: `${stat.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'track' && (
            <section className="garage-panel" aria-label="Kathmandu Ring Road Track">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 className="garage-bike-name" style={{ fontSize: '22px' }}>Ring Road Circuit</h2>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>12 Sectors</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {CHECKPOINTS.map((cp, i) => (
                  <div
                    key={cp.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)',
                      background: 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {i + 1}. {cp.name}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                      {cp.nepali}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="garage-panel" aria-label="Audio, Controls and Performance">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="garage-bike-name" style={{ fontSize: '22px' }}>Settings</h2>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    padding: '4px 10px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {fps} FPS
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={handleRevEngine} className="garage-btn garage-btn-secondary">
                  Rev Engine
                </button>
                <button type="button" onClick={handleTestHorn} className="garage-btn garage-btn-secondary">
                  Test Horn
                </button>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Controls
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                  <div style={{ color: 'var(--text-secondary)' }}>Throttle / Brake</div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>W / S or Up / Down</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Steer</div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>A / D or Left / Right</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Wheelie</div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Space or Shift</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Horn / Camera</div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>H / C</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Physics Tuner</div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>F1 or ~</div>
                </div>
              </div>
            </section>
          )}
        </main>

        {/* BOTTOM BAR: Compact Bike Selector Chips + Arrows (Left) & Primary START RACE (Right) */}
        <footer className="garage-footer">
          <div className="garage-selector" role="group" aria-label="Select motorcycle">
            <button
              type="button"
              className="garage-btn garage-btn-ghost"
              style={{ padding: '6px 8px' }}
              onClick={() => selectBikeByOffset(-1)}
              aria-label="Previous motorcycle"
            >
              <ChevronLeft />
            </button>

            {BAJAJ_BIKES.map((bike) => {
              const isSelected = selectedBike.id === bike.id;
              return (
                <button
                  key={bike.id}
                  type="button"
                  onClick={() => {
                    setSelectedBike(bike);
                    if (isAudioReady) {
                      engineAudio.updatePitch(0.6, true, false);
                      setTimeout(() => engineAudio.updatePitch(0.2, false, false), 350);
                    }
                  }}
                  className={`garage-chip ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                >
                  <span className="garage-swatch" style={{ backgroundColor: bike.color }} />
                  <span>{bike.name.replace('Bajaj ', '')}</span>
                </button>
              );
            })}

            <button
              type="button"
              className="garage-btn garage-btn-ghost"
              style={{ padding: '6px 8px' }}
              onClick={() => selectBikeByOffset(1)}
              aria-label="Next motorcycle"
            >
              <ChevronRight />
            </button>
          </div>

          <button type="button" onClick={handleStart} className="garage-btn garage-btn-primary">
            Start Race
          </button>
        </footer>
      </div>
    </div>
  );
}
