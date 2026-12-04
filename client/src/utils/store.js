import { audioSystem } from './audio';

export const inputState = {
  left: false,
  right: false,
  gas: false,
  brake: false,
  wheelie: false,
  horn: false,
};

export function clearInputState() {
  inputState.left = false;
  inputState.right = false;
  inputState.gas = false;
  inputState.brake = false;
  inputState.wheelie = false;
  inputState.horn = false;
}

/**
 * Transient mutable telemetry store updated every frame inside useFrame.
 * Read directly by DOM-ref HUD updaters (60 FPS) and 10 Hz React polling,
 * preventing per-frame React re-renders.
 */
export const raceTelemetry = {
  speedKmh: 0,
  gear: 1,
  rpm: 1200,
  maxRpm: 10500,
  lean: 0,
  throttle: 0,
  brake: 0,
  steer: 0,
  driveForce: 0,
  dragForce: 0,
  torque: 0,
  wheelContact: true,
  suspensionLength: '0.32',
  isNitro: false,
  nitroRatio: 0,
  isAirborne: false,
  progress: 0,
  raceTime: 0,
  appRendersPerSec: 0,
};

// Unified single AudioManager / AudioContext shared across Garage and Race
export const engineAudio = audioSystem;
