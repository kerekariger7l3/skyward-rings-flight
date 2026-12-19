// Skyward Rings — Dawn Patrol. Original game, no external assets.
// Global namespace shared by the classic scripts loaded from index.html.
window.SR = window.SR || {};
SR.CONFIG = {
  worldSize: 4200,          // terrain extent in metres (square)
  waterY: 0,
  runway: { x: 0, z: 0, halfWidth: 15, halfLength: 280, elevation: 6, headingDeg: 360 },
  stallSpeedKt: 48,
  maxSpeedKt: 185,
  ringRadius: 26,
  // 8 rings in mission order: position + the heading you fly through them on.
  rings: [
    { x: 0,    y: 175, z: -620,  heading: 0   },
    { x: -560, y: 232, z: -700,  heading: 315 },
    { x: -980, y: 332, z: -560,  heading: 270 },
    { x: -1080,y: 380, z: -120,  heading: 180 },
    { x: -760, y: 300, z: 520,   heading: 135 },
    { x: -120, y: 240, z: 900,   heading: 90  },
    { x: 560,  y: 300, z: 760,   heading: 45  },
    { x: 720,  y: 210, z: 60,    heading: 0   }
  ],
  sunDir: [-0.55, 0.38, -0.74], // normalised in render; golden hour from NW
  colors: {
    skyTop: [0.16, 0.34, 0.62], skyHorizon: [0.98, 0.72, 0.45],
    fog: [0.93, 0.72, 0.52], sun: [1.0, 0.82, 0.58]
  }
};
SR.clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
SR.lerp = (a, b, t) => a + (b - a) * t;
SR.deg = r => r * 180 / Math.PI;
SR.rad = d => d * Math.PI / 180;
// Deterministic RNG so terrain, props and screenshot poses never change.
SR.rng = function (seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};
