import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Stylized Articulated 3D Motorcycle (ProceduralBike.jsx)
 * - Connected mechanical assemblies with zero floating parts
 * - Lathe-sculpted glossy clearcoat fuel tank (MeshPhysicalMaterial)
 * - Recessed warm-white LED headlight with chrome bezel ring
 * - Triple-clamp connected handlebars, grips, brake/clutch levers & mirrors
 * - Telescoping dual front forks, front fender, brake discs & calipers
 * - Tapered muffler with dark end cap, ribbed engine block & red coil-over shocks
 * - Shared geometries & materials for 60 FPS performance
 *
 * Orientation in bike local space:
 * - Forward = -Z, Backward = +Z, Up = +Y, Right = +X
 */

function SpokedWheel({
  radius = 0.36,
  width = 0.14,
  accentColor = '#e31c25',
  sharedGeos,
  sharedMats,
}) {
  const spokes = useMemo(() => {
    const arr = [];
    const count = 12;
    for (let i = 0; i < count; i++) {
      arr.push((i / count) * Math.PI * 2);
    }
    return arr;
  }, []);

  return (
    <group>
      {/* Rubber Tire Tread */}
      <mesh rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow material={sharedMats.tire}>
        <torusGeometry args={[radius - 0.065, 0.082, 16, 32]} />
      </mesh>

      {/* Tire Inner Sidewall Collar */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={sharedMats.sidewall}>
        <torusGeometry args={[radius - 0.105, 0.045, 10, 32]} />
      </mesh>

      {/* Brushed Alloy Rim */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={sharedMats.chrome}>
        <torusGeometry args={[radius - 0.138, 0.022, 10, 32]} />
      </mesh>

      {/* Accent Rim Pinstripe */}
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[radius - 0.122, 0.007, 6, 32]} />
        <meshStandardMaterial color={accentColor} roughness={0.28} metalness={0.4} />
      </mesh>

      {/* Center Aluminum Hub */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={sharedMats.alloy}>
        <cylinderGeometry args={[0.062, 0.062, width + 0.02, 16]} />
      </mesh>

      {/* Slotted Brake Disc Rotor */}
      <mesh position={[-width * 0.44, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={sharedMats.disc}>
        <cylinderGeometry args={[radius * 0.56, radius * 0.56, 0.012, 24]} />
      </mesh>

      {/* Wire Spokes (shared geometry & material) */}
      {spokes.map((angle, i) => (
        <mesh
          key={i}
          geometry={sharedGeos.spoke}
          material={sharedMats.chrome}
          position={[i % 2 === 0 ? 0.018 : -0.018, 0, 0]}
          rotation={[angle, 0, i % 2 === 0 ? 0.09 : -0.09]}
        />
      ))}
    </group>
  );
}

export default function ProceduralBike({
  bikeStateRef,
  accentColor = '#e31c25',
  brakeLightRef,
}) {
  const steeringForkRef = useRef();
  const frontSliderRef = useRef();
  const frontWheelRef = useRef();
  const rearWheelRef = useRef();
  const rearSpringRef = useRef();
  const rearSwingarmRef = useRef();

  const steerSmooth = useRef(0);

  // Shared geometries & materials to keep triangle count & draw calls low
  const { sharedGeos, sharedMats, tankGeo, mufflerGeo } = useMemo(() => {
    // 1. Sculpted Teardrop Fuel Tank via LatheGeometry
    const tankPts = [
      new THREE.Vector2(0.001, -0.28),
      new THREE.Vector2(0.11, -0.25),
      new THREE.Vector2(0.165, -0.14),
      new THREE.Vector2(0.185, 0.02),
      new THREE.Vector2(0.175, 0.16),
      new THREE.Vector2(0.135, 0.25),
      new THREE.Vector2(0.065, 0.30),
      new THREE.Vector2(0.001, 0.31),
    ];
    const tGeo = new THREE.LatheGeometry(tankPts, 20);
    tGeo.rotateX(Math.PI / 2); // Align along Z axis
    tGeo.scale(1.08, 0.92, 1.08);
    tGeo.computeVertexNormals();

    // 2. Tapered Megaphone Exhaust Muffler via LatheGeometry
    const mufPts = [
      new THREE.Vector2(0.026, -0.30),
      new THREE.Vector2(0.036, -0.18),
      new THREE.Vector2(0.050, 0.05),
      new THREE.Vector2(0.054, 0.24),
      new THREE.Vector2(0.042, 0.30),
      new THREE.Vector2(0.001, 0.30),
    ];
    const mGeo = new THREE.LatheGeometry(mufPts, 16);
    mGeo.rotateX(Math.PI / 2);
    mGeo.computeVertexNormals();

    const geos = {
      spoke: new THREE.CylinderGeometry(0.0038, 0.0038, 0.44, 4),
      shockCoil: new THREE.TorusGeometry(0.036, 0.0095, 6, 14),
    };

    const mats = {
      tire: new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.88, metalness: 0.04 }),
      sidewall: new THREE.MeshStandardMaterial({ color: '#212328', roughness: 0.78, metalness: 0.06 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d8dee6', metalness: 0.9, roughness: 0.18 }),
      alloy: new THREE.MeshStandardMaterial({ color: '#b4bcc6', metalness: 0.82, roughness: 0.26 }),
      disc: new THREE.MeshStandardMaterial({ color: '#8a919b', metalness: 0.88, roughness: 0.28 }),
      frame: new THREE.MeshStandardMaterial({ color: '#dce2e8', metalness: 0.5, roughness: 0.34 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: '#1a1c21', metalness: 0.65, roughness: 0.34 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.92, metalness: 0.04 }),
      seat: new THREE.MeshStandardMaterial({ color: '#181a1e', roughness: 0.85, metalness: 0.05 }),
      engine: new THREE.MeshStandardMaterial({ color: '#7a818b', metalness: 0.76, roughness: 0.34 }),
      fins: new THREE.MeshStandardMaterial({ color: '#4c525c', metalness: 0.72, roughness: 0.38 }),
      caliper: new THREE.MeshStandardMaterial({ color: '#c49a2c', metalness: 0.78, roughness: 0.28 }),
      shockRed: new THREE.MeshStandardMaterial({ color: '#d91e26', roughness: 0.32, metalness: 0.28 }),
    };

    return { sharedGeos: geos, sharedMats: mats, tankGeo: tGeo, mufflerGeo: mGeo };
  }, []);

  useFrame((_, delta) => {
    const state = bikeStateRef?.current || {};
    const speedMs = state.speedMs || 0;
    const steerInput = state.steerInput || 0;
    const frontComp = state.frontCompression || 0;
    const rearComp = state.rearCompression || 0;

    // 1. Wheel spin (omega = v / r)
    const wheelOmega = speedMs / 0.36;
    if (frontWheelRef.current) {
      frontWheelRef.current.rotation.x -= wheelOmega * delta;
    }
    if (rearWheelRef.current) {
      rearWheelRef.current.rotation.x -= wheelOmega * delta;
    }

    // 2. Front fork steering angle (smoothly follows steer input, damped at high speed)
    const speedDamp = Math.max(0.25, 1.0 - (state.speedRatio || 0) * 0.65);
    const targetSteer = -steerInput * 0.34 * speedDamp;
    steerSmooth.current = THREE.MathUtils.lerp(steerSmooth.current, targetSteer, Math.min(1, delta * 14));
    if (steeringForkRef.current) {
      steeringForkRef.current.rotation.y = steerSmooth.current;
    }

    // 3. Telescopic front fork compression
    if (frontSliderRef.current) {
      frontSliderRef.current.position.y = frontComp * 0.09;
    }

    // 4. Rear coil-over shock & swingarm compression
    if (rearSpringRef.current) {
      rearSpringRef.current.scale.y = Math.max(0.68, 1.0 - rearComp * 0.28);
    }
    if (rearSwingarmRef.current) {
      rearSwingarmRef.current.rotation.x = rearComp * 0.10;
    }
  });

  return (
    <group scale={1.32}>
      {/* ============================================================ */}
      {/* CHASSIS, TUBULAR FRAME, ENGINE, TANK & SEAT                  */}
      {/* ============================================================ */}

      {/* Steering Head Tube (connects spine & down tubes to fork) */}
      <mesh position={[0, 0.84, -0.45]} rotation={[-0.38, 0, 0]} castShadow material={sharedMats.darkMetal}>
        <cylinderGeometry args={[0.044, 0.046, 0.18, 12]} />
      </mesh>

      {/* Tubular Cradle Frame Rails */}
      {[-0.115, 0.115].map((x) => (
        <group key={`frame-${x}`}>
          {/* Front down-tube from steering head to engine cradle */}
          <mesh position={[x * 0.72, 0.57, -0.29]} rotation={[0.62, 0, 0]} castShadow material={sharedMats.frame}>
            <cylinderGeometry args={[0.022, 0.022, 0.58, 8]} />
          </mesh>
          {/* Lower engine cradle rail */}
          <mesh position={[x, 0.31, 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow material={sharedMats.frame}>
            <cylinderGeometry args={[0.022, 0.022, 0.44, 8]} />
          </mesh>
          {/* Seat subframe diagonal */}
          <mesh position={[x, 0.54, 0.34]} rotation={[-0.78, 0, 0]} castShadow material={sharedMats.frame}>
            <cylinderGeometry args={[0.020, 0.020, 0.54, 8]} />
          </mesh>
          {/* Upper tail support rail */}
          <mesh position={[x, 0.74, 0.40]} rotation={[Math.PI / 2, 0, 0]} castShadow material={sharedMats.darkMetal}>
            <cylinderGeometry args={[0.016, 0.016, 0.44, 8]} />
          </mesh>
        </group>
      ))}

      {/* Main Spine Backbone Tube */}
      <mesh position={[0, 0.79, -0.10]} rotation={[1.42, 0, 0]} castShadow material={sharedMats.darkMetal}>
        <cylinderGeometry args={[0.036, 0.036, 0.72, 10]} />
      </mesh>

      {/* Air-Cooled Ribbed Engine Block */}
      <group position={[0, 0.48, -0.05]}>
        {/* Crankcase */}
        <mesh position={[0, -0.10, 0.03]} castShadow material={sharedMats.engine}>
          <boxGeometry args={[0.25, 0.18, 0.28]} />
        </mesh>
        {/* Clutch & Magneto Side Covers */}
        {[-0.135, 0.135].map((cx) => (
          <mesh key={`cov-${cx}`} position={[cx, -0.10, 0.04]} rotation={[0, 0, Math.PI / 2]} material={sharedMats.alloy}>
            <cylinderGeometry args={[0.075, 0.075, 0.025, 14]} />
          </mesh>
        ))}
        {/* Cylinder Cooling Fins */}
        {[0, 0.032, 0.064, 0.096, 0.128].map((fy, idx) => (
          <mesh key={`fin-${idx}`} position={[0, 0.02 + fy, -0.02]} rotation={[-0.22, 0, 0]} castShadow material={sharedMats.fins}>
            <boxGeometry args={[0.23, 0.018, 0.21]} />
          </mesh>
        ))}
        {/* Cylinder Head */}
        <mesh position={[0, 0.17, -0.03]} rotation={[-0.22, 0, 0]} castShadow material={sharedMats.engine}>
          <boxGeometry args={[0.21, 0.06, 0.19]} />
        </mesh>
        {/* Side Airbox / Battery Panel */}
        <mesh position={[0, 0.15, 0.21]} castShadow>
          <boxGeometry args={[0.24, 0.20, 0.22]} />
          <meshPhysicalMaterial color={accentColor} roughness={0.22} metalness={0.25} clearcoat={0.85} clearcoatRoughness={0.12} />
        </mesh>
      </group>

      {/* Footpegs & Gear Shifter */}
      {[-0.19, 0.19].map((x) => (
        <group key={`peg-${x}`} position={[x, 0.30, 0.10]}>
          <mesh position={[x > 0 ? -0.04 : 0.04, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={sharedMats.alloy}>
            <cylinderGeometry args={[0.014, 0.014, 0.08, 8]} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={sharedMats.rubber}>
            <cylinderGeometry args={[0.021, 0.021, 0.11, 8]} />
          </mesh>
        </group>
      ))}
      <mesh position={[-0.17, 0.28, -0.01]} rotation={[Math.PI / 2, 0, 0]} material={sharedMats.chrome}>
        <cylinderGeometry args={[0.009, 0.009, 0.16, 6]} />
      </mesh>

      {/* Sculpted Glossy Clearcoat Fuel Tank (LatheGeometry + MeshPhysicalMaterial) */}
      <group position={[0, 0.87, -0.18]} rotation={[0.08, 0, 0]}>
        <mesh geometry={tankGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={accentColor}
            roughness={0.16}
            metalness={0.24}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
            reflectivity={0.9}
          />
        </mesh>
        {/* Flush Chrome Fuel Cap */}
        <mesh position={[0, 0.162, -0.03]} material={sharedMats.chrome}>
          <cylinderGeometry args={[0.042, 0.044, 0.018, 16]} />
        </mesh>
        {/* Dark Knee Grip Pads on Tank Sides */}
        {[-0.168, 0.168].map((kx) => (
          <mesh key={`kpad-${kx}`} position={[kx, -0.02, 0.06]} rotation={[0, kx > 0 ? 0.18 : -0.18, 0]} material={sharedMats.rubber}>
            <boxGeometry args={[0.02, 0.08, 0.18]} />
          </mesh>
        ))}
      </group>

      {/* Contoured Rider Saddle Seat (tucks cleanly against rear of tank) */}
      <mesh position={[0, 0.77, 0.22]} rotation={[-0.04, 0, 0]} scale={[1.0, 0.52, 1.78]} castShadow receiveShadow material={sharedMats.seat}>
        <capsuleGeometry args={[0.135, 0.22, 8, 16]} />
      </mesh>

      {/* Rear Tail Cowl, Mudguard & License Plate */}
      <mesh position={[0, 0.80, 0.56]} rotation={[-0.08, 0, 0]} castShadow>
        <boxGeometry args={[0.23, 0.10, 0.22]} />
        <meshPhysicalMaterial color={accentColor} roughness={0.2} metalness={0.25} clearcoat={0.9} clearcoatRoughness={0.1} />
      </mesh>
      <mesh position={[0, 0.67, 0.68]} rotation={[-0.35, 0, 0]} material={sharedMats.darkMetal}>
        <boxGeometry args={[0.09, 0.16, 0.02]} />
      </mesh>
      <mesh position={[0, 0.65, 0.70]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[0.17, 0.09, 0.014]} />
        <meshStandardMaterial color="#f0f2f5" roughness={0.45} />
      </mesh>

      {/* LED Tail / Brake Light */}
      <mesh ref={brakeLightRef} position={[0, 0.79, 0.68]}>
        <boxGeometry args={[0.15, 0.055, 0.03]} />
        <meshStandardMaterial
          color="#ff0000"
          emissive="#ff1a1a"
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>

      {/* Tapered Chrome Exhaust Header + Muffler + Dark End Cap + Frame Hanger */}
      <group>
        {/* Header Pipe from cylinder exhaust port */}
        <mesh position={[0.145, 0.38, -0.14]} rotation={[0.92, 0, 0]} castShadow material={sharedMats.chrome}>
          <cylinderGeometry args={[0.022, 0.022, 0.42, 10]} />
        </mesh>
        <mesh position={[0.175, 0.30, 0.08]} rotation={[1.48, 0, 0]} castShadow material={sharedMats.chrome}>
          <cylinderGeometry args={[0.024, 0.022, 0.22, 10]} />
        </mesh>
        {/* Tapered Muffler Body */}
        <group position={[0.20, 0.35, 0.42]} rotation={[-0.14, 0, 0]}>
          <mesh geometry={mufflerGeo} castShadow material={sharedMats.chrome} />
          {/* Dark End Cap */}
          <mesh position={[0, 0, 0.305]} rotation={[Math.PI / 2, 0, 0]} material={sharedMats.darkMetal}>
            <cylinderGeometry args={[0.032, 0.042, 0.04, 14]} />
          </mesh>
          {/* Muffler Hanger Bracket connecting up to subframe */}
          <mesh position={[-0.03, 0.18, 0.04]} rotation={[0, 0, 0.25]} material={sharedMats.darkMetal}>
            <boxGeometry args={[0.02, 0.34, 0.035]} />
          </mesh>
        </group>
      </group>

      {/* ============================================================ */}
      {/* REAR SWINGARM, COIL-OVER SHOCK & REAR WHEEL                  */}
      {/* ============================================================ */}
      <group ref={rearSwingarmRef} position={[0, 0.36, 0.14]}>
        {/* Swingarm Forks */}
        {[-0.115, 0.115].map((x) => (
          <mesh key={`swing-${x}`} position={[x, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]} castShadow material={sharedMats.alloy}>
            <boxGeometry args={[0.034, 0.56, 0.044]} />
          </mesh>
        ))}

        {/* Rear Brake Caliper mounted on swingarm */}
        <mesh position={[-0.085, 0.06, 0.44]} material={sharedMats.caliper}>
          <boxGeometry args={[0.042, 0.075, 0.085]} />
        </mesh>

        {/* Rear Fender */}
        <mesh position={[0, 0.19, 0.45]} rotation={[-0.45, 0, 0]}>
          <cylinderGeometry args={[0.37, 0.37, 0.17, 16, 1, true, -0.7, 1.4]} />
          <meshPhysicalMaterial color={accentColor} roughness={0.22} clearcoat={0.8} side={THREE.DoubleSide} />
        </mesh>

        {/* Dual Red Coil-Over Rear Shock Absorbers */}
        {[-0.135, 0.135].map((x) => (
          <group key={`shock-${x}`} position={[x, 0.23, 0.37]} rotation={[0.24, 0, 0]}>
            <mesh material={sharedMats.darkMetal}>
              <cylinderGeometry args={[0.015, 0.015, 0.44, 8]} />
            </mesh>
            <group ref={x < 0 ? rearSpringRef : undefined}>
              {[-0.12, -0.06, 0, 0.06, 0.12].map((sy, idx) => (
                <mesh
                  key={idx}
                  geometry={sharedGeos.shockCoil}
                  material={sharedMats.shockRed}
                  position={[0, sy, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                />
              ))}
            </group>
          </group>
        ))}

        {/* Spinning Rear Wheel */}
        <group ref={rearWheelRef} position={[0, 0, 0.52]}>
          <SpokedWheel
            radius={0.36}
            width={0.16}
            accentColor={accentColor}
            sharedGeos={sharedGeos}
            sharedMats={sharedMats}
          />
        </group>
      </group>

      {/* ============================================================ */}
      {/* ARTICULATED FRONT STEERING FORK, HANDLEBARS & FRONT WHEEL    */}
      {/* ============================================================ */}
      <group ref={steeringForkRef} position={[0, 0.88, -0.48]} rotation={[-0.38, 0, 0]}>
        {/* Upper & Lower Triple Clamps */}
        <mesh position={[0, 0.055, 0]} castShadow material={sharedMats.darkMetal}>
          <boxGeometry args={[0.23, 0.032, 0.085]} />
        </mesh>
        <mesh position={[0, -0.10, 0]} castShadow material={sharedMats.darkMetal}>
          <boxGeometry args={[0.23, 0.032, 0.085]} />
        </mesh>

        {/* Slim Upper Fork Stanchions */}
        {[-0.095, 0.095].map((x) => (
          <mesh key={`ufork-${x}`} position={[x, -0.18, 0]} castShadow material={sharedMats.darkMetal}>
            <cylinderGeometry args={[0.021, 0.021, 0.48, 10]} />
          </mesh>
        ))}

        {/* Sculpted Headlight Housing + Warm-White Emissive Lens + Chrome Bezel Ring */}
        <group position={[0, -0.03, -0.095]} rotation={[0.38, 0, 0]}>
          {/* Mounting ears connecting headlight to fork tubes */}
          {[-0.095, 0.095].map((hx) => (
            <mesh key={`hl-ear-${hx}`} position={[hx * 0.85, 0, 0.04]} material={sharedMats.darkMetal}>
              <boxGeometry args={[0.015, 0.03, 0.08]} />
            </mesh>
          ))}
          {/* Curved Shell Bucket */}
          <mesh position={[0, 0, 0.02]} scale={[1, 1, 1.15]} castShadow material={sharedMats.darkMetal}>
            <sphereGeometry args={[0.105, 18, 14]} />
          </mesh>
          {/* Thin Chrome Bezel Ring */}
          <mesh position={[0, 0, -0.072]} material={sharedMats.chrome}>
            <torusGeometry args={[0.096, 0.011, 10, 24]} />
          </mesh>
          {/* Slightly Emissive Warm-White Curved Lens */}
          <mesh position={[0, 0, -0.068]} scale={[1, 1, 0.35]}>
            <sphereGeometry args={[0.090, 16, 12]} />
            <meshStandardMaterial
              color="#fff6e0"
              emissive="#ffe9b8"
              emissiveIntensity={0.95}
              roughness={0.12}
              metalness={0.1}
            />
          </mesh>
        </group>

        {/* Connected Handlebar Assembly (Risers -> Bar -> Grips -> Levers -> Mirrors -> Dash) */}
        <group position={[0, 0.09, 0.0]} rotation={[0.38, 0, 0]}>
          {/* Handlebar Risers firmly bolted onto Upper Triple Clamp */}
          {[-0.055, 0.055].map((rx) => (
            <mesh key={`riser-${rx}`} position={[rx, -0.015, 0]} material={sharedMats.alloy}>
              <cylinderGeometry args={[0.014, 0.016, 0.055, 8]} />
            </mesh>
          ))}

          {/* Main Continuous Chrome Handlebar */}
          <mesh position={[0, 0.015, 0]} rotation={[0, 0, Math.PI / 2]} castShadow material={sharedMats.chrome}>
            <cylinderGeometry args={[0.013, 0.013, 0.58, 10]} />
          </mesh>

          {/* Rubber Hand Grips */}
          {[-0.24, 0.24].map((gx) => (
            <mesh key={`grip-${gx}`} position={[gx, 0.015, 0]} rotation={[0, 0, Math.PI / 2]} material={sharedMats.rubber}>
              <cylinderGeometry args={[0.020, 0.020, 0.13, 10]} />
            </mesh>
          ))}

          {/* Brake (Right) & Clutch (Left) Levers attached to bar perches */}
          {[-0.175, 0.175].map((lx) => (
            <group key={`lever-${lx}`} position={[lx, 0.015, -0.025]}>
              <mesh position={[0, 0, 0.02]} material={sharedMats.darkMetal}>
                <boxGeometry args={[0.028, 0.024, 0.032]} />
              </mesh>
              <mesh
                position={[lx > 0 ? 0.055 : -0.055, -0.004, -0.012]}
                rotation={[0, lx > 0 ? -0.22 : 0.22, 0]}
                material={sharedMats.alloy}
              >
                <boxGeometry args={[0.11, 0.009, 0.015]} />
              </mesh>
            </group>
          ))}

          {/* Mirrors attached directly to handlebar perches (no floating gaps) */}
          {[-0.175, 0.175].map((mx) => (
            <group key={`mir-${mx}`} position={[mx, 0.025, 0]}>
              <mesh
                position={[mx > 0 ? 0.028 : -0.028, 0.075, 0]}
                rotation={[0, 0, mx > 0 ? -0.32 : 0.32]}
                material={sharedMats.chrome}
              >
                <cylinderGeometry args={[0.0055, 0.0055, 0.16, 6]} />
              </mesh>
              <mesh
                position={[mx > 0 ? 0.055 : -0.055, 0.15, 0.006]}
                rotation={[0.12, mx > 0 ? -0.15 : 0.15, 0]}
                material={sharedMats.darkMetal}
              >
                <cylinderGeometry args={[0.044, 0.044, 0.018, 14]} />
              </mesh>
            </group>
          ))}

          {/* Digital Speedometer Pod mounted cleanly on Upper Triple Clamp */}
          <group position={[0, 0.035, -0.045]} rotation={[-0.45, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={sharedMats.darkMetal}>
              <cylinderGeometry args={[0.062, 0.058, 0.032, 16]} />
            </mesh>
            <mesh position={[0, 0, 0.017]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.050, 0.050, 0.005, 16]} />
              <meshStandardMaterial color="#0b1828" emissive="#0088ee" emissiveIntensity={0.55} />
            </mesh>
          </group>
        </group>

        {/* Telescoping Lower Fork Sliders + Front Fender + Brake Caliper + Front Wheel */}
        <group ref={frontSliderRef} position={[0, 0, 0]}>
          {[-0.095, 0.095].map((x) => (
            <mesh key={`lfork-${x}`} position={[x, -0.41, 0]} castShadow material={sharedMats.chrome}>
              <cylinderGeometry args={[0.025, 0.024, 0.36, 10]} />
            </mesh>
          ))}

          {/* Front Brake Caliper mounted to left fork slider */}
          <mesh position={[-0.08, -0.44, 0.06]} material={sharedMats.caliper}>
            <boxGeometry args={[0.042, 0.075, 0.085]} />
          </mesh>

          {/* Sculpted Front Fender hugging front wheel */}
          <mesh position={[0, -0.56, 0]} rotation={[0.38, 0, 0]}>
            <cylinderGeometry args={[0.385, 0.385, 0.145, 18, 1, true, -0.45, 0.95]} />
            <meshPhysicalMaterial color={accentColor} roughness={0.2} clearcoat={0.85} side={THREE.DoubleSide} />
          </mesh>

          {/* Spinning Front Wheel */}
          <group ref={frontWheelRef} position={[0, -0.56, 0]} rotation={[0.38, 0, 0]}>
            <SpokedWheel
              radius={0.36}
              width={0.13}
              accentColor={accentColor}
              sharedGeos={sharedGeos}
              sharedMats={sharedMats}
            />
          </group>
        </group>
      </group>
    </group>
  );
}
