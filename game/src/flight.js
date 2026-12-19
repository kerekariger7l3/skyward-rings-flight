// Flight model + mission scoring. Pure logic (no DOM/WebGL) so the same
// file is unit-tested under Node by tooling/test-flight.js.
// Conventions: heading 0 = north (-Z), clockwise positive. pitch > 0 nose up.
// bank > 0 = right wing down. Speeds in knots at the surface, m/s inside.
(function (root) {
  const KT = 0.514444; // knots -> m/s
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);

  function forward(heading, pitch) {
    const cp = Math.cos(pitch);
    return [Math.sin(heading) * cp, Math.sin(pitch), -Math.cos(heading) * cp];
  }

  function newState() {
    return {
      pos: [0, 8.2, 240], heading: 0, pitch: 0, bank: 0,
      speedKt: 0, throttle: 0, vspeed: 0, // vspeed m/s, + up
      gearDown: true, flaps: 0, onGround: true, stalled: false,
      crashed: false, landed: false, airborneOnce: false, propAngle: 0
    };
  }

  // input: {pitch:-1..1 (pull +), roll:-1..1 (right +), rudder, throttleDelta,
  //         brake:bool, assist:bool, wind:[x,z] m/s}
  // env:   {groundY(x,z) -> terrain height, runway:{...}}
  function step(s, input, dt, env, cfg) {
    if (s.crashed || s.landed) return s;
    dt = Math.min(dt, 0.05);
    s.throttle = clamp(s.throttle + (input.throttleDelta || 0) * dt, 0, 1);
    const v = s.speedKt * KT;
    const authority = clamp(v / 28, 0.15, 1); // controls bite with airspeed

    // --- attitude -------------------------------------------------------
    const targetBank = (input.roll || 0) * 1.05;
    if (input.roll) s.bank += (targetBank - s.bank) * Math.min(1, 3.2 * dt * authority + dt);
    else s.bank += (0 - s.bank) * Math.min(1, (input.assist ? 1.6 : 0.35) * dt);
    s.bank = clamp(s.bank, -1.25, 1.25);

    const stallKt = cfg.stallSpeedKt - s.flaps * 6;
    s.stalled = !s.onGround && s.speedKt < stallKt;
    let pitchRate = (input.pitch || 0) * 0.85 * authority;
    if (s.stalled) pitchRate -= 0.9;                       // nose drops in a stall
    if (s.onGround) pitchRate = clamp(pitchRate, -0.4, s.speedKt > 52 ? 0.55 : 0);
    s.pitch = clamp(s.pitch + pitchRate * dt, -0.85, 0.75);
    if (input.assist && !input.pitch && !s.onGround && !s.stalled)
      s.pitch += (0.02 - s.pitch) * Math.min(1, 0.8 * dt);

    // Coordinated turn + rudder.
    if (!s.onGround && v > 5)
      s.heading += (9.81 * Math.tan(s.bank) / Math.max(v, 18)) * dt;
    s.heading += (input.rudder || 0) * (s.onGround ? 0.55 : 0.22) * dt *
                 (s.onGround ? clamp(s.speedKt / 30, 0, 1) : 1);
    if (s.onGround && s.speedKt > 4) // nose-wheel steering follows bank keys too
      s.heading += (input.roll || 0) * 0.35 * dt * clamp(s.speedKt / 40, 0, 1);

    // --- speed: thrust vs drag vs gravity along flight path -------------
    const thrust = s.throttle * 11.5;                       // m/s^2 at full power
    const drag = 0.0016 * v * v + s.flaps * 0.55 + (s.gearDown ? 0.35 : 0);
    let accel = thrust - drag - 9.81 * Math.sin(s.pitch) * (s.onGround ? 0 : 1);
    if (s.onGround) {
      accel -= 0.55;                                        // rolling friction
      if (input.brake) accel -= 6.5;
      if (s.speedKt < 1 && s.throttle < 0.08) accel = Math.min(accel, 0);
    }
    s.speedKt = clamp(s.speedKt + (accel / KT) * dt, 0, cfg.maxSpeedKt + 40);

    // --- motion ---------------------------------------------------------
    // Rotation: past liftoff speed with the nose up, the wing takes over.
    const liftOff = s.onGround && s.speedKt > 56 - s.flaps * 5 && s.pitch > 0.05;
    const f = forward(s.heading, (s.onGround && !liftOff) ? 0 : s.pitch);
    const prevY = s.pos[1];
    s.pos[0] += (f[0] * v + (input.wind ? input.wind[0] : 0)) * dt;
    s.pos[2] += (f[2] * v + (input.wind ? input.wind[1] : 0)) * dt;
    let vy = f[1] * v;
    if (s.stalled) vy -= (stallKt - s.speedKt) * 0.55;      // mushy sink
    if (!s.onGround || liftOff) s.pos[1] += vy * dt;
    s.vspeed = dt > 0 ? (s.pos[1] - prevY) / dt : 0;
    s.propAngle += dt * (4 + s.throttle * 55);

    // --- ground contact -------------------------------------------------
    const groundY = env.groundY(s.pos[0], s.pos[2]);
    const gearH = 2.2;
    if (s.pos[1] <= groundY + gearH && vy < 1.2) {
      const sink = -Math.min(s.vspeed, vy);
      const onRunway = Math.abs(s.pos[0] - cfg.runway.x) < cfg.runway.halfWidth &&
                       Math.abs(s.pos[2] - cfg.runway.z) < cfg.runway.halfLength;
      if (!s.onGround && s.airborneOnce) {
        // Touchdown moment: grade it, or crash if it was violent.
        if (sink > 7.5 || Math.abs(s.bank) > 0.65 || groundY < 1.5) {
          s.crashed = true; s.crashReason = groundY < 1.5 ? 'Ditched in the sea' :
            (sink > 7.5 ? 'Hit the ground too hard' : 'Wing struck the ground');
        } else if (onRunway) {
          s.touchdown = gradeLanding({
            sinkRate: sink, speedKt: s.speedKt,
            centerOffset: Math.abs(s.pos[0] - cfg.runway.x),
            headingErrorDeg: headingErrorDeg(s.heading, 0)
          });
          s.landed = true;
        } else if (sink > 4.2) {
          s.crashed = true; s.crashReason = 'Rough off-field landing';
        }
        // gentle off-field touchdown: roll out, can take off again
      }
      s.pos[1] = groundY + gearH;
      s.onGround = true;
      if (s.pitch > 0.28) s.pitch = 0.28;
      if (!s.gearDown && s.speedKt > 25) { s.crashed = true; s.crashReason = 'Gear-up landing'; }
    } else if (s.pos[1] > groundY + gearH + 0.6) {
      if (!s.onGround) { /* already flying */ }
      s.onGround = false;
      if (s.speedKt > 55) s.airborneOnce = true;
    }
    if (s.pos[1] < 1.2 && groundY < 1.5) { s.crashed = true; s.crashReason = 'Ditched in the sea'; }
    // Keep the patrol area bounded with a gentle turn-back hint zone.
    s.pos[0] = clamp(s.pos[0], -2600, 2600);
    s.pos[2] = clamp(s.pos[2], -2600, 2600);
    s.pos[1] = Math.min(s.pos[1], 950);
    return s;
  }

  function headingErrorDeg(headingRad, targetRad) {
    let d = (headingRad - targetRad) * 180 / Math.PI;
    d = ((d + 540) % 360) - 180;
    return Math.abs(d);
  }

  // Did the segment prev->next pass through the ring disc?
  function ringPass(prev, next, ring, radius) {
    const n = forward(ring.heading * Math.PI / 180, 0);
    const c = [ring.x, ring.y, ring.z];
    const d0 = (prev[0]-c[0])*n[0] + (prev[1]-c[1])*n[1] + (prev[2]-c[2])*n[2];
    const d1 = (next[0]-c[0])*n[0] + (next[1]-c[1])*n[1] + (next[2]-c[2])*n[2];
    if (d0 === 0 || (d0 > 0) === (d1 > 0)) return false;
    const t = d0 / (d0 - d1);
    const px = prev[0] + (next[0]-prev[0]) * t;
    const py = prev[1] + (next[1]-prev[1]) * t;
    const pz = prev[2] + (next[2]-prev[2]) * t;
    const radial = Math.hypot(px-c[0], py-c[1], pz-c[2]);
    return radial <= radius;
  }

  // Landing quality 0..1000 plus a human label. Pure + unit-tested.
  function gradeLanding(t) {
    let score = 1000;
    score -= Math.max(0, t.sinkRate - 0.8) * 130;          // firm arrivals
    score -= Math.max(0, t.speedKt - 72) * 7;              // hot approaches
    score -= t.centerOffset * 26;                          // off centreline
    score -= Math.max(0, t.headingErrorDeg - 3) * 16;      // crabbed
    score = Math.round(clamp(score, 0, 1000));
    const label = score >= 880 ? 'GREASED IT' : score >= 720 ? 'SMOOTH' :
                  score >= 520 ? 'FIRM' : score >= 300 ? 'ROUGH' : 'SURVIVED IT';
    return { score, label };
  }

  function missionGrade(total, max) {
    const r = max > 0 ? total / max : 0;
    return r >= 0.88 ? 'S' : r >= 0.74 ? 'A' : r >= 0.58 ? 'B' : r >= 0.4 ? 'C' : 'D';
  }

  const api = { KT, forward, newState, step, ringPass, gradeLanding,
                missionGrade, headingErrorDeg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SR = root.SR || {};
  root.SR.flight = api;
})(typeof window !== 'undefined' ? window : globalThis);
