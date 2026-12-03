import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { inputState } from './store';
import { trackCurve, TRACK_LENGTH } from './trackPath';
import { MotorcyclePhysics } from './physics';
import { audioSystem } from './audio';
import { racingCamera } from './camera';
import ProceduralBike from '../components/game/ProceduralBike';
import Rider from '../components/game/Rider';
import ExhaustParticles from '../components/game/ExhaustParticles';
import BikeVFX from '../components/game/BikeVFX';
import { FrictionSparks } from './effects.jsx';

/**
 * Modular Motorcycle Entity (bike.jsx)
 * Unifies Cannon-es physics forward velocity, spline progression,
 * arcade lateral lane steering, rider animation, and camera tracking.
 */
export function BikeEntity({
  selectedBike,
  gameState,
  setGameState,
  obstacles = [],
  nitroPads = [],
  collectibles = [],
  megaRamps = [],
  trafficRef,
  onCollectCoin,
  onNearMiss,
  onStunt,
  cameraMode = 0,
  setScore,
  setSpeedKmh,
  setProgress,
  triggerFlash,
  stuntStatsRef,
  setIsAirborneState,
  setIsNitroState,
  onTelemetryUpdate,
}) {
  const bikeGroup = useRef();
  const brakeLightRef = useRef();

  // Instantiate Cannon-es / Dynamics Physics Controller
  const physics = useMemo(() => new MotorcyclePhysics(), []);

  // Track progress & state references
  const trackProgress = useRef(0);
  const lateralOffset = useRef(0);
  const lateralVelocity = useRef(0);
  const currentLean = useRef(0);
  const nitroTimer = useRef(0);
  const verticalOffset = useRef(0);
  const verticalVelocity = useRef(0);
  const isAirborne = useRef(false);
  const isScraping = useRef(false);

  // Collections memory
  const hitObstacles = useRef(new Set());
  const nearMissedTraffic = useRef(new Set());
  const hitNitros = useRef(new Set());
  const hitRamps = useRef(new Set());
  const collectedCoins = useRef(new Set());
  const crashTimer = useRef(0);
  const crashWobble = useRef(0);

  // Animation State Reference for ProceduralBike, Rider & VFX
  const bikeStateRef = useRef({
    lean: 0,
    isAccelerating: false,
    isBraking: false,
    speedRatio: 0,
    speedMs: 0,
    steerInput: 0,
    frontCompression: 0,
    rearCompression: 0,
    isNitro: false,
    isAirborne: false,
    isWheelie: false,
    isScraping: false,
    rpm: 1200,
    gear: 1,
  });

  useFrame((state, delta) => {
    if (!bikeGroup.current) return;

    // MENU ORBIT STATE
    if (gameState === 'MENU' || gameState === 'COUNTDOWN') {
      const startPt = trackCurve.getPointAt(0);
      if (gameState === 'MENU') {
        const angle = state.clock.elapsedTime * 0.4;
        state.camera.position.set(
          startPt.x + Math.sin(angle) * 6.8,
          startPt.y + 2.0 + Math.sin(angle * 0.6) * 0.2,
          startPt.z + Math.cos(angle) * 6.8
        );
        state.camera.lookAt(startPt.x, startPt.y + 1.2, startPt.z);
        state.camera.fov = 48;
        state.camera.updateProjectionMatrix();
      }

      bikeGroup.current.position.set(startPt.x, startPt.y + 0.02, startPt.z);
      const tg = trackCurve.getTangentAt(0);
      const startRotMatrix = new THREE.Matrix4().lookAt(
        startPt,
        new THREE.Vector3().addVectors(startPt, tg),
        new THREE.Vector3(0, 1, 0)
      );
      bikeGroup.current.quaternion.setFromRotationMatrix(startRotMatrix);
      trackProgress.current = 0;
      lateralOffset.current = 0;
      lateralVelocity.current = 0;
      currentLean.current = 0;
      verticalOffset.current = 0;
      verticalVelocity.current = 0;
      isAirborne.current = false;
      nitroTimer.current = 0;
      hitObstacles.current.clear();
      nearMissedTraffic.current.clear();
      hitNitros.current.clear();
      hitRamps.current.clear();
      collectedCoins.current.clear();
      physics.reset(startPt, bikeGroup.current.quaternion);
      audioSystem.updateEngine(1200, 1, 0, false, false);
      return;
    }

    if (gameState !== 'PLAYING') {
      audioSystem.updateEngine(1200, 1, 0, false, false);
      return;
    }

    if (trackProgress.current >= 1.0) {
      setGameState('FINISHED');
      audioSystem.stop();
      return;
    }

    if (crashTimer.current > 0) crashTimer.current -= delta;
    crashWobble.current = THREE.MathUtils.lerp(crashWobble.current, 0, Math.min(1, delta * 7));

    // Nitro Timer
    if (nitroTimer.current > 0) nitroTimer.current -= delta;
    const isNitro = nitroTimer.current > 0;
    if (setIsNitroState) setIsNitroState(isNitro);

    // Speed & Acceleration Limits
    const baseTopSpeed = selectedBike.topSpeed || 48;
    const maxSpeed = isNitro ? (selectedBike.nitroTopSpeed || 72) : baseTopSpeed;

    // Run physics simulation step
    physics.step(delta, inputState, {
      getRoadSurfaceHeight: () => 0.02,
    });

    const currentSpeed = physics.forwardVelocity;
    const speedRatio = Math.min(1.0, currentSpeed / maxSpeed);

    // Send Telemetry for HUD / RPM gauge & Debug
    if (onTelemetryUpdate) {
      onTelemetryUpdate({
        speedKmh: physics.speedKmh,
        gear: physics.gear,
        rpm: physics.rpm,
        maxRpm: physics.maxRpm,
        lean: physics.lean,
        throttle: inputState.gas ? 1 : 0,
        brake: inputState.brake ? 1 : 0,
        steer: (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0),
        driveForce: Math.round(physics.lastDriveForce),
        dragForce: Math.round(physics.lastDragForce),
        torque: Math.round(physics.lastTorque),
        wheelContact: physics.frontSuspension.contact,
        suspensionLength: physics.frontSuspension.length.toFixed(2),
        isNitro,
      });
    }
    setSpeedKmh(physics.speedKmh);

    // Audio Engine Update
    audioSystem.updateEngine(physics.rpm, physics.gear, speedRatio, inputState.gas, inputState.brake);

    // Track Distance Progression
    const distanceMoved = currentSpeed * delta;
    trackProgress.current += distanceMoved / TRACK_LENGTH;
    setProgress(Math.min(100, trackProgress.current * 100));

    // Spline Position
    const safeT = trackProgress.current % 1.0;
    const pointOnCurve = trackCurve.getPointAt(safeT);
    const tangent = trackCurve.getTangentAt(safeT);
    const rightVector = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    // Direct Arcade Steering
    let steerInput = 0;
    if (inputState.left) steerInput -= 1.0;
    if (inputState.right) steerInput += 1.0;

    const agility = (selectedBike.handling || 88) / 88;
    const maxLateralSpeed = 13.0 * agility;

    if (steerInput !== 0) {
      const targetLateralVel = steerInput * maxLateralSpeed;
      lateralVelocity.current = THREE.MathUtils.lerp(
        lateralVelocity.current,
        targetLateralVel,
        Math.min(1.0, delta * 22.0 * agility)
      );
    } else {
      const frictionDecel = 9.0 + currentSpeed * 0.08;
      const sign = Math.sign(lateralVelocity.current);
      lateralVelocity.current = sign * Math.max(0, Math.abs(lateralVelocity.current) - frictionDecel * delta);
    }

    lateralOffset.current += lateralVelocity.current * delta;

    // Road Edge Collision (Curbs & Barriers)
    const ROAD_HALF_WIDTH = 7.5;
    const KERB_HALF_WIDTH = 8.2;
    if (Math.abs(lateralOffset.current) > ROAD_HALF_WIDTH) {
      const hitSide = Math.sign(lateralOffset.current);
      const penetration = Math.abs(lateralOffset.current) - ROAD_HALF_WIDTH;

      if (Math.abs(lateralOffset.current) >= KERB_HALF_WIDTH) {
        lateralOffset.current = hitSide * (KERB_HALF_WIDTH - 0.05);
        const impactSpeed = Math.abs(lateralVelocity.current);
        if (impactSpeed > 1.5) {
          racingCamera.triggerImpactShake(0.4);
          audioSystem.playCrash();
          triggerFlash();
        }
        lateralVelocity.current = -hitSide * Math.abs(lateralVelocity.current) * 0.30;
      } else {
        lateralOffset.current -= hitSide * penetration * 0.4;
        lateralVelocity.current *= 0.85;
      }
    }

    // Lean Roll Angle
    const maxLean = 0.48;
    const targetLean = -(lateralVelocity.current / (13.0 * agility)) * maxLean;
    currentLean.current = THREE.MathUtils.lerp(currentLean.current, targetLean, Math.min(1.0, delta * 12.0));
    isScraping.current = Math.abs(currentLean.current) > 0.42 && currentSpeed > 15;

    // Vertical Airtime / Stunt ramps
    if (isAirborne.current) {
      verticalVelocity.current -= 28.0 * delta;
      verticalOffset.current += verticalVelocity.current * delta;

      if (verticalOffset.current <= 0) {
        verticalOffset.current = 0;
        verticalVelocity.current = 0;
        isAirborne.current = false;
        if (setIsAirborneState) setIsAirborneState(false);
        audioSystem.playLandThud();
        racingCamera.triggerImpactShake(0.3);

        if (onStunt) {
          onStunt({
            type: 'airtime',
            title: '🦅 SICK AIRTIME!',
            points: 450,
          });
          setScore((prev) => prev + 450);
        }
      }
    } else {
      // Check Mega Ramps
      megaRamps.forEach((ramp, idx) => {
        if (!hitRamps.current.has(idx)) {
          const rampPos = new THREE.Vector3(ramp.x, ramp.y, ramp.z);
          const currentBikePos = new THREE.Vector3(
            pointOnCurve.x + rightVector.x * lateralOffset.current,
            pointOnCurve.y + 0.02,
            pointOnCurve.z + rightVector.z * lateralOffset.current
          );
          if (currentBikePos.distanceTo(rampPos) < 3.4 && currentSpeed > 10) {
            hitRamps.current.add(idx);
            isAirborne.current = true;
            if (setIsAirborneState) setIsAirborneState(true);
            verticalVelocity.current = 15.0 + speedRatio * 12.0;
            nitroTimer.current = 3.5;
            audioSystem.playAirtimeJump();
            racingCamera.triggerImpactShake(0.2);
          }
        }
      });
    }

    // Static Coins Pick-ups
    collectibles.forEach((item, index) => {
      if (!collectedCoins.current.has(index) && !item.collected) {
        const dist = bikeGroup.current.position.distanceTo(new THREE.Vector3(item.x, (item.y || 0) + 0.6, item.z));
        if (dist < 2.4) {
          collectedCoins.current.add(index);
          item.collected = true;
          setScore((prev) => prev + 250);
          audioSystem.playCoin();
          if (onCollectCoin) onCollectCoin(item);
        }
      }
    });

    // Nitro Booster Pads
    nitroPads.forEach((pad, index) => {
      if (!hitNitros.current.has(index)) {
        const dist = bikeGroup.current.position.distanceTo(new THREE.Vector3(pad.x, pad.y || 0, pad.z));
        if (dist < 2.8) {
          hitNitros.current.add(index);
          nitroTimer.current = 3.2;
          audioSystem.playNitro();
        }
      }
    });

    // Update Bike Position
    const wheelieLift = Math.max(0, physics.wheeliePitch) * 0.45;
    bikeGroup.current.position.x = pointOnCurve.x + rightVector.x * lateralOffset.current;
    bikeGroup.current.position.y = pointOnCurve.y + 0.02 + verticalOffset.current + wheelieLift;
    bikeGroup.current.position.z = pointOnCurve.z + rightVector.z * lateralOffset.current;

    // Heading Orientation
    const steerYaw = (lateralVelocity.current / maxLateralSpeed) * 0.28;
    const headingVector = new THREE.Vector3()
      .copy(tangent)
      .multiplyScalar(Math.cos(steerYaw))
      .addScaledVector(rightVector, Math.sin(steerYaw))
      .normalize();

    const rotMatrix = new THREE.Matrix4().lookAt(
      bikeGroup.current.position,
      new THREE.Vector3().addVectors(bikeGroup.current.position, headingVector),
      new THREE.Vector3(0, 1, 0)
    );
    bikeGroup.current.quaternion.setFromRotationMatrix(rotMatrix);
    const wobbleZ = Math.sin(state.clock.elapsedTime * 34) * crashWobble.current;
    bikeGroup.current.rotateZ(currentLean.current + wobbleZ);
    bikeGroup.current.rotateX(physics.wheeliePitch + physics.stoppiePitch);

    // Moving Traffic Collisions & Near-Misses
    if (trafficRef?.current) {
      trafficRef.current.forEach((veh) => {
        const dist = bikeGroup.current.position.distanceTo(new THREE.Vector3(veh.x, veh.y, veh.z));
        if (dist < 2.4 && crashTimer.current <= 0) {
          crashTimer.current = 1.2;
          physics.forwardVelocity = Math.max(4, physics.forwardVelocity * 0.30);
          crashWobble.current = 0.45;
          setScore((prev) => Math.max(0, prev - 500));
          audioSystem.playCrash();
          racingCamera.triggerImpactShake(0.6);
          triggerFlash();
        } else if (dist <= 4.2 && currentSpeed > 12 && !nearMissedTraffic.current.has(veh.id)) {
          nearMissedTraffic.current.add(veh.id);
          setTimeout(() => nearMissedTraffic.current.delete(veh.id), 3000);
          setScore((prev) => prev + 150);
          audioSystem.playNearMiss();
          if (onNearMiss) onNearMiss();
          if (stuntStatsRef?.current) stuntStatsRef.current.nearMissCount += 1;
          if (onStunt) {
            onStunt({ type: 'nearmiss', title: '⚡ TRAFFIC SLALOM!', points: 150 });
          }
        }
      });
    }

    // Static Barricade Obstacles
    obstacles.forEach((obs, index) => {
      if (!hitObstacles.current.has(index)) {
        const dist = bikeGroup.current.position.distanceTo(new THREE.Vector3(obs.x, obs.y || 0, obs.z));
        if (dist < 1.9) {
          hitObstacles.current.add(index);
          physics.forwardVelocity = Math.max(5, physics.forwardVelocity * 0.38);
          crashWobble.current = 0.35;
          setScore((prev) => Math.max(0, prev - 400));
          audioSystem.playCrash();
          racingCamera.triggerImpactShake(0.45);
          triggerFlash();
        }
      }
    });

    // Brake Light Emissive
    if (brakeLightRef.current) {
      brakeLightRef.current.material.emissiveIntensity = inputState.brake ? 6.5 : 0.8;
    }

    // Horn interaction
    if (inputState.horn) {
      audioSystem.playHorn();
    }

    // Camera Spring-Arm Update
    racingCamera.setMode(cameraMode);
    racingCamera.update(
      state.camera,
      bikeGroup.current.position,
      tangent,
      rightVector,
      speedRatio,
      currentLean.current,
      isAirborne.current,
      verticalOffset.current,
      delta
    );

    // Update ProceduralBike & Rider State Ref
    bikeStateRef.current.lean = currentLean.current;
    bikeStateRef.current.isAccelerating = inputState.gas;
    bikeStateRef.current.isBraking = inputState.brake;
    bikeStateRef.current.speedRatio = speedRatio;
    bikeStateRef.current.speedMs = currentSpeed;
    bikeStateRef.current.steerInput = steerInput;
    bikeStateRef.current.frontCompression = physics.frontSuspension.compression;
    bikeStateRef.current.rearCompression = physics.rearSuspension.compression;
    bikeStateRef.current.isWheelie = physics.wheeliePitch > 0.08;
    bikeStateRef.current.isNitro = isNitro;
    bikeStateRef.current.isAirborne = isAirborne.current;
    bikeStateRef.current.isScraping = isScraping.current;
  });

  return (
    <group ref={bikeGroup} position={[0, 0, 0]}>
      {/* Articulated 3D Motorcycle (spinning spoked wheels, steering fork, working suspension) */}
      <ProceduralBike
        bikeStateRef={bikeStateRef}
        accentColor={selectedBike.color}
        brakeLightRef={brakeLightRef}
      />

      {/* 3D Realistic Racer Character firmly seated on saddle */}
      <Rider
        bikeStateRef={bikeStateRef}
        accentColor={selectedBike.color}
        scale={1.25}
        position={[0, 0.88, -0.04]}
        rotation={[0, Math.PI, 0]}
      />

      {/* Exhaust Particles & Blue Nitro Flames */}
      <ExhaustParticles bikeRef={bikeGroup} bikeStateRef={bikeStateRef} />

      {/* Neon Underglow & Skid Smoke */}
      <BikeVFX bikeRef={bikeGroup} bikeStateRef={bikeStateRef} accentColor={selectedBike.color} />

      {/* Friction Sparks on Scraping Hard Lean */}
      <FrictionSparks position={[0, 0.15, 0.8]} active={isScraping.current} />
    </group>
  );
}
