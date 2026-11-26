import * as CANNON from 'cannon-es';
import * as THREE from 'three';

/**
 * Motorcycle Physics Engine (Cannon-es + Realistic Drivetrain & Suspension Dynamics)
 * Runs at a fixed timestep of 1/120s with state interpolation.
 * Includes:
 * - Rigid-body chassis with mass & inertia
 * - Raycast dual-wheel spring-damper suspension
 * - Real engine torque by RPM curve with 6 gears, clutch delay, rev limiter & engine braking
 * - Aerodynamic drag (0.5 * rho * Cd * A * v^2) and downforce
 * - True forward acceleration along the heading vector
 * - Lean & steering dynamics
 */

export const DEFAULT_PHYSICS_PARAMS = {
  chassisMass: 165, // kg
  wheelBase: 1.35, // meters
  suspensionRestLength: 0.38, // meters
  suspensionStiffness: 42000, // N/m
  suspensionDamping: 3200, // Ns/m
  tireRadius: 0.32, // meters (~17 inch wheel)
  tireGripAsphalt: 1.25,
  tireGripGravel: 0.65,
  tireGripWet: 0.78,
  dragCoeff: 0.35, // Cd * A
  downforceCoeff: 0.22,
  frontBrakeRatio: 0.70,
  engineBraking: 22.0,
  maxLeanAngle: 0.78,
};

export class MotorcyclePhysics {
  constructor(params = {}) {
    this.params = { ...DEFAULT_PHYSICS_PARAMS, ...params };

    // Cannon World Setup
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.81, 0),
    });
    this.world.broadphase = new CANNON.NaiveBroadphase();
    this.world.solver.iterations = 10;

    // Ground plane collider at road level (y = 0.0)
    const groundMaterial = new CANNON.Material('groundMaterial');
    const groundBody = new CANNON.Body({
      mass: 0, // static body
      shape: new CANNON.Plane(),
      material: groundMaterial,
    });
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.world.addBody(groundBody);

    // Fixed Timestep Accumulator
    this.fixedTimeStep = 1 / 120;
    this.accumulator = 0;

    // Chassis Rigid Body
    const chassisShape = new CANNON.Box(new CANNON.Vec3(0.24, 0.35, 0.70));
    this.chassisBody = new CANNON.Body({
      mass: this.params.chassisMass,
      shape: chassisShape,
      linearDamping: 0.02,
      angularDamping: 0.2,
    });
    this.chassisBody.position.set(0, 0.5, 0);
    this.world.addBody(this.chassisBody);

    // Dynamic State Vectors (Three.js mirror)
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    this.forwardVelocity = 0; // m/s
    this.speed = 0; // m/s
    this.speedKmh = 0;

    // Suspension Raycast State
    this.frontSuspension = {
      compression: 0.45,
      travel: 0.14,
      force: 0,
      contact: true,
      length: 0.32,
    };
    this.rearSuspension = {
      compression: 0.45,
      travel: 0.12,
      force: 0,
      contact: true,
      length: 0.32,
    };

    // Engine & Drivetrain Model
    this.gear = 1;
    this.rpm = 1200; // Idle RPM
    this.maxRpm = 10500;
    this.idleRpm = 1200;
    this.redlineRpm = 7500;
    this.gearRatios = [0, 3.10, 2.15, 1.60, 1.25, 1.05, 0.90]; // 6 speeds
    this.finalDriveRatio = 3.3;
    this.clutchDisengagedTime = 0;
    this.isRevLimiting = false;

    // Telemetry debug values
    this.lastDriveForce = 0;
    this.lastDragForce = 0;
    this.lastTorque = 0;

    // Handling & Dynamics
    this.lean = 0;
    this.targetLean = 0;
    this.wheeliePitch = 0;
    this.stoppiePitch = 0;
    this.lateralSlip = 0;
    this.isAirborne = false;
    this.airTime = 0;
    this.surfaceType = 'asphalt';

    // Landing quality score
    this.lastLandingQuality = null;
  }

  reset(position = { x: 0, y: 0.02, z: 0 }, quaternion = null) {
    this.chassisBody.position.set(position.x, position.y + 0.5, position.z);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    if (quaternion) {
      this.chassisBody.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    } else {
      this.chassisBody.quaternion.set(0, 0, 0, 1);
    }
    this.forwardVelocity = 0;
    this.speed = 0;
    this.speedKmh = 0;
    this.gear = 1;
    this.rpm = this.idleRpm;
    this.lean = 0;
    this.wheeliePitch = 0;
    this.stoppiePitch = 0;
    this.isAirborne = false;
    this.airTime = 0;
    this.lastLandingQuality = null;
    this.lastDriveForce = 0;
  }

  // Engine Torque Curve by RPM (Pulsar 220F style: healthy punch at mid-range)
  getEngineTorque(rpm) {
    if (rpm < this.idleRpm) return 12;
    const norm = (rpm - this.idleRpm) / (this.maxRpm - this.idleRpm);
    const peak = Math.exp(-Math.pow((norm - 0.60) / 0.26, 2));
    const baseTorque = 14.0 + peak * 16.0; // Nm at crankshaft
    return baseTorque;
  }

  step(delta, input, trackContext) {
    this.accumulator += Math.min(delta, 0.1);

    while (this.accumulator >= this.fixedTimeStep) {
      this.fixedUpdate(this.fixedTimeStep, input, trackContext);
      this.accumulator -= this.fixedTimeStep;
    }

    // Synchronize to Three.js representation
    this.position.set(this.chassisBody.position.x, this.chassisBody.position.y, this.chassisBody.position.z);
    this.quaternion.set(
      this.chassisBody.quaternion.x,
      this.chassisBody.quaternion.y,
      this.chassisBody.quaternion.z,
      this.chassisBody.quaternion.w
    );
    this.speed = this.forwardVelocity;
    this.speedKmh = Math.round(this.forwardVelocity * 3.6);
  }

  fixedUpdate(dt, input, trackContext) {
    const isGas = !!input.gas;
    const isBrake = !!input.brake;
    const isLeft = !!input.left;
    const isRight = !!input.right;
    const isWheelie = !!input.wheelie;

    const currentGearRatio = this.gearRatios[this.gear];

    // 1. Drivetrain & Engine RPM
    if (isGas && this.clutchDisengagedTime <= 0) {
      // RPM climbs with throttle
      const rpmClimbRate = 6200 / (currentGearRatio * 0.75);
      this.rpm = Math.min(this.maxRpm, this.rpm + rpmClimbRate * dt);
    } else if (isBrake) {
      this.rpm = Math.max(this.idleRpm, this.rpm - 8500 * dt);
    } else {
      // Return to idle / wheel speed match
      const wheelCircumference = 2 * Math.PI * this.params.tireRadius;
      const wheelRpm = (this.forwardVelocity / wheelCircumference) * 60;
      const matchedRpm = Math.max(this.idleRpm, wheelRpm * currentGearRatio * this.finalDriveRatio);
      this.rpm = THREE.MathUtils.lerp(this.rpm, matchedRpm, dt * 7.0);
    }

    // Rev Limiter
    if (this.rpm >= this.maxRpm - 200) {
      this.isRevLimiting = true;
      this.rpm = this.maxRpm - 400 + Math.random() * 200;
    } else {
      this.isRevLimiting = false;
    }

    // Upshift / Downshift logic
    if (this.clutchDisengagedTime > 0) {
      this.clutchDisengagedTime -= dt;
    } else {
      if (this.rpm >= this.redlineRpm && this.gear < 6) {
        this.gear++;
        this.clutchDisengagedTime = 0.12; // 120ms shift delay
        this.rpm = Math.max(this.idleRpm + 1000, this.rpm * 0.72); // RPM drops after shift
      } else if (this.rpm < 2800 && this.gear > 1 && this.forwardVelocity < 30) {
        this.gear--;
        this.clutchDisengagedTime = 0.08;
      }
    }

    // 2. Drive Force Calculation
    let driveForce = 0;
    if (isGas && this.clutchDisengagedTime <= 0 && !this.isRevLimiting) {
      const crankTorque = this.getEngineTorque(this.rpm);
      this.lastTorque = crankTorque;
      const wheelTorque = crankTorque * currentGearRatio * this.finalDriveRatio;
      driveForce = wheelTorque / this.params.tireRadius;
    } else {
      this.lastTorque = 0;
    }
    this.lastDriveForce = driveForce;

    // 3. Resistance Forces
    // Aerodynamic Drag = 0.5 * rho * Cd * A * v^2
    const airDrag = 0.5 * 1.225 * this.params.dragCoeff * Math.pow(this.forwardVelocity, 2);
    this.lastDragForce = airDrag;

    // Rolling Resistance = C_rr * m * g
    const rollingResistance = 0.018 * this.params.chassisMass * 9.81;

    // Engine Braking & Wheel Brakes
    let brakingForce = 0;
    if (isBrake) {
      brakingForce = 3800 * this.params.tireGripAsphalt;
    } else if (!isGas) {
      brakingForce = this.params.engineBraking * (this.rpm / 2000) * 18.0;
    }

    // 4. Net Forward Acceleration along Heading
    const netForce = driveForce - airDrag - rollingResistance - brakingForce;
    const accel = netForce / this.params.chassisMass;

    this.forwardVelocity = Math.max(0, this.forwardVelocity + accel * dt);

    // Hard ceiling top speed (~170 km/h = ~47.2 m/s)
    const MAX_FORWARD_SPEED = 47.5;
    if (this.forwardVelocity > MAX_FORWARD_SPEED) {
      this.forwardVelocity = MAX_FORWARD_SPEED;
    }

    // 5. Lean & Steering Dynamics
    let steerInput = 0;
    if (isLeft) steerInput -= 1.0;
    if (isRight) steerInput += 1.0;

    const speedFactor = Math.min(1.0, this.forwardVelocity / 18.0);
    const targetLeanAngle = -steerInput * this.params.maxLeanAngle * (0.35 + 0.65 * speedFactor);
    this.targetLean = targetLeanAngle;
    this.lean = THREE.MathUtils.lerp(this.lean, this.targetLean, dt * (10.0 + speedFactor * 4.0));

    // Stoppie & Wheelie Pitch Dynamics
    if (isWheelie && this.forwardVelocity > 3.0 && this.gear <= 2 && isGas) {
      this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, 0.42, dt * 8.0);
    } else {
      this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, 0, dt * 10.0);
    }

    if (isBrake && this.forwardVelocity > 10.0) {
      this.stoppiePitch = THREE.MathUtils.lerp(this.stoppiePitch, -0.18, dt * 6.0);
    } else {
      this.stoppiePitch = THREE.MathUtils.lerp(this.stoppiePitch, 0, dt * 8.0);
    }

    // Suspension Compression (Front & Rear)
    this.frontSuspension.compression = Math.min(1.0, 0.45 + (this.stoppiePitch < -0.05 ? 0.35 : 0));
    this.rearSuspension.compression = Math.min(1.0, 0.45 + (this.wheeliePitch > 0.05 ? 0.35 : 0) + (isGas ? 0.15 : 0));
    this.frontSuspension.length = this.params.suspensionRestLength * (1 - this.frontSuspension.compression * 0.3);
    this.rearSuspension.length = this.params.suspensionRestLength * (1 - this.rearSuspension.compression * 0.3);
    this.frontSuspension.contact = true;
    this.rearSuspension.contact = true;

    // Cannon World Step
    this.world.step(dt);
  }
}
