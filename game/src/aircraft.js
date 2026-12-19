// Player aircraft: a cream-and-crimson low-wing tourer built from geometry.
// Local space: nose -Z, right wing +X, up +Y. Origin at centre of gravity.
SR.aircraft = (function () {
  const hex = SR.hex;
  const CREAM = hex('#f6eeda'), RED = hex('#c2332b'), DARK = hex('#2b2f36');
  const GLASS = hex('#9fd4e8'), METAL = hex('#9aa2ac'), TYRE = hex('#1c1e22');

  function buildBody() {
    const g = new SR.Geo();
    // Fuselage: tapered tube sections, spinner to tail cone.
    const secs = [
      [[0, 0.05, -4.55], 0.16], [[0, 0.05, -4.15], 0.62], [[0, 0.12, -3.2], 0.86],
      [[0, 0.22, -1.6], 0.95], [[0, 0.3, 0.2], 0.92], [[0, 0.42, 1.9], 0.72],
      [[0, 0.62, 3.4], 0.44], [[0, 0.78, 4.55], 0.16]
    ];
    for (let i = 0; i < secs.length - 1; i++)
      g.tube(secs[i][0], secs[i + 1][0], secs[i][1], secs[i + 1][1],
             i === 0 ? RED : CREAM, 0, 14, 0.92);
    // Crimson cheatline stripes along both flanks.
    for (const sx of [-1, 1]) {
      g.box([sx * 0.88, 0.02, -0.4], [0.1, 0.34, 5.6], RED, 0, 0);
      g.box([sx * 0.8, 0.34, -0.4], [0.1, 0.12, 5.6], hex('#e8a33a'), 0, 0);
    }
    // Engine cowling intakes + exhaust stubs.
    for (const sx of [-1, 1]) {
      g.box([sx * 0.45, -0.28, -4.05], [0.5, 0.42, 0.5], DARK, 0, 0);
      g.tube([sx * 0.7, -0.55, -3.4], [sx * 0.85, -0.72, -2.7], 0.09, 0.09, METAL, 0, 6);
    }
    // Bubble canopy with frame pillars.
    g.sphere([0, 0.78, -0.55], 0.82, GLASS, 0.35, 14, 0.78);
    g.box([0, 1.32, -0.55], [0.14, 0.3, 1.7], RED, 0, 0);
    for (const sx of [-1, 1]) g.box([sx * 0.72, 0.72, -0.55], [0.12, 0.55, 1.9], RED, 0, 0);
    // Pilot silhouette (head + shoulders) so the cockpit reads as occupied.
    g.sphere([0, 0.92, -0.25], 0.3, hex('#3a4a63'), 0, 10);
    g.box([0, 0.45, -0.1], [0.72, 0.7, 0.55], hex('#5a4632'), 0, 0);
    // Headset band.
    g.box([0, 1.08, -0.25], [0.66, 0.14, 0.3], DARK, 0, 0);

    // Main wing: tapered planform, slight dihedral via two half-wings,
    // crimson tips, aileron/flap panel lines as thin dark strips.
    for (const sx of [-1, 1]) {
      const root = 0.55, tip = 5.9, lead = -1.55, trail = 0.75;
      const plan = [[sx * root, lead], [sx * tip, lead + 0.85],
                    [sx * tip, trail - 0.55], [sx * root, trail]];
      // prism() wants a consistent winding; mirror order for the left wing.
      g.prism(sx > 0 ? plan : plan.slice().reverse(), -0.28, 0.17, CREAM, hex('#e2d6ba'));
      const tipPlan = [[sx * 4.9, lead + 0.62], [sx * tip, lead + 0.85],
                       [sx * tip, trail - 0.55], [sx * 4.9, trail - 0.32]];
      g.prism(sx > 0 ? tipPlan : tipPlan.slice().reverse(), -0.27, 0.19, RED, RED);
      g.box([sx * 3.1, -0.16, 0.28], [4.4, 0.05, 0.09], DARK, 0, sx * 0.06);
      // Roundel on each wing top.
      g.tube([sx * 3.6, -0.14, -0.45], [sx * 3.6, -0.1, -0.45], 0.62, 0.62, RED, 0, 16);
      g.tube([sx * 3.6, -0.09, -0.45], [sx * 3.6, -0.06, -0.45], 0.34, 0.34, CREAM, 0, 16);
      g.tube([sx * 3.6, -0.05, -0.45], [sx * 3.6, -0.03, -0.45], 0.16, 0.16, hex('#2b4a7a'), 0, 12);
    }
    // Tailplane + fin + rudder stripes.
    g.prism([[-2.15, 3.55], [2.15, 3.55], [1.85, 4.75], [-1.85, 4.75]], 0.72, 0.13, CREAM, hex('#e2d6ba'));
    for (const sx of [-1, 1])
      g.prism([[sx * 1.55, 3.66], [sx * 2.15, 3.55], [sx * 1.85, 4.75], [sx * 1.5, 4.62]],
              0.73, 0.15, RED, RED);
    // Vertical fin as extruded side profile (thin boxes stepped).
    const finProfile = [[3.1, 0.75, 1.9], [3.7, 1.5, 1.5], [4.15, 2.15, 1.05], [4.5, 2.5, 0.62]];
    for (const [z, y, len] of finProfile)
      g.box([0, y, z], [0.16, 0.85, len], RED, 0, 0);
    g.box([0, 2.62, 4.45], [0.2, 0.3, 0.7], CREAM, 0, 0);
    // Registration-style tail band + antenna mast + wire.
    g.box([0, 0.95, 4.62], [0.5, 0.5, 0.08], DARK, 0, 0);
    g.tube([0, 1.15, 0.9], [0, 1.85, 1.15], 0.045, 0.03, DARK, 0, 5);
    g.tube([0, 1.85, 1.15], [0, 2.55, 4.3], 0.016, 0.016, DARK, 0, 4);
    // Navigation lights: port red, starboard green, tail white strobe.
    g.sphere([-5.95, -0.2, -0.55], 0.17, hex('#ff3b30'), 2.2, 8);
    g.sphere([5.95, -0.2, -0.55], 0.17, hex('#2bff6a'), 2.2, 8);
    g.sphere([0, 0.85, 4.72], 0.15, hex('#ffffff'), 2.2, 8);
    g.sphere([0, 2.85, 4.45], 0.14, hex('#ff3b30'), 2.0, 8); // beacon
    return g;
  }

  function buildProp() {
    const g = new SR.Geo();
    // Two blades with yellow tips + spinner; rotated about Z each frame.
    for (const a of [0, Math.PI]) {
      const dx = Math.sin(a), dy = Math.cos(a);
      g.box([dx * 1.05, dy * 1.05, 0], [0.34, 2.1, 0.09], DARK, 0, 0);
      g.box([dx * 1.92, dy * 1.92, 0], [0.36, 0.42, 0.1], hex('#f2c230'), 0.15, 0);
    }
    g.tube([0, 0, 0.28], [0, 0, -0.42], 0.34, 0.05, RED, 0, 12);
    return g;
  }

  function buildGear() {
    const g = new SR.Geo();
    for (const sx of [-1, 1]) {
      g.tube([sx * 1.35, -0.35, -0.7], [sx * 1.75, -1.85, -0.55], 0.11, 0.11, METAL, 0, 7);
      g.box([sx * 1.78, -1.35, -0.55], [0.3, 1.15, 0.85], RED, 0, 0); // spat fairing
      g.tube([sx * 1.58, -2.05, -0.55], [sx * 1.95, -2.05, -0.55], 0.42, 0.42, TYRE, 0, 14);
      g.tube([sx * 1.56, -2.05, -0.55], [sx * 1.97, -2.05, -0.55], 0.2, 0.2, METAL, 0, 10);
    }
    g.tube([0, -0.55, -3.15], [0, -1.8, -3.3], 0.09, 0.09, METAL, 0, 7);
    g.tube([-0.16, -2.02, -3.32], [0.16, -2.02, -3.32], 0.34, 0.34, TYRE, 0, 12);
    return g;
  }

  // Translucent prop disc (drawn with alpha when the engine is turning).
  function buildPropDisc() {
    const g = new SR.Geo();
    const seg = 28;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      g.tri([0, 0, 0],
            [Math.cos(a0) * 2.12, Math.sin(a0) * 2.12, 0],
            [Math.cos(a1) * 2.12, Math.sin(a1) * 2.12, 0],
            hex('#cfd6dd'), 0.1);
    }
    return g;
  }

  return { buildBody, buildProp, buildGear, buildPropDisc };
})();
