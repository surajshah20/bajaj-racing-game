import * as THREE from 'three';

/**
 * Camera System for Motorcycle Racing
 * - Spring-arm chase cam with speed-based positional lag
 * - Dynamic FOV scaling (60 -> 85) based on velocity & boost
 * - Corner look-ahead & camera roll leaning into turns
 * - Landing impact shake, crash wobble, and toggleable modes (Chase, Close, Far, Helmet)
 */
export class RacingCamera {
  constructor() {
    this.mode = 0; // 0: Chase, 1: Close, 2: Far, 3: Helmet Cam
    this.camHeading = new THREE.Vector3(0, 0, 1);
    this.camPos = new THREE.Vector3();
    this.shakeIntensity = 0;
    this.shakeTime = 0;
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

  update(camera, bikePos, tangent, rightVector, speedRatio, lean, isAirborne, verticalOffset, delta) {
    if (!this.initialized) {
      this.camHeading.copy(tangent);
      this.initialized = true;
    }

    // Cam heading tracks tangent with corner look-ahead
    const targetCamHeading = new THREE.Vector3()
      .copy(tangent)
      .addScaledVector(rightVector, lean * 0.18)
      .normalize();

    this.camHeading.lerp(targetCamHeading, Math.min(1.0, delta * 8.0)).normalize();

    // Configuration presets per camera mode
    let followDist = 6.2 + speedRatio * 1.5;
    let camHeight = 3.0 + speedRatio * 0.35;
    let lookAhead = 24.0;
    let baseFov = 60;

    if (this.mode === 1) {
      // Close Chase
      followDist = 4.4 + speedRatio * 0.8;
      camHeight = 2.1 + speedRatio * 0.2;
      lookAhead = 18.0;
      baseFov = 65;
    } else if (this.mode === 2) {
      // Far Panoramic
      followDist = 9.8 + speedRatio * 2.0;
      camHeight = 4.6 + speedRatio * 0.6;
      lookAhead = 32.0;
      baseFov = 54;
    } else if (this.mode === 3) {
      // First-Person / Helmet Cam
      followDist = -0.15;
      camHeight = 1.35;
      lookAhead = 26.0;
      baseFov = 75;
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

    // Smooth spring lag
    this.camPos.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1.0, delta * 12.0));

    // Impact & terrain shake decay
    if (this.shakeIntensity > 0.001) {
      this.shakeTime += delta * 42.0;
      const shakeOffsetX = (Math.sin(this.shakeTime * 1.3) * this.shakeIntensity) * 0.25;
      const shakeOffsetY = (Math.cos(this.shakeTime * 1.7) * this.shakeIntensity) * 0.25;
      camera.position.set(this.camPos.x + shakeOffsetX, this.camPos.y + shakeOffsetY, this.camPos.z);
      this.shakeIntensity = THREE.MathUtils.lerp(this.shakeIntensity, 0, delta * 4.5);
    } else {
      camera.position.copy(this.camPos);
    }

    // Look at target ahead on road
    const lookTarget = new THREE.Vector3(
      bikePos.x + this.camHeading.x * lookAhead,
      bikePos.y + 1.25,
      bikePos.z + this.camHeading.z * lookAhead
    );

    camera.lookAt(lookTarget);

    // Roll lean camera subtly into turn for visceral sense of speed
    camera.rotateZ(lean * 0.09);

    // Dynamic FOV with speed & airtime
    const targetFov = baseFov + speedRatio * 18.0 + (isAirborne ? 6.0 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, delta * 6.0);
    camera.updateProjectionMatrix();
  }
}

export const racingCamera = new RacingCamera();
