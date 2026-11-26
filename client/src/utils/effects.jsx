import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Advanced Visual Effects Module:
 * - Radial Speed Streaks & Blur Shader
 * - Tire Smoke Particles & Skid Mark Decals
 * - Exhaust Flames on High Acceleration / Nitro
 * - Friction Sparks on Low-Side Lean & Scraping
 */

export function RadialSpeedShader({ speedRatio = 0, isNitro = false, isAirborne = false }) {
  const meshRef = useRef();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uColor: { value: new THREE.Color(isNitro ? '#00e5ff' : '#ffffff') },
    }),
    [isNitro]
  );

  const vertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `;

  const fragmentShader = `
    uniform float uTime;
    uniform float uIntensity;
    uniform vec3 uColor;
    varying vec2 vUv;

    // Hash noise function
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      if (uIntensity < 0.02) discard;

      vec2 center = vec2(0.5, 0.5);
      vec2 dir = vUv - center;
      float dist = length(dir);
      float angle = atan(dir.y, dir.x);

      // Radial streaks
      float streak = hash(vec2(floor(angle * 32.0), floor(uTime * 18.0)));
      streak = pow(streak, 4.0);

      // Vignette mask: fade near center, stronger near screen edges
      float edgeMask = smoothstep(0.28, 0.72, dist);

      float alpha = streak * edgeMask * uIntensity * 0.85;
      gl_FragColor = vec4(uColor, alpha);
    }
  `;

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    uniforms.uTime.value += delta;
    const targetIntensity = (speedRatio > 0.55 ? (speedRatio - 0.55) / 0.45 : 0) + (isNitro ? 0.35 : 0) + (isAirborne ? 0.2 : 0);
    uniforms.uIntensity.value = THREE.MathUtils.lerp(uniforms.uIntensity.value, targetIntensity, delta * 8.0);
  });

  return (
    <mesh ref={meshRef} position={[0, 0, -1]}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

export function FrictionSparks({ position = [0, 0, 0], active = false }) {
  const pointsRef = useRef();
  const count = 35;

  const [positions, velocities] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;
      vel[i * 3] = (Math.random() - 0.5) * 4;
      vel[i * 3 + 1] = Math.random() * 3 + 1;
      vel[i * 3 + 2] = -Math.random() * 8;
    }
    return [pos, vel];
  }, [count]);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const posAttr = pointsRef.current.geometry.attributes.position;
    for (let i = 0; i < count; i++) {
      if (active) {
        posAttr.array[i * 3] += velocities[i * 3] * delta;
        posAttr.array[i * 3 + 1] += velocities[i * 3 + 1] * delta;
        posAttr.array[i * 3 + 2] += velocities[i * 3 + 2] * delta;

        // Reset recycled sparks
        if (posAttr.array[i * 3 + 2] < -3.5) {
          posAttr.array[i * 3] = (Math.random() - 0.5) * 0.15;
          posAttr.array[i * 3 + 1] = (Math.random() - 0.5) * 0.15;
          posAttr.array[i * 3 + 2] = 0;
        }
      } else {
        posAttr.array[i * 3] = 0;
        posAttr.array[i * 3 + 1] = -100;
        posAttr.array[i * 3 + 2] = 0;
      }
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} position={position}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.12}
        color="#ffaa00"
        transparent
        opacity={active ? 0.9 : 0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}
