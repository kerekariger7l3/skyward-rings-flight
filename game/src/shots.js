// Deterministic screenshot poses (?shot=1..4): fixed state, fixed clock,
// HUD fully lit, no menu overlay. Each pose keeps the aircraft in frame
// with recognisable terrain and a runway or target ring ahead.
SR.shots = (function () {
  function sun(dir, top, horizon, fog, col, density) {
    return { dir: SR.vec.norm(dir), top, horizon, fog, col, fogDensity: density };
  }
  const GOLDEN = () => sun([-0.55, 0.40, -0.74],
    [0.15, 0.33, 0.62], [0.99, 0.72, 0.44], [0.94, 0.72, 0.51],
    [1.05, 0.80, 0.54], 0.00019);
  const SUNSET = () => sun([-0.62, 0.16, -0.77],
    [0.13, 0.24, 0.52], [1.02, 0.58, 0.34], [0.96, 0.62, 0.44],
    [1.1, 0.68, 0.42], 0.00021);

  // Each pose: partial flight state + mission progress + clock + sun.
  const POSES = {
    1: { // Climbing away from the runway toward Ring 1 over the valley.
      state: { pos: [0, 152, -400], heading: 0, pitch: 0.17, bank: -0.07,
               speedKt: 94, throttle: 0.94, vspeed: 6.5, gearDown: true,
               flaps: 0, onGround: false, airborneOnce: true, propAngle: 0.7 },
      nextRing: 0, time: 41, score: 0, sun: GOLDEN, camDist: 25, camUp: 10, camSide: 17, camTargetUp: 0
    },
    2: { // Banking onto Ring 2 over the northern fields and coast.
      state: { pos: [-348, 248, -488], heading: SR.rad(315), pitch: 0.03,
               bank: 0.58, speedKt: 119, throttle: 0.82, vspeed: 1.2,
               gearDown: false, flaps: 0, onGround: false,
               airborneOnce: true, propAngle: 2.1 },
      nextRing: 1, time: 97, score: 1000, sun: GOLDEN, camDist: 27, camUp: 13, camTargetUp: -4
    },
    3: { // Sunset run over the western peaks toward Ring 3.
      state: { pos: [-642, 348, -437], heading: SR.rad(290), pitch: 0.045,
               bank: -0.3, speedKt: 126, throttle: 0.86, vspeed: 2.4,
               gearDown: false, flaps: 0, onGround: false,
               airborneOnce: true, propAngle: 1.2 },
      nextRing: 2, time: 154, score: 2000, sun: SUNSET, camDist: 26, camUp: 12, camTargetUp: -3
    },
    4: { // Final approach: gear down, flaps set, lit runway ahead.
      state: { pos: [5, 88, 775], heading: 0, pitch: -0.05, bank: 0.03,
               speedKt: 69, throttle: 0.34, vspeed: -2.6, gearDown: true,
               flaps: 1, onGround: false, airborneOnce: true, propAngle: 0.4 },
      nextRing: 8, time: 341, score: 8000, sun: GOLDEN, camDist: 27, camUp: 9
    }
  };
  return { POSES, GOLDEN, SUNSET };
})();
