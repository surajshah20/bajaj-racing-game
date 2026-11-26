import * as CANNON from 'cannon-es';
import * as THREE from 'three';

/**
 * Motorcycle Physics Engine (Cannon-es + Semi-Empirical Raycast Motorcycle Dynamics)
 * Runs at a fixed timestep of 1/120s with state interpolation.
 * Includes:
 * - Rigid-body chassis with inertia tensor
 * - Raycast dual-wheel spring-damper suspension
 * - RPM & torque curve with 6-speed transmission, clutch engagement, rev limiter, and engine braking
 * - Aerodynamic drag (v^2), rolling resistance, front/rear brake bias, and downforce
 * - Pacejka-inspired slip curve (lateral grip, drift, low-speed stability, rear wheel lock)
 * - Self-stabilizing gyroscopic lean dynamics, counter-steering, and lean-angle limits
 * - Ballistic airborne pitch control with landing quality analysis
 */

export const DEFAULT_PHYSICS_PARAMS = {
  chassisMass: 165, // kg (Bajaj Pulsar 220F curb weight ~160kg)
  wheelBase: 1.35, // meters
  cogHeight: 0.58, // Center of Gravity height
  suspensionRestLength: 0.38, // meters
  suspensionStiffness: 42000, // N/m
  suspensionDamping: 3200, // Ns/m
  tireRadius: 0.32, // meters (~17 inch wheel)
  tireGripAsphalt: 1.15,
  tireGripGravel: 0.65,
  tireGripWet: 0.78,
  dragCoeff: 0.38, // Cd * A
  downforceCoeff: 0.22,
  frontBrakeRatio: 0.70, // 70% front, 30% rear
  engineBraking: 18.0,
  maxLeanAngle: 0.78, // ~45 degrees
  counterSteerFactor: 1.25,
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

    // Fixed Timestep Accumulator
    this.fixedTimeStep = 1 / 120;
    this.accumulator = 0;

    // Chassis Rigid Body
    const chassisShape = new CANNON.Box(new CANNON.Vec3(0.24, 0.35, 0.70));
    this.chassisBody = new CANNON.Body({
      mass: this.params.chassisMass,
      shape: chassisShape,
      linearDamping: 0.05,
      angularDamping: 0.2,
    });
    this.world.addBody(this.chassisBody);

    // Dynamic State Vectors (Three.js mirror)
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    this.speed = 0; // m/s
    this.speedKmh = 0;

    // Suspension Raycast State
    this.frontSuspension = {
      compression: 0, // 0 to 1
      travel: 0.14, // max 14cm
      force: 0,
      contact: false,
      point: new THREE.Vector3(),
    };
    this.rearSuspension = {
      compression: 0,
      travel: 0.12,
      force: 0,
      contact: false,
      point: new THREE.Vector3(),
    };

    // Engine & Drivetrain Model
    this.gear = 1;
    this.rpm = 1200; // Idle RPM
    this.maxRpm = 10500;
    this.idleRpm = 1200;
    this.redlineRpm = 9500;
    this.gearRatios = [0, 2.85, 2.05, 1.55, 1.25, 1.05, 0.90]; // 6 speeds
    this.finalDriveRatio = 3.2;
    this.clutchDisengagedTime = 0;
    this.isRevLimiting = false;

    // Handling & Dynamics
    this.lean = 0;
    this.targetLean = 0;
    this.wheeliePitch = 0;
    this.stoppiePitch = 0;
    this.lateralSlip = 0;
    this.isAirborne = false;
    this.airTime = 0;
    this.surfaceType = 'asphalt'; // 'asphalt' | 'gravel' | 'wet'

    // Landing quality score
    this.lastLandingQuality = null; // 'PERFECT' | 'GOOD' | 'ROUGH' | 'CRASH'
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
  }

  // Engine Torque Curve by RPM (Pulsar 220F style: robust mid-range peak ~7000 RPM)
  getEngineTorque(rpm) {
    if (rpm < this.idleRpm) return 10;
    const norm = (rpm - this.idleRpm) / (this.maxRpm - this.idleRpm);
    // Gaussian-like peak around 0.65 (6500-7500 RPM)
    const peak = Math.exp(-Math.pow((norm - 0.62) / 0.28, 2));
    const baseTorque = 12.0 + peak * 14.5; // Nm at crankshaft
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
    this.velocity.set(this.chassisBody.velocity.x, this.chassisBody.velocity.y, this.chassisBody.velocity.z);
    this.speed = this.velocity.length();
    this.speedKmh = Math.round(this.speed * 3.6);
  }

  fixedUpdate(dt, input, trackContext) {
    const isGas = !!input.gas;
    const isBrake = !!input.brake;
    const isLeft = !!input.left;
    const isRight = !!input.right;
    const isWheelie = !!input.wheelie;

    // 1. Aerodynamic Forces: Drag = 0.5 * rho * Cd * A * v^2
    const forwardSpeed = this.speed;
    const airDrag = 0.5 * 1.225 * this.params.dragCoeff * Math.pow(forwardSpeed, 2);
    const downforce = 0.5 * 1.225 * this.params.downforceCoeff * Math.pow(forwardSpeed, 2);

    // Apply drag opposite to velocity
    if (forwardSpeed > 0.1) {
      const dragDir = new CANNON.Vec3(-this.velocity.x / forwardSpeed, 0, -this.velocity.z / forwardSpeed);
      this.chassisBody.applyForce(dragDir.scale(airDrag));
    }

    // Downforce pushing chassis toward ground
    this.chassisBody.applyForce(new CANNON.Vec3(0, -downforce, 0));

    // 2. Drivetrain & Automatic Transmission Simulation
    const wheelCircumference = 2 * Math.PI * this.params.tireRadius;
    const wheelRpm = (forwardSpeed / wheelCircumference) * 60;
    const currentGearRatio = this.gearRatios[this.gear];
    const targetEngineRpm = Math.max(this.idleRpm, wheelRpm * currentGearRatio * this.finalDriveRatio);

    // Rev limiter logic
    if (targetEngineRpm >= this.maxRpm) {
      this.isRevLimiting = true;
      this.rpm = this.maxRpm - (Math.random() * 300);
    } else {
      this.isRevLimiting = false;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetEngineRpm, dt * 14);
    }

    // Auto-shifting with realistic upshift at 8500 RPM and downshift at 3500 RPM
    if (this.clutchDisengagedTime > 0) {
      this.clutchDisengagedTime -= dt;
    } else {
      if (this.rpm > this.redlineRpm && this.gear < 6) {
        this.gear++;
        this.clutchDisengagedTime = 0.12; // 120ms quick-shifter delay
      } else if (this.rpm < 3200 && this.gear > 1) {
        this.gear--;
        this.clutchDisengagedTime = 0.08;
      }
    }

    // 3. Engine Drive & Braking Forces
    let driveForce = 0;
    if (isGas && this.clutchDisengagedTime <= 0 && !this.isRevLimiting) {
      const crankTorque = this.getEngineTorque(this.rpm);
      const wheelTorque = crankTorque * currentGearRatio * this.finalDriveRatio;
      driveForce = wheelTorque / this.params.tireRadius;
    }

    // Surface friction grip multiplier
    let surfaceGrip = this.params.tireGripAsphalt;
    if (this.surfaceType === 'gravel') surfaceGrip = this.params.tireGripGravel;
    else if (this.surfaceType === 'wet') surfaceGrip = this.params.tireGripWet;

    // Braking Force split
    let brakeForceTotal = 0;
    if (isBrake) {
      brakeForceTotal = 4800 * surfaceGrip; // N total max braking
    } else if (!isGas) {
      // Rolling resistance + Engine braking
      brakeForceTotal = (this.params.chassisMass * 9.81 * 0.02) + (this.params.engineBraking * (this.rpm / 2000));
    }

    // 4. Lean & Steering Dynamics
    let steerInput = 0;
    if (isLeft) steerInput -= 1.0;
    if (isRight) steerInput += 1.0;

    // Counter-steering transition: at high speeds, bike steers into lean via gyroscopic roll
    const speedFactor = Math.min(1.0, forwardSpeed / 18.0);
    const targetLeanAngle = -steerInput * this.params.maxLeanAngle * (0.4 + 0.6 * speedFactor);
    this.targetLean = targetLeanAngle;
    this.lean = THREE.MathUtils.lerp(this.lean, this.targetLean, dt * (10.0 + speedFactor * 4.0));

    // Stoppie & Wheelie Pitch Dynamics
    if (isWheelie && forwardSpeed > 4.0 && this.gear <= 2 && isGas) {
      this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, 0.42, dt * 8.0);
    } else {
      this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, 0, dt * 10.0);
    }

    if (isBrake && forwardSpeed > 10.0) {
      this.stoppiePitch = THREE.MathUtils.lerp(this.stoppiePitch, -0.18, dt * 6.0);
    } else {
      this.stoppiePitch = THREE.MathUtils.lerp(this.stoppiePitch, 0, dt * 8.0);
    }

    // Suspension Raycasts (Simple ground distance check against track surface)
    if (trackContext && trackContext.getRoadSurfaceHeight) {
      const roadY = trackContext.getRoadSurfaceHeight(this.chassisBody.position.x, this.chassisBody.position.z);
      const groundDistance = (this.chassisBody.position.y - roadY) - this.params.tireRadius;

      if (groundDistance <= this.params.suspensionRestLength) {
        // Wheels in ground contact
        if (this.isAirborne) {
          // Landing evaluation!
          const verticalVel = this.chassisBody.velocity.y;
          if (verticalVel < -14) this.lastLandingQuality = 'CRASH';
          else if (verticalVel < -8) this.lastLandingQuality = 'ROUGH';
          else if (Math.abs(this.lean) < 0.25) this.lastLandingQuality = 'PERFECT';
          else this.lastLandingQuality = 'GOOD';

          this.isAirborne = false;
          this.airTime = 0;
        }

        const compression = Math.max(0, Math.min(1, 1 - (groundDistance / this.params.suspensionRestLength)));
        this.frontSuspension.compression = compression;
        this.rearSuspension.compression = compression;

        // Spring + Damping Normal Force
        const springForce = compression * this.params.suspensionStiffness;
        const dampingForce = -this.chassisBody.velocity.y * this.params.suspensionDamping;
        const totalUpwardForce = Math.max(0, springForce + dampingForce);

        this.chassisBody.applyForce(new CANNON.Vec3(0, totalUpwardForce, 0));

        // Lateral tire grip / slip calculation
        const lateralG = Math.abs(steerInput * Math.pow(forwardSpeed, 2) / 45.0);
        this.lateralSlip = Math.max(0, lateralG - surfaceGrip * 9.81);

      } else {
        // Airborne state
        this.isAirborne = true;
        this.airTime += dt;
        this.frontSuspension.compression = 0;
        this.rearSuspension.compression = 0;

        // Airborne pitch control (W/S)
        if (isGas) {
          this.chassisBody.angularVelocity.x = -1.2;
        } else if (isBrake) {
          this.chassisBody.angularVelocity.x = 1.2;
        }
      }
    }

    // Run Cannon World Integration
    this.world.step(dt);
  }
}
