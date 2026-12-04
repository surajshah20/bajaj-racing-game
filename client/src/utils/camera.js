import * as THREE from 'three';

const _targetCamHeading = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

/**
 * Camera System for Motorcycle Racing
 * - Spring-arm chase cam with speed-based positional lag
 * - Dynamic FOV scaling (60 -> 85 in Chase) smoothed with speed & airtime
 * - Subtle speed-based micro-shake + impact shake, smoothed roll with lean
 * - Toggleable modes via C key (Chase, Close, Far, Helmet)
 */
export class RacingCamera {
  constructor() {
    this.mode = 0; // 0: Chase, 1: Close, 2: Far, 3: Helmet Cam
    this.camHeading = new THREE.Vector3(0, 0, 1);
    this.camPos = new THREE.Vector3();
    this.shakeIntensity = 0;
    this.shakeTime = 0;
    this.currentRoll = 0;
    this.initialized = false;
  }

  setMode(mode) {
    this.mode = mode % 4;
  }

  cycleMode() {
    this.mode = (this.mode + 1) % 4;
    return this.mode;
  }

  triggerImpactShake(intensity = 0.35) {
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + intensity);
  }

  update(camera, bikePos, tangent, rightVector, speedRatio, lean, isAirborne, verticalOffset, delta, isNitro = false) {
    const dt = Math.min(delta, 0.05);
    if (!this.initialized) {
      this.camHeading.copy(tangent);
      this.initialized = true;
    }

    // Cam heading tracks tangent with corner look-ahead
    _targetCamHeading
      .copy(tangent)
      .addScaledVector(rightVector, lean * 0.18)
      .normalize();

    this.camHeading.lerp(_targetCamHeading, Math.min(1.0, dt * 8.0)).normalize();

    // Configuration presets per camera mode
    let followDist = 6.2 + speedRatio * 1.5;
    let camHeight = 3.0 + speedRatio * 0.35;
    let lookAhead = 24.0;
    let minFov = 60;
    let maxFov = 85;

    if (this.mode === 1) {
      // Close Chase
      followDist = 4.4 + speedRatio * 0.8;
      camHeight = 2.1 + speedRatio * 0.2;
      lookAhead = 18.0;
      minFov = 64;
      maxFov = 85;
    } else if (this.mode === 2) {
      // Far Panoramic
      followDist = 9.8 + speedRatio * 2.0;
      camHeight = 4.6 + speedRatio * 0.6;
      lookAhead = 32.0;
      minFov = 56;
      maxFov = 78;
    } else if (this.mode === 3) {
      // First-Person / Helmet Cam
      followDist = -0.15;
      camHeight = 1.35;
      lookAhead = 26.0;
      minFov = 72;
      maxFov = 88;
    }

    if (isAirborne) {
      camHeight += Math.min(3.5, (verticalOffset || 0) * 0.35);
      followDist += 0.5;
    }

    // High speed camera drop
    if (speedRatio > 0.75) {
      camHeight -= (speedRatio - 0.75) * 0.45;
    }

    // Positional target calculation
    const targetX = bikePos.x - this.camHeading.x * followDist;
    const targetY = bikePos.y + camHeight;
    const targetZ = bikePos.z - this.camHeading.z * followDist;

    // Smooth spring-arm follow
    _targetPos.set(targetX, targetY, targetZ);
    this.camPos.lerp(_targetPos, Math.min(1.0, dt * 12.0));

    // Combined speed-based micro-shake and decaying impact shake
    this.shakeTime += dt * (28.0 + speedRatio * 20.0);
    const speedShake = Math.max(0, speedRatio - 0.35) * 0.045;
    const totalShake = this.shakeIntensity * 0.25 + speedShake;

    if (totalShake > 0.0005) {
      const shakeOffsetX = Math.sin(this.shakeTime * 1.3) * totalShake;
      const shakeOffsetY = Math.cos(this.shakeTime * 1.7) * totalShake;
      camera.position.set(this.camPos.x + shakeOffsetX, this.camPos.y + shakeOffsetY, this.camPos.z);
    } else {
      camera.position.copy(this.camPos);
    }

    if (this.shakeIntensity > 0.001) {
      this.shakeIntensity = THREE.MathUtils.lerp(this.shakeIntensity, 0, Math.min(1.0, dt * 4.5));
    } else {
      this.shakeIntensity = 0;
    }

    // Look at target ahead on road
    _lookTarget.set(
      bikePos.x + this.camHeading.x * lookAhead,
      bikePos.y + 1.25,
      bikePos.z + this.camHeading.z * lookAhead
    );

    camera.lookAt(_lookTarget);

    // Smooth camera roll leaning into turns
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, lean * 0.11, Math.min(1.0, dt * 10.0));
    camera.rotateZ(this.currentRoll);

    // Dynamic FOV (60 -> 85 in Chase) smoothed with speed, nitro kick & airtime
    const targetFov = minFov + speedRatio * (maxFov - minFov) + (isNitro ? 7.0 : 0) + (isAirborne ? 4.0 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1.0, dt * 5.0));
    camera.updateProjectionMatrix();
  }
}

export const racingCamera = new RacingCamera();
