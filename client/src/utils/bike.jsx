import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { inputState, raceTelemetry, clearInputState } from './store';
import { trackCurve, TRACK_LENGTH } from './trackPath';
import { MotorcyclePhysics } from './physics';
import { audioSystem } from './audio';
import { racingCamera } from './camera';
import ProceduralBike from '../components/game/ProceduralBike';
import Rider from '../components/game/Rider';
import ExhaustParticles from '../components/game/ExhaustParticles';
import BikeVFX from '../components/game/BikeVFX';
import { FrictionSparks } from './effects.jsx';

// Module-level reusable scratch objects (zero per-frame GC allocations)
const _upVector = new THREE.Vector3(0, 1, 0);
const _rightVector = new THREE.Vector3();
const _headingVector = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();
const _rotMatrix = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();
const _bikePosTmp = new THREE.Vector3();

/**
 * Modular Motorcycle Entity (bike.jsx)
 * Drives spline rail-racer progression using MotorcyclePhysics scalar velocity,
 * writes 60 FPS telemetry to transient raceTelemetry (zero per-frame React re-renders),
 * and updates Bike, Rider, Camera, Audio, and Collisions.
 */
export function BikeEntity({
  bikeRef: externalRef,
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
  triggerFlash,
  stuntStatsRef,
  setIsAirborneState,
  setIsNitroState,
  onPhysicsReady,
}) {
  const bikeGroup = useRef(null);
  const brakeLightRef = useRef();

  useEffect(() => {
    if (externalRef) externalRef.current = bikeGroup.current;
  }, [externalRef]);

  // Instantiate Scalar Drivetrain & Suspension Physics Controller in a ref
  const physicsRef = useRef(null);
  if (physicsRef.current == null) {
    physicsRef.current = new MotorcyclePhysics();
  }

  useEffect(() => {
    if (onPhysicsReady && physicsRef.current) {
      onPhysicsReady(physicsRef.current);
    }
  }, [onPhysicsReady]);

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
  const hornCooldown = useRef(0);
  const raceElapsed = useRef(0);

  // Edge-triggered React state guards
  const prevNitro = useRef(false);
  const prevAirborne = useRef(false);
  const prevGear = useRef(1);
  const gearShiftFlameTimer = useRef(0);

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

  // Clear inputs & reset transient telemetry when leaving PLAYING
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      clearInputState();
    }
    if (gameState === 'PAUSED') {
      audioSystem.pause();
    } else if (gameState === 'PLAYING') {
      audioSystem.resume();
    }
    if (gameState === 'MENU' || gameState === 'COUNTDOWN') {
      raceElapsed.current = 0;
      raceTelemetry.raceTime = 0;
      raceTelemetry.speedKmh = 0;
      raceTelemetry.gear = 1;
      raceTelemetry.rpm = 1200;
      raceTelemetry.progress = 0;
      prevNitro.current = false;
      prevAirborne.current = false;
    }
  }, [gameState]);

  useFrame((state, delta) => {
    const physics = physicsRef.current;
    if (!bikeGroup.current || !physics) return;

    // MENU ORBIT / COUNTDOWN GRID RESET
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
      } else {
        // COUNTDOWN: frame behind bike on start grid
        const tg = trackCurve.getTangentAt(0);
        state.camera.position.set(
          startPt.x - tg.x * 6.2,
          startPt.y + 3.0,
          startPt.z - tg.z * 6.2
        );
        state.camera.lookAt(startPt.x + tg.x * 24, startPt.y + 1.25, startPt.z + tg.z * 24);
      }

      bikeGroup.current.position.set(startPt.x, startPt.y + 0.02, startPt.z);
      const tg = trackCurve.getTangentAt(0);
      _lookAtTarget.addVectors(startPt, tg);
      _rotMatrix.lookAt(startPt, _lookAtTarget, _upVector);
      bikeGroup.current.quaternion.setFromRotationMatrix(_rotMatrix);

      trackProgress.current = 0;
      lateralOffset.current = 0;
      lateralVelocity.current = 0;
      currentLean.current = 0;
      verticalOffset.current = 0;
      verticalVelocity.current = 0;
      isAirborne.current = false;
      nitroTimer.current = 0;
      crashTimer.current = 0;
      hornCooldown.current = 0;
      prevGear.current = 1;
      gearShiftFlameTimer.current = 0;
      bikeGroup.current.visible = true;
      hitObstacles.current.clear();
      nearMissedTraffic.current.clear();
      hitNitros.current.clear();
      hitRamps.current.clear();
      collectedCoins.current.clear();
      physics.reset();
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

    // Clamp delta to prevent time/physics jump when resuming from pause
    const dt = Math.min(delta, 0.05);

    // Stopwatch starts immediately at GO (PLAYING) and freezes when PAUSED
    raceElapsed.current += dt;
    raceTelemetry.raceTime = raceElapsed.current;

    if (crashTimer.current > 0) crashTimer.current -= delta;
    if (hornCooldown.current > 0) hornCooldown.current -= delta;
    crashWobble.current = THREE.MathUtils.lerp(crashWobble.current, 0, Math.min(1, delta * 7));

    // Nitro Timer (edge-triggered React state)
    if (nitroTimer.current > 0) nitroTimer.current -= delta;
    const isNitro = nitroTimer.current > 0;
    if (isNitro !== prevNitro.current) {
      prevNitro.current = isNitro;
      if (setIsNitroState) setIsNitroState(isNitro);
    }

    // Speed & Acceleration Limits
    const baseTopSpeed = selectedBike.topSpeed || 48;
    const maxSpeed = isNitro ? (selectedBike.nitroTopSpeed || 72) : baseTopSpeed;

    // Run physics simulation step
    physics.step(delta, inputState);

    // Gear-shift exhaust pop + brief exhaust flame
    if (physics.gear !== prevGear.current) {
      prevGear.current = physics.gear;
      gearShiftFlameTimer.current = 0.2;
      audioSystem.playGearShiftPop();
    }
    if (gearShiftFlameTimer.current > 0) {
      gearShiftFlameTimer.current = Math.max(0, gearShiftFlameTimer.current - delta);
    }

    const currentSpeed = physics.forwardVelocity;
    const speedRatio = Math.min(1.0, currentSpeed / maxSpeed);

    // Track statistics for podium recap
    if (stuntStatsRef?.current && physics.speedKmh > stuntStatsRef.current.topSpeedKmh) {
      stuntStatsRef.current.topSpeedKmh = physics.speedKmh;
    }

    // Audio Engine Update
    audioSystem.updateEngine(physics.rpm, physics.gear, speedRatio, inputState.gas, inputState.brake);

    // Track Distance Progression
    const distanceMoved = currentSpeed * delta;
    trackProgress.current += distanceMoved / TRACK_LENGTH;

    // Write 60 FPS Telemetry to Transient Store (ZERO React re-renders)
    raceTelemetry.speedKmh = physics.speedKmh;
    raceTelemetry.gear = physics.gear;
    raceTelemetry.rpm = physics.rpm;
    raceTelemetry.maxRpm = physics.maxRpm;
    raceTelemetry.lean = physics.lean;
    raceTelemetry.throttle = inputState.gas ? 1 : 0;
    raceTelemetry.brake = inputState.brake ? 1 : 0;
    raceTelemetry.steer = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
    raceTelemetry.driveForce = Math.round(physics.lastDriveForce);
    raceTelemetry.dragForce = Math.round(physics.lastDragForce);
    raceTelemetry.torque = Math.round(physics.lastTorque);
    raceTelemetry.wheelContact = physics.frontSuspension.contact;
    raceTelemetry.suspensionLength = physics.frontSuspension.length.toFixed(2);
    raceTelemetry.isNitro = isNitro;
    raceTelemetry.nitroRatio = isNitro ? Math.min(1, nitroTimer.current / 3.5) : 0;
    raceTelemetry.progress = Math.min(100, trackProgress.current * 100);
    raceTelemetry.drawCalls = state.gl.info.render.calls;

    // Spline Position
    const safeT = trackProgress.current % 1.0;
    const pointOnCurve = trackCurve.getPointAt(safeT);
    const tangent = trackCurve.getTangentAt(safeT);
    _rightVector.set(-tangent.z, 0, tangent.x).normalize();

    // Direct Arcade Steering
    let steerInput = 0;
    if (inputState.left) steerInput -= 1.0;
    if (inputState.right) steerInput += 1.0;

    const agility = (selectedBike.handling || 88) / 88;
    const maxLateralSpeed = 13.0 * agility;

    // Weighty lateral acceleration & damping, with extra counter-steer snap for dodging traffic
    if (steerInput !== 0) {
      const targetLateralVel = steerInput * maxLateralSpeed;
      const isCounterSteering = steerInput * lateralVelocity.current < 0;
      const accelRate = (isCounterSteering ? 16.0 : 11.5) * agility;
      lateralVelocity.current = THREE.MathUtils.lerp(
        lateralVelocity.current,
        targetLateralVel,
        Math.min(1.0, delta * accelRate)
      );
    } else {
      const dampRate = 9.5 + currentSpeed * 0.05;
      lateralVelocity.current = THREE.MathUtils.lerp(
        lateralVelocity.current,
        0,
        Math.min(1.0, delta * dampRate)
      );
      if (Math.abs(lateralVelocity.current) < 0.05) {
        lateralVelocity.current = 0;
      }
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

    // Vertical Airtime / Stunt ramps (edge-triggered React state)
    if (isAirborne.current) {
      verticalVelocity.current -= 28.0 * delta;
      verticalOffset.current += verticalVelocity.current * delta;

      if (verticalOffset.current <= 0) {
        verticalOffset.current = 0;
        verticalVelocity.current = 0;
        isAirborne.current = false;
        physics.isAirborne = false;
        if (prevAirborne.current !== false) {
          prevAirborne.current = false;
          if (setIsAirborneState) setIsAirborneState(false);
        }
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
      _bikePosTmp.set(
        pointOnCurve.x + _rightVector.x * lateralOffset.current,
        pointOnCurve.y + 0.02,
        pointOnCurve.z + _rightVector.z * lateralOffset.current
      );
      megaRamps.forEach((ramp, idx) => {
        if (!hitRamps.current.has(idx)) {
          _tempPos.set(ramp.x, ramp.y, ramp.z);
          if (_bikePosTmp.distanceTo(_tempPos) < 3.4 && currentSpeed > 10) {
            hitRamps.current.add(idx);
            isAirborne.current = true;
            physics.isAirborne = true;
            if (prevAirborne.current !== true) {
              prevAirborne.current = true;
              if (setIsAirborneState) setIsAirborneState(true);
            }
            verticalVelocity.current = 15.0 + speedRatio * 12.0;
            nitroTimer.current = 3.5;
            audioSystem.playAirtimeJump();
            racingCamera.triggerImpactShake(0.2);
          }
        }
      });
    }
    raceTelemetry.isAirborne = isAirborne.current;

    // Static Coins Pick-ups
    collectibles.forEach((item, index) => {
      if (!collectedCoins.current.has(index) && !item.collected) {
        _tempPos.set(item.x, (item.y || 0) + 0.6, item.z);
        if (bikeGroup.current.position.distanceTo(_tempPos) < 2.4) {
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
        _tempPos.set(pad.x, pad.y || 0, pad.z);
        if (bikeGroup.current.position.distanceTo(_tempPos) < 2.8) {
          hitNitros.current.add(index);
          nitroTimer.current = 3.2;
          audioSystem.playNitro();
        }
      }
    });

    // Update Bike Position
    const wheelieLift = Math.max(0, physics.wheeliePitch) * 0.45;
    bikeGroup.current.position.x = pointOnCurve.x + _rightVector.x * lateralOffset.current;
    bikeGroup.current.position.y = pointOnCurve.y + 0.02 + verticalOffset.current + wheelieLift;
    bikeGroup.current.position.z = pointOnCurve.z + _rightVector.z * lateralOffset.current;

    // Heading Orientation
    const steerYaw = (lateralVelocity.current / maxLateralSpeed) * 0.28;
    _headingVector
      .copy(tangent)
      .multiplyScalar(Math.cos(steerYaw))
      .addScaledVector(_rightVector, Math.sin(steerYaw))
      .normalize();

    _lookAtTarget.addVectors(bikeGroup.current.position, _headingVector);
    _rotMatrix.lookAt(bikeGroup.current.position, _lookAtTarget, _upVector);
    bikeGroup.current.quaternion.setFromRotationMatrix(_rotMatrix);
    const wobbleZ = Math.sin(state.clock.elapsedTime * 34) * crashWobble.current;
    bikeGroup.current.rotateZ(currentLean.current + wobbleZ);
    bikeGroup.current.rotateX(physics.wheeliePitch + physics.stoppiePitch);

    // Brief visual blink during post-hit invulnerability window
    if (crashTimer.current > 0) {
      bikeGroup.current.visible = Math.floor(crashTimer.current * 14) % 2 === 0;
    } else {
      bikeGroup.current.visible = true;
    }

    // Moving Traffic Collisions & Near-Misses (oriented to vehicle dimensions + road tangent)
    if (trafficRef?.current && verticalOffset.current < 2.2) {
      const bx = bikeGroup.current.position.x;
      const bz = bikeGroup.current.position.z;

      trafficRef.current.forEach((veh) => {
        const dx = bx - veh.x;
        const dz = bz - veh.z;
        const longDist = Math.abs(dx * tangent.x + dz * tangent.z);
        const latDist = Math.abs(dx * _rightVector.x + dz * _rightVector.z);

        const halfW = veh.type === 'bus' ? 1.45 : veh.type === 'micro' ? 1.15 : 1.05;
        const halfL = veh.type === 'bus' ? 4.8 : veh.type === 'micro' ? 2.5 : 2.2;

        if (latDist < halfW && longDist < halfL) {
          if (crashTimer.current <= 0) {
            crashTimer.current = 1.4;
            physics.forwardVelocity = Math.max(4, physics.forwardVelocity * 0.30);
            crashWobble.current = 0.45;
            setScore((prev) => Math.max(0, prev - 500));
            audioSystem.playCrash();
            racingCamera.triggerImpactShake(0.65);
            triggerFlash();
          }
        } else if (
          latDist < halfW + 1.6 &&
          longDist < halfL + 1.2 &&
          currentSpeed > 12 &&
          crashTimer.current <= 0 &&
          !nearMissedTraffic.current.has(veh.id)
        ) {
          nearMissedTraffic.current.add(veh.id);
          setTimeout(() => nearMissedTraffic.current.delete(veh.id), 3000);
          setScore((prev) => prev + 150);
          audioSystem.playNearMiss();
          if (onNearMiss) onNearMiss();
          if (stuntStatsRef?.current) stuntStatsRef.current.nearMissCount += 1;
          if (onStunt) {
            onStunt({ type: 'nearmiss', title: 'NEAR MISS', points: 150 });
          }
        }
      });
    }

    // Static Barricade Obstacles (respects post-hit invulnerability window)
    obstacles.forEach((obs, index) => {
      if (!hitObstacles.current.has(index) && crashTimer.current <= 0) {
        _tempPos.set(obs.x, obs.y || 0, obs.z);
        if (bikeGroup.current.position.distanceTo(_tempPos) < 1.9) {
          hitObstacles.current.add(index);
          crashTimer.current = 1.4;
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

    // Horn interaction with 0.6s cooldown
    if (inputState.horn && hornCooldown.current <= 0) {
      audioSystem.playHorn();
      hornCooldown.current = 0.6;
    }

    // Camera Spring-Arm Update
    racingCamera.setMode(cameraMode);
    racingCamera.update(
      state.camera,
      bikeGroup.current.position,
      tangent,
      _rightVector,
      speedRatio,
      currentLean.current,
      isAirborne.current,
      verticalOffset.current,
      delta,
      isNitro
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
    bikeStateRef.current.isShiftFlame = gearShiftFlameTimer.current > 0;
    bikeStateRef.current.isAirborne = isAirborne.current;
    bikeStateRef.current.isScraping = isScraping.current;
  });

  return (
    <group ref={bikeGroup} position={[0, 0, 0]}>
      <ProceduralBike
        bikeStateRef={bikeStateRef}
        accentColor={selectedBike.color}
        brakeLightRef={brakeLightRef}
      />

      <Rider
        bikeStateRef={bikeStateRef}
        accentColor={selectedBike.color}
        scale={1.25}
        position={[0, 0.88, -0.04]}
        rotation={[0, Math.PI, 0]}
      />

      <ExhaustParticles bikeRef={bikeGroup} bikeStateRef={bikeStateRef} gameState={gameState} />
      <BikeVFX bikeRef={bikeGroup} bikeStateRef={bikeStateRef} accentColor={selectedBike.color} gameState={gameState} />
      <FrictionSparks position={[0, 0.15, 0.8]} bikeStateRef={bikeStateRef} />
    </group>
  );
}
