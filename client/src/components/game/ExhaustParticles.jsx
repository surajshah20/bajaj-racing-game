import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const COUNT = 48;
const _localExhaust = new THREE.Vector3();
const _bikeBackward = new THREE.Vector3();
const _jitter = new THREE.Vector3();

/**
 * Pooled Exhaust Smoke, Gear-Shift Flame & Nitro Flame Particle System
 * Zero per-frame allocations; includes an emissive exhaust flame cone for Nitro & gear shifts.
 */
export default function ExhaustParticles({ bikeRef, bikeStateRef, gameState = 'PLAYING' }) {
  const meshRef = useRef();
  const flameConeRef = useRef();

  const particlesRef = useRef(
    Array.from({ length: COUNT }).map(() => ({
      pos: new THREE.Vector3(0, -100, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.5,
      scale: 0.1,
      mode: 0, // 0: smoke, 1: nitro, 2: gear-shift flame
    }))
  );

  const dummyRef = useRef(new THREE.Object3D());
  const nitroColor = useRef(new THREE.Color('#22aaff'));
  const shiftFlameColor = useRef(new THREE.Color('#ff7700'));
  const smokeColor = useRef(new THREE.Color('#999999'));

  const spawnTimer = useRef(0);
  const nextParticleIdx = useRef(0);

  useFrame((state, delta) => {
    if (gameState !== 'PLAYING' || !meshRef.current || !bikeRef?.current || !bikeStateRef?.current) {
      if (flameConeRef.current) flameConeRef.current.visible = false;
      return;
    }

    const {
      isNitro = false,
      isShiftFlame = false,
      isAccelerating = false,
      speedRatio = 0,
    } = bikeStateRef.current;
    const particles = particlesRef.current;
    const dummy = dummyRef.current;

    // Visible exhaust flame cone on Nitro or Gear-Shift pop
    if (flameConeRef.current) {
      if (isNitro || isShiftFlame) {
        flameConeRef.current.visible = true;
        const flicker = 0.85 + Math.sin(state.clock.elapsedTime * 55) * 0.25;
        const lenScale = isNitro ? 1.55 * flicker : 0.95 * flicker;
        flameConeRef.current.scale.set(isNitro ? 1.1 : 0.85, lenScale, isNitro ? 1.1 : 0.85);
        flameConeRef.current.material.color.set(isNitro ? '#33bbff' : '#ff8811');
      } else {
        flameConeRef.current.visible = false;
      }
    }

    // 1. Spawning Logic (pooled, zero allocations)
    const spawnRate = isNitro ? 0.015 : isShiftFlame ? 0.02 : isAccelerating ? 0.035 : 0.08;
    spawnTimer.current += delta;

    if (spawnTimer.current >= spawnRate && (speedRatio > 0.05 || isShiftFlame || isNitro)) {
      spawnTimer.current = 0;

      _localExhaust.set(0.38, 0.48, 1.65).applyMatrix4(bikeRef.current.matrixWorld);
      _bikeBackward.set(0, 0, 1).applyQuaternion(bikeRef.current.quaternion);

      const p = particles[nextParticleIdx.current];
      nextParticleIdx.current = (nextParticleIdx.current + 1) % COUNT;

      p.pos.copy(_localExhaust);
      p.mode = isNitro ? 1 : isShiftFlame ? 2 : 0;
      p.maxLife = p.mode > 0 ? 0.28 : 0.55;
      p.life = p.maxLife;

      const thrustSpeed = p.mode === 1 ? 12 : p.mode === 2 ? 9 : 5;
      _jitter.set(
        (Math.random() - 0.5) * 1.4,
        Math.random() * 1.1 + 0.4,
        (Math.random() - 0.5) * 1.4
      );
      p.vel.copy(_bikeBackward).multiplyScalar(thrustSpeed).add(_jitter);
    }

    // 2. Particle Simulation & Transform Update
    for (let i = 0; i < COUNT; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life -= delta;
        p.pos.addScaledVector(p.vel, delta);

        p.vel.multiplyScalar(0.92);
        p.vel.y += delta * 1.2;

        const progress = 1 - p.life / p.maxLife;
        const scale =
          p.mode > 0
            ? THREE.MathUtils.lerp(0.2, 0.04, progress)
            : THREE.MathUtils.lerp(0.08, 0.34, progress);

        dummy.position.copy(p.pos);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();

        meshRef.current.setMatrixAt(i, dummy.matrix);
        meshRef.current.setColorAt(
          i,
          p.mode === 1 ? nitroColor.current : p.mode === 2 ? shiftFlameColor.current : smokeColor.current
        );
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
      }
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Direct Exhaust Tip Flame Cone (Nitro / Gear Shift) */}
      <mesh
        ref={flameConeRef}
        position={[0.38, 0.48, 1.82]}
        rotation={[Math.PI / 2, 0, 0]}
        visible={false}
      >
        <coneGeometry args={[0.11, 0.65, 8]} />
        <meshBasicMaterial color="#33bbff" transparent opacity={0.88} depthWrite={false} />
      </mesh>

      <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial transparent opacity={0.68} />
      </instancedMesh>
    </group>
  );
}
