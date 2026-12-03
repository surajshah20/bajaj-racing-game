import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Stylized Articulated 3D Motorcycle
 * Built with separate mechanical sub-assemblies so every part reacts to physics:
 * - Spinning front & rear spoked wheels (angular velocity = speed / radius)
 * - Articulated front steering fork, handlebars, mirrors, headlight & dash
 * - Telescoping front fork sliders & compressing red coil-over rear shock
 * - Ribbed engine block, sculpted fuel tank, tubular frame, exhaust & LED taillight
 *
 * Orientation convention in bike local space (matching PlayerBike/Rider):
 * - Forward = -Z, Backward = +Z, Up = +Y, Right = +X
 */

function SpokedWheel({ radius = 0.36, width = 0.14, accentColor = '#e31c25' }) {
  const spokes = useMemo(() => {
    const arr = [];
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      arr.push(angle);
    }
    return arr;
  }, []);

  return (
    <group>
      {/* Rubber Tire */}
      <mesh rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
        <torusGeometry args={[radius - 0.06, 0.085, 14, 28]} />
        <meshStandardMaterial color="#18191c" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Brushed Alloy Rim */}
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[radius - 0.135, 0.022, 10, 28]} />
        <meshStandardMaterial color="#cfd5dd" metalness={0.85} roughness={0.22} />
      </mesh>

      {/* Accent Rim Stripe */}
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[radius - 0.118, 0.008, 6, 28]} />
        <meshStandardMaterial color={accentColor} roughness={0.3} metalness={0.4} />
      </mesh>

      {/* Center Aluminum Hub */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.065, 0.065, width + 0.02, 14]} />
        <meshStandardMaterial color="#bfc6cf" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Brake Disc Rotor */}
      <mesh position={[-width * 0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.56, radius * 0.56, 0.012, 20]} />
        <meshStandardMaterial color="#8c939c" metalness={0.9} roughness={0.3} />
      </mesh>

      {/* Wire Spokes */}
      {spokes.map((angle, i) => (
        <mesh
          key={i}
          position={[i % 2 === 0 ? 0.018 : -0.018, 0, 0]}
          rotation={[angle, 0, (i % 2 === 0 ? 0.1 : -0.1)]}
        >
          <cylinderGeometry args={[0.004, 0.004, (radius - 0.14) * 2, 4]} />
          <meshStandardMaterial color="#d8dde4" metalness={0.9} roughness={0.2} />
        </mesh>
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

    // 3. Telescopic front fork compression (slides up along fork rake)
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

      {/* Lower Cradle Frame Rails (White/Silver tubular steel) */}
      {[-0.12, 0.12].map((x) => (
        <group key={`frame-${x}`}>
          {/* Down tube */}
          <mesh position={[x, 0.56, -0.32]} rotation={[0.58, 0, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.62, 8]} />
            <meshStandardMaterial color="#e8ecf0" metalness={0.45} roughness={0.35} />
          </mesh>
          {/* Lower cradle */}
          <mesh position={[x, 0.31, 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.44, 8]} />
            <meshStandardMaterial color="#e8ecf0" metalness={0.45} roughness={0.35} />
          </mesh>
          {/* Rear subframe up-tube */}
          <mesh position={[x, 0.54, 0.36]} rotation={[-0.78, 0, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.56, 8]} />
            <meshStandardMaterial color="#e8ecf0" metalness={0.45} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Spine Backbone Tube */}
      <mesh position={[0, 0.80, -0.06]} rotation={[1.25, 0, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.035, 0.66, 8]} />
        <meshStandardMaterial color="#2a2d34" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* Air-Cooled Ribbed Engine Block */}
      <group position={[0, 0.49, -0.05]}>
        {/* Crankcase */}
        <mesh position={[0, -0.10, 0.04]} castShadow>
          <boxGeometry args={[0.26, 0.18, 0.28]} />
          <meshStandardMaterial color="#8f96a0" metalness={0.75} roughness={0.35} />
        </mesh>
        {/* Cylinder Cooling Fins */}
        {[0, 0.032, 0.064, 0.096, 0.128].map((fy, idx) => (
          <mesh key={`fin-${idx}`} position={[0, 0.02 + fy, -0.02]} rotation={[-0.22, 0, 0]} castShadow>
            <boxGeometry args={[0.24, 0.018, 0.22]} />
            <meshStandardMaterial color="#585e68" metalness={0.7} roughness={0.4} />
          </mesh>
        ))}
        {/* Side Battery / Airbox Cover */}
        <mesh position={[0, 0.16, 0.22]} castShadow>
          <boxGeometry args={[0.26, 0.22, 0.24]} />
          <meshStandardMaterial color={accentColor} roughness={0.3} metalness={0.25} />
        </mesh>
      </group>

      {/* Footpegs & Gear Shifter */}
      {[-0.20, 0.20].map((x) => (
        <mesh key={`peg-${x}`} position={[x, 0.30, 0.10]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.14, 8]} />
          <meshStandardMaterial color="#18191c" roughness={0.8} />
        </mesh>
      ))}
      {/* Left-side Gear Shifter Lever */}
      <mesh position={[-0.17, 0.28, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.16, 6]} />
        <meshStandardMaterial color="#cfd5dd" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* Sculpted Fuel Tank */}
      <group position={[0, 0.87, -0.22]}>
        <mesh rotation={[0.14, 0, 0]} scale={[1.05, 0.78, 1.38]} castShadow receiveShadow>
          <sphereGeometry args={[0.20, 20, 16]} />
          <meshStandardMaterial color={accentColor} roughness={0.22} metalness={0.35} />
        </mesh>
        {/* Chrome Fuel Cap */}
        <mesh position={[0, 0.15, -0.04]}>
          <cylinderGeometry args={[0.042, 0.042, 0.02, 12]} />
          <meshStandardMaterial color="#d9dfe6" metalness={0.9} roughness={0.18} />
        </mesh>
      </group>

      {/* Contoured Rider Saddle Seat */}
      <mesh position={[0, 0.78, 0.22]} rotation={[-0.04, 0, 0]} scale={[1.0, 0.55, 1.75]} castShadow receiveShadow>
        <capsuleGeometry args={[0.14, 0.22, 8, 14]} />
        <meshStandardMaterial color="#191b1f" roughness={0.85} />
      </mesh>

      {/* Rear Tail Cowl & License Plate */}
      <mesh position={[0, 0.82, 0.58]} castShadow>
        <boxGeometry args={[0.24, 0.11, 0.22]} />
        <meshStandardMaterial color={accentColor} roughness={0.3} metalness={0.25} />
      </mesh>
      {/* License Plate */}
      <mesh position={[0, 0.67, 0.70]} rotation={[-0.25, 0, 0]}>
        <boxGeometry args={[0.18, 0.10, 0.016]} />
        <meshStandardMaterial color="#f5f5f5" roughness={0.4} />
      </mesh>

      {/* LED Tail / Brake Light */}
      <mesh ref={brakeLightRef} position={[0, 0.80, 0.70]}>
        <boxGeometry args={[0.16, 0.06, 0.03]} />
        <meshStandardMaterial
          color="#ff0000"
          emissive="#ff1111"
          emissiveIntensity={0.8}
          roughness={0.2}
        />
      </mesh>

      {/* Chrome Exhaust Header & Muffler (Right Side, matches ExhaustParticles) */}
      <group>
        <mesh position={[0.16, 0.34, -0.08]} rotation={[1.25, 0, 0]} castShadow>
          <cylinderGeometry args={[0.024, 0.024, 0.45, 8]} />
          <meshStandardMaterial color="#cfd5dd" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0.21, 0.33, 0.42]} rotation={[1.48, 0, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.040, 0.62, 12]} />
          <meshStandardMaterial color="#e2e6ec" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* ============================================================ */}
      {/* REAR SWINGARM, COIL-OVER SHOCK & REAR WHEEL                  */}
      {/* ============================================================ */}
      <group ref={rearSwingarmRef} position={[0, 0.36, 0.14]}>
        {/* Swingarm Fork */}
        {[-0.12, 0.12].map((x) => (
          <mesh key={`swing-${x}`} position={[x, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <boxGeometry args={[0.035, 0.56, 0.045]} />
            <meshStandardMaterial color="#cfd5dd" metalness={0.75} roughness={0.3} />
          </mesh>
        ))}

        {/* Rear Fender */}
        <mesh position={[0, 0.18, 0.44]} rotation={[-0.45, 0, 0]}>
          <cylinderGeometry args={[0.38, 0.38, 0.18, 14, 1, true, -0.7, 1.4]} />
          <meshStandardMaterial color={accentColor} roughness={0.3} side={THREE.DoubleSide} />
        </mesh>

        {/* Dual Red Coil-Over Rear Shock Absorbers */}
        {[-0.14, 0.14].map((x) => (
          <group key={`shock-${x}`} position={[x, 0.24, 0.38]} rotation={[0.24, 0, 0]}>
            {/* Damper Piston */}
            <mesh>
              <cylinderGeometry args={[0.016, 0.016, 0.44, 8]} />
              <meshStandardMaterial color="#22252a" metalness={0.8} roughness={0.25} />
            </mesh>
            {/* Red Coil Spring (compresses dynamically) */}
            <group ref={x < 0 ? rearSpringRef : undefined}>
              {[-0.12, -0.06, 0, 0.06, 0.12].map((sy, idx) => (
                <mesh key={idx} position={[0, sy, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.038, 0.010, 6, 12]} />
                  <meshStandardMaterial color="#e31c25" roughness={0.3} metalness={0.3} />
                </mesh>
              ))}
            </group>
          </group>
        ))}

        {/* Spinning Rear Wheel */}
        <group ref={rearWheelRef} position={[0, 0, 0.52]}>
          <SpokedWheel radius={0.36} width={0.16} accentColor={accentColor} />
        </group>
      </group>

      {/* ============================================================ */}
      {/* ARTICULATED FRONT STEERING FORK, HANDLEBARS & FRONT WHEEL    */}
      {/* ============================================================ */}
      <group ref={steeringForkRef} position={[0, 0.88, -0.48]} rotation={[-0.38, 0, 0]}>
        {/* Triple Clamp / Steering Stem */}
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[0.24, 0.04, 0.08]} />
          <meshStandardMaterial color="#202329" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Upper Fork Stanchions */}
        {[-0.10, 0.10].map((x) => (
          <mesh key={`ufork-${x}`} position={[x, -0.22, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.48, 10]} />
            <meshStandardMaterial color="#181a1f" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}

        {/* Round Retro-Sport Headlight */}
        <group position={[0, -0.10, -0.10]} rotation={[0.38, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.115, 0.095, 0.14, 16]} />
            <meshStandardMaterial color="#181a1f" roughness={0.3} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0, -0.072]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.10, 0.10, 0.015, 16]} />
            <meshStandardMaterial color="#ffffff" emissive="#fff7dd" emissiveIntensity={2.8} />
          </mesh>
        </group>

        {/* Handlebars, Grips, Mirrors & Digital Speedo Cluster */}
        <group position={[0, 0.12, 0.02]} rotation={[0.38, 0, 0]}>
          {/* Chrome Handlebar */}
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.62, 8]} />
            <meshStandardMaterial color="#d8dde4" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* Rubber Grips */}
          {[-0.27, 0.27].map((gx) => (
            <mesh key={`grip-${gx}`} position={[gx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.022, 0.14, 10]} />
              <meshStandardMaterial color="#141518" roughness={0.9} />
            </mesh>
          ))}
          {/* Round Mirrors */}
          {[-0.22, 0.22].map((mx) => (
            <group key={`mir-${mx}`} position={[mx, 0.02, -0.01]}>
              <mesh position={[mx > 0 ? 0.03 : -0.03, 0.09, 0]} rotation={[0, 0, mx > 0 ? -0.25 : 0.25]}>
                <cylinderGeometry args={[0.006, 0.006, 0.18, 6]} />
                <meshStandardMaterial color="#cfd5dd" metalness={0.9} roughness={0.2} />
              </mesh>
              <mesh position={[mx > 0 ? 0.06 : -0.06, 0.18, 0]} rotation={[0.15, 0, 0]}>
                <cylinderGeometry args={[0.048, 0.048, 0.02, 12]} />
                <meshStandardMaterial color="#141518" roughness={0.4} />
              </mesh>
            </group>
          ))}
          {/* Round Digital Speedometer Pod */}
          <group position={[0, 0.08, -0.05]} rotation={[-0.45, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.072, 0.072, 0.035, 16]} />
              <meshStandardMaterial color="#1c1f24" roughness={0.3} metalness={0.6} />
            </mesh>
            <mesh position={[0, 0, 0.019]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.058, 0.058, 0.005, 16]} />
              <meshStandardMaterial color="#0b1828" emissive="#00aaff" emissiveIntensity={0.6} />
            </mesh>
          </group>
        </group>

        {/* Telescoping Lower Fork Sliders + Front Fender + Front Wheel */}
        <group ref={frontSliderRef} position={[0, 0, 0]}>
          {[-0.10, 0.10].map((x) => (
            <mesh key={`lfork-${x}`} position={[x, -0.42, 0]} castShadow>
              <cylinderGeometry args={[0.019, 0.019, 0.38, 10]} />
              <meshStandardMaterial color="#d8dde4" metalness={0.9} roughness={0.18} />
            </mesh>
          ))}

          {/* Front Fender */}
          <mesh position={[0, -0.34, 0]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.37, 0.37, 0.14, 14, 1, true, -0.5, 1.0]} />
            <meshStandardMaterial color={accentColor} roughness={0.3} side={THREE.DoubleSide} />
          </mesh>

          {/* Spinning Front Wheel */}
          <group ref={frontWheelRef} position={[0, -0.56, 0]} rotation={[0.38, 0, 0]}>
            <SpokedWheel radius={0.36} width={0.13} accentColor={accentColor} />
          </group>
        </group>
      </group>
    </group>
  );
}
