# 🏍️ Bajaj Dashain Racing – Ring Road Koteshwor (3D WebGL / Three.js)

An authentic, production-grade 3D arcade-sim motorcycle racing game set along the Kathmandu Ring Road circuit in Nepal, featuring Bajaj Pulsar 220F, NS200, and Dominar 400.

---

## 🛠️ Refactored Architecture & Modular Engine

The codebase has been refactored into high-performance, single-responsibility modules:

1. **`physics.js` (`src/utils/physics.js`)**:
   - Cannon-es rigid-body chassis & 1/120s fixed timestep physics accumulator.
   - Dual-wheel spring-damper suspension raycasting (compression, travel, damping).
   - Engine torque-by-RPM curve, 6-speed automatic transmission with quick-shifter delay and rev-limiter.
   - Aerodynamic drag ($0.5 \cdot \rho \cdot C_d \cdot A \cdot v^2$), downforce, and front/rear brake bias.
   - Pacejka-inspired slip curve: lateral drift, counter-steering, gyro stabilization, and low-side lean limits.
   - Ballistic flight aerodynamics & landing quality analyzer (`PERFECT`, `GOOD`, `ROUGH`, `CRASH`).

2. **`bike.jsx` (`src/utils/bike.jsx`)**:
   - Bike entity controller, wheel rotation, rider posture IK, and exhaust flame / nitro VFX.
   - Friction spark emitters on aggressive corner scraping.
   - State machine: `idle`, `accelerate`, `lean`, `wheelie`, `airborne`, `scrape`, `crash`.

3. **`camera.js` (`src/utils/camera.js`)**:
   - Smooth spring-arm chase camera with speed-dependent lag.
   - Dynamic FOV expansion ($60^\circ \to 85^\circ$) with acceleration and airtime.
   - 4 Camera modes: **Chase**, **Close**, **Far**, and **First-Person Helmet Cam** (Toggle with `C`).
   - Impact landing shake and crash wobble.

4. **`world.jsx` (`src/utils/world.jsx`)**:
   - Himalayan panoramic mountain terrain with snow peaks and atmospheric fog.
   - PBR asphalt highway with concrete curbs, sidewalks, and yellow divider.
   - Roadside Newari pagoda temples, suburban houses, wooden utility poles, and hanging cables.
   - Dashain swings (*Linge Ping*), kites, and pedestrian bridges.

5. **`effects.jsx` (`src/utils/effects.jsx`)**:
   - Custom GLSL radial speed streak & blur shader replacing flat speed lines.
   - Friction spark particle systems for lean-angle scraping.
   - Dynamic screen vignette and motion cues.

6. **`audio.js` (`src/utils/audio.js`)**:
   - Multi-oscillator Web Audio engine with real-time RPM-based pitch layers.
   - Dual-tone musical Nepali highway horn fanfare.
   - Gear shift exhaust pops, tire squeal, and wind roar scaling quadratically with speed.

7. **`hud.jsx` (`src/utils/hud.jsx`)**:
   - Animated SVG Kathmandu Ring Road minimap with live checkpoint tracking.
   - Real-time tachometer (RPM bar, redline alert, current gear).
   - On-screen touch controls for mobile & tablet.
   - Live **`lil-gui`** physics tuning panel (Toggle with `~` or `F1`).

---

## 🎮 Controls

| Key / Input | Action |
|---|---|
| **W / Up Arrow** | Throttle (Accelerate) |
| **S / Down Arrow** | Brakes (Front/Rear combined split) |
| **A / Left Arrow** | Steer Left (Counter-steering lean) |
| **D / Right Arrow** | Steer Right (Counter-steering lean) |
| **Space / Shift** | Stunt Wheelie (1st & 2nd gear) |
| **H** | Nepali Highway Musical Horn |
| **C** | Cycle Camera (Chase / Close / Far / Helmet) |
| **~ or F1** | Toggle Live `lil-gui` Physics Tuning Panel |
| **Touch Controls** | On-screen D-Pad & Throttle buttons |

---

## ⚙️ Physics Tunables & Constants

You can adjust these live in-game using the debug panel (`~` or `F1`), or in `physics.js`:
- `chassisMass`: 165 kg
- `suspensionStiffness`: 42,000 N/m
- `suspensionDamping`: 3,200 Ns/m
- `dragCoeff`: 0.38
- `downforceCoeff`: 0.22
- `tireGripAsphalt`: 1.15
- `maxLeanAngle`: 0.78 rad (~45°)
