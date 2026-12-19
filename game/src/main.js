// Skyward Rings — Dawn Patrol: game loop, mission logic, cameras.
// Take off, thread 8 rings in order, land back on the strip.
(function () {
  const C = SR.CONFIG, F = SR.flight;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const shotId = params.get('shot');

  let state, mission, particles, mode; // menu | flying | paused | help | ended
  let prevMode = 'menu';
  let cameraMode = 0; // 0 chase, 1 cockpit, 2 orbit
  let assist = true, clock = 0, missionTime = 0, score = 0;
  let message = '', messageUntil = 0, sun = SR.shots.GOLDEN();
  let camPos = [30, 18, 300], camTarget = [0, 10, 200], shake = 0;
  let shotFrames = 0;

  function reset(pose) {
    state = F.newState();
    mission = { nextRing: 0, tookOff: false, finished: false };
    particles = [];
    missionTime = 0; score = 0; message = '';
    if (pose) {
      Object.assign(state, pose.state);
      state.pos = pose.state.pos.slice();
      mission.nextRing = pose.nextRing;
      mission.tookOff = true;
      missionTime = pose.time; score = pose.score;
      sun = pose.sun();
    } else {
      sun = SR.shots.GOLDEN();
    }
    // Snap the chase camera behind the aircraft.
    const f = F.forward(state.heading, 0);
    camPos = [state.pos[0] - f[0] * 27, state.pos[1] + 8, state.pos[2] - f[2] * 27];
    camTarget = state.pos.slice();
  }

  function say(text, secs) { message = text; messageUntil = clock + (secs || 2.6); }

  function burst(pos, color, n) {
    for (let i = 0; i < (n || 90); i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1);
      const sp = 9 + Math.random() * 17;
      particles.push({
        p: pos.slice(),
        v: [Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp],
        c: color, size: 1.6 + Math.random() * 2.2, life: 1.15
      });
    }
  }

  function endMission(won, title, text) {
    mode = 'ended';
    mission.finished = won;
    const maxScore = 8000 + 1000 + 1800;
    const grade = won ? F.missionGrade(score, maxScore) : '✕';
    let best = 0;
    try {
      best = parseInt(localStorage.getItem('skyward-best') || '0', 10);
      if (won && score > best) { best = score; localStorage.setItem('skyward-best', String(best)); }
    } catch (e) { /* storage unavailable: play on */ }
    $('endKicker').textContent = won ? 'MISSION COMPLETE' : 'MISSION OVER';
    $('endTitle').textContent = title;
    $('endGrade').textContent = grade;
    $('endGrade').style.display = won ? 'block' : 'none';
    $('endText').textContent = text;
    const t = Math.floor(missionTime);
    $('endStats').innerHTML =
      '<div><b>' + score.toLocaleString('en-US') + '</b>score</div>' +
      '<div><b>' + Math.min(mission.nextRing, 8) + ' / 8</b>rings</div>' +
      '<div><b>' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + '</b>time</div>' +
      '<div><b>' + (best ? best.toLocaleString('en-US') : '—') + '</b>best</div>';
    $('endcard').classList.remove('hidden');
    if (won) SR.audio.fanfare(); else SR.audio.crash();
  }

  function startFlying() {
    SR.audio.init();
    $('menu').classList.add('hidden');
    $('endcard').classList.add('hidden');
    mode = 'flying';
    say('Full throttle — Shift!', 3);
  }

  function handleActions() {
    for (const code of SR.input.takeActions()) {
      if (code === 'Enter' && (mode === 'menu' || mode === 'ended')) {
        if (mode === 'ended') reset();
        startFlying();
      } else if (code === 'KeyR' && mode !== 'menu') {
        reset(); $('paused').classList.add('hidden'); $('help').classList.add('hidden');
        startFlying();
      } else if (code === 'KeyP' && (mode === 'flying' || mode === 'paused')) {
        mode = mode === 'flying' ? 'paused' : 'flying';
        $('paused').classList.toggle('hidden', mode !== 'paused');
      } else if (code === 'KeyH') {
        if (mode === 'help') { mode = prevMode; $('help').classList.add('hidden'); }
        else { prevMode = mode; mode = 'help'; $('help').classList.remove('hidden'); }
      } else if (code === 'KeyC') {
        cameraMode = (cameraMode + 1) % 3;
        say(['Chase camera', 'Cockpit camera', 'Orbit camera'][cameraMode], 1.6);
      } else if (code === 'KeyT') {
        say(SR.input.toggleMouseSteer() ? 'Mouse steering ON' : 'Mouse steering OFF', 1.8);
      } else if (code === 'KeyM') {
        say(SR.audio.toggleMute() ? 'Sound muted' : 'Sound on', 1.4);
      } else if (code === 'KeyG' && mode === 'flying') {
        state.gearDown = !state.gearDown;
        say(state.gearDown ? 'Gear DOWN' : 'Gear UP', 1.6);
      } else if (code === 'KeyF' && mode === 'flying') {
        state.flaps = (state.flaps + 1) % 3;
        say('Flaps ' + (state.flaps * 20) + '°', 1.6);
      } else if (code === 'KeyL') {
        assist = !assist;
        say('Flight assist ' + (assist ? 'ON' : 'OFF'), 1.6);
      }
    }
  }

  function stepGame(dt) {
    const input = SR.input.poll();
    input.assist = assist;
    // Gentle sea-breeze gusts, stronger with altitude.
    const gust = Math.min(state.pos[1] / 260, 1);
    input.wind = [Math.sin(clock * 0.37) * 2.6 * gust + 1.6,
                  Math.cos(clock * 0.29) * 2.0 * gust];
    const prevPos = state.pos.slice();
    F.step(state, input, dt,
           { groundY: (x, z) => Math.max(SR.terrain.heightAt(x, z), 0) }, C);
    missionTime += dt;

    if (!mission.tookOff && state.airborneOnce) {
      mission.tookOff = true;
      say('Airborne! Follow the gold beacon to Ring 1', 3.4);
      burst(state.pos, [1, 0.85, 0.45], 40);
    }
    // Ring threading.
    if (mission.nextRing < 8) {
      const ring = C.rings[mission.nextRing];
      if (F.ringPass(prevPos, state.pos, ring, C.ringRadius)) {
        mission.nextRing++;
        score += 1000;
        SR.audio.ringChime(mission.nextRing);
        burst([ring.x, ring.y, ring.z], [1, 0.78, 0.3], 110);
        if (mission.nextRing >= 8) say('All rings! Bring her home — land on the runway', 4);
        else say('Ring ' + mission.nextRing + ' of 8  ·  +1,000', 2.4);
      }
    }
    // Touchdown handling.
    if (state.landed) {
      SR.audio.thump(state.touchdown && state.touchdown.score < 500);
      shake = state.touchdown && state.touchdown.score < 500 ? 0.55 : 0.22;
      if (mission.nextRing >= 8) {
        const timeBonus = Math.max(0, Math.round((420 - missionTime) * 5));
        score += state.touchdown.score + timeBonus;
        burst(state.pos, [0.55, 1, 0.65], 130);
        endMission(true, 'Dawn Patrol Complete',
          state.touchdown.label + ' — landing ' + state.touchdown.score +
          ' pts, time bonus ' + timeBonus + ' pts. The valley is yours, pilot.');
      } else {
        // Landed early: roll out and take off again.
        state.landed = false; state.touchdown = null; state.airborneOnce = false;
        mission.tookOff = false;
        say('Touchdown! ' + (8 - mission.nextRing) + ' rings still out there — take off again', 3.6);
      }
    }
    if (state.crashed) {
      shake = 1;
      burst(state.pos, [1, 0.5, 0.3], 120);
      endMission(false, 'Down in the Valley',
        (state.crashReason || 'You crashed') + '. The dawn patrol flies again — press R.');
    }
    SR.audio.update(state.throttle, state.speedKt, state.stalled);
  }

  function updateCamera(dt, pose) {
    const s = state;
    const fwd = F.forward(s.heading, 0);
    let wantPos, wantTarget;
    if (cameraMode === 1) { // cockpit: over the nose, panel below
      const f3 = F.forward(s.heading, s.pitch);
      wantPos = [s.pos[0] + f3[0] * 0.4, s.pos[1] + 1.75, s.pos[2] + f3[2] * 0.4];
      wantTarget = [s.pos[0] + f3[0] * 120, s.pos[1] + 1.75 + f3[1] * 120,
                    s.pos[2] + f3[2] * 120];
      camPos = wantPos; camTarget = wantTarget;
      return;
    } else if (cameraMode === 2) { // slow orbit
      const a = clock * 0.16;
      wantPos = [s.pos[0] + Math.sin(a) * 42, s.pos[1] + 13, s.pos[2] + Math.cos(a) * 42];
      wantTarget = s.pos.slice();
    } else { // chase: behind and above, looking past the aircraft
      const dist = pose ? pose.camDist : 27, up = pose ? pose.camUp : 8;
      const side = pose && pose.camSide ? pose.camSide : 0;
      const right = [Math.cos(s.heading), 0, Math.sin(s.heading)];
      wantPos = [s.pos[0] - fwd[0] * dist + right[0] * side, s.pos[1] + up,
                 s.pos[2] - fwd[2] * dist + right[2] * side];
      const tUp = pose && pose.camTargetUp != null ? pose.camTargetUp : 1.5;
      wantTarget = [s.pos[0] + fwd[0] * 46, s.pos[1] + tUp, s.pos[2] + fwd[2] * 46];
    }
    // Never let the camera sink into a hillside.
    const floorY = Math.max(SR.terrain.heightAt(wantPos[0], wantPos[2]), 0) + 3.2;
    wantPos[1] = Math.max(wantPos[1], floorY);
    const k = pose ? 1 : Math.min(1, dt * 4.2);
    camPos = camPos.map((v, i) => SR.lerp(v, wantPos[i], k));
    camTarget = camTarget.map((v, i) => SR.lerp(v, wantTarget[i], Math.min(1, dt * 6 + (pose ? 1 : 0))));
    if (shake > 0.01) {
      camPos = camPos.map(v => v + (Math.random() - 0.5) * shake * 1.6);
      shake *= Math.pow(0.02, dt);
    }
  }

  // Project the next ring to screen space for the HUD marker.
  function targetScreen() {
    if (mission.nextRing >= 8) return null;
    const ring = C.rings[mission.nextRing];
    const w = window.innerWidth, h = window.innerHeight;
    const proj = SR.mat4.perspective(SR.rad(62), w / h, 0.5, 12000);
    const view = SR.mat4.lookAt(camPos, camTarget, [0, 1, 0]);
    const vp = SR.mat4.multiply(proj, view);
    const p = [ring.x, ring.y, ring.z];
    const cx = vp[0]*p[0] + vp[4]*p[1] + vp[8]*p[2] + vp[12];
    const cy = vp[1]*p[0] + vp[5]*p[1] + vp[9]*p[2] + vp[13];
    const cw = vp[3]*p[0] + vp[7]*p[1] + vp[11]*p[2] + vp[15];
    if (cw <= 1) return null;
    const dist = SR.vec.len(SR.vec.sub(p, state.pos));
    const x = (cx / cw * 0.5 + 0.5) * w, y = (0.5 - cy / cw * 0.5) * h;
    if (x < -80 || x > w + 80 || y < -80 || y > h + 80) return null;
    return [SR.clamp(x, 60, w - 60), SR.clamp(y, 130, h - 220), dist];
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min((now - last) / 1000, 0.1); // sub-stepped below
    last = now;
    const pose = shotId ? SR.shots.POSES[shotId] : null;
    handleActions();
    if (mode === 'flying' && !pose) {
      // Sub-step for a stable flight model at any refresh rate.
      const steps = Math.max(1, Math.round(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) stepGame(dt / steps);
      clock += dt;
    } else if (mode === 'menu') {
      clock += dt;
      state.propAngle += dt * 2.5; // idle prop tick-over behind the menu
    }
    // Particles.
    if (!pose) {
      for (const p of particles) {
        p.life -= dt;
        p.p = p.p.map((v, i) => v + p.v[i] * dt);
        p.v[1] -= 4.5 * dt;
      }
      particles = particles.filter(p => p.life > 0);
    }
    updateCamera(Math.max(dt, 0.001), pose);
    SR.render.draw({
      camPos, camTarget, fov: 62, time: pose ? 12.5 : clock, sun,
      plane: state, rings: C.rings, nextRing: mission.nextRing,
      shadowY: Math.max(SR.terrain.heightAt(state.pos[0], state.pos[2]), 0),
      gearAnim: state.gearDown ? 1 : 0,
      particles: particles.map(p => ({ p: p.p, c: p.c, size: p.size }))
    });
    SR.hud.draw({
      state, mission, time: missionTime, score, assist,
      targetScreen: targetScreen(),
      message: clock < messageUntil ? message : '',
      warnGear: !state.gearDown && state.pos[1] < 130 && mission.nextRing >= 8
    });
    if (pose && ++shotFrames >= 4) window.__shotReady = true;
  }

  // Boot.
  const pose = shotId ? SR.shots.POSES[shotId] : null;
  reset(pose);
  mode = pose ? 'flying' : 'menu';
  if (pose) {
    $('menu').classList.add('hidden');
  }
  try {
    const best = parseInt(localStorage.getItem('skyward-best') || '0', 10);
    if (best) $('bestScore').textContent = best.toLocaleString('en-US');
  } catch (e) { /* ignore */ }
  SR.render.init($('gl'));
  SR.hud.init($('hud'));
  SR.input.init(() => SR.audio.init());
  $('startBtn').addEventListener('click', startFlying);
  $('againBtn').addEventListener('click', () => { reset(); startFlying(); });
  window.__game = { get state() { return state; }, get mission() { return mission; },
                    get mode() { return mode; } };
  requestAnimationFrame(frame);
})();
