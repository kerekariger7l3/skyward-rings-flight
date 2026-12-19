// Canvas2D overlay: digital ALT/SPD/HDG readouts, compass tape, mission
// checklist, minimap, target marker and a backlit six-gauge instrument
// panel (airspeed, attitude, altimeter, heading gyro, VSI, RPM).
SR.hud = (function () {
  let cv, ctx, minimapBase = null;
  const AMBER = '#ffb84d', GREEN = '#7dff9a', CYAN = '#8fe8ff';

  function init(canvas) { cv = canvas; ctx = cv.getContext('2d'); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(cv.clientWidth * dpr), h = Math.floor(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w: cv.clientWidth, h: cv.clientHeight, dpr };
  }

  function panel(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = 'rgba(10,16,24,0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,184,77,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || 600) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function gauge(cx, cy, r, label, drawFace) {
    // Bezel + backlit face.
    const grad = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.2, cx, cy, r);
    grad.addColorStop(0, '#2c3440'); grad.addColorStop(1, '#10151d');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#454f5e'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,184,77,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.clip();
    drawFace(cx, cy, r - 5);
    ctx.restore();
    text(label, cx, cy + r + 13, 11, AMBER, 'center', 700);
  }
  function ticks(cx, cy, r, count, a0, a1, majorEvery, labelFn) {
    for (let i = 0; i <= count; i++) {
      const a = a0 + (a1 - a0) * i / count;
      const major = i % majorEvery === 0;
      const r1 = r - (major ? 13 : 8);
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
      ctx.lineTo(cx + Math.sin(a) * (r - 3), cy - Math.cos(a) * (r - 3));
      ctx.strokeStyle = major ? '#f2ead8' : 'rgba(242,234,216,0.55)';
      ctx.lineWidth = major ? 2.2 : 1.2;
      ctx.stroke();
      if (major && labelFn)
        text(labelFn(i), cx + Math.sin(a) * (r - 24), cy - Math.cos(a) * (r - 24),
             11, '#f2ead8', 'center', 700);
    }
  }
  function needle(cx, cy, r, angle, color) {
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-3.4, 10); ctx.lineTo(0, -r + 12); ctx.lineTo(3.4, 10);
    ctx.closePath();
    ctx.fillStyle = color || '#ffb84d';
    ctx.shadowColor = 'rgba(255,150,40,0.8)'; ctx.shadowBlur = 7;
    ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#e8e2d2'; ctx.fill();
  }

  function buildMinimapBase(size) {
    minimapBase = document.createElement('canvas');
    minimapBase.width = minimapBase.height = size;
    const c = minimapBase.getContext('2d');
    const N = 72, cell = size / N, extent = 2100;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / N * 2 - 1) * extent, z = (j / N * 2 - 1) * extent;
      const h = SR.terrain.heightAt(x, z);
      c.fillStyle = h < 1 ? '#1d5f74' : h < 4 ? '#d9bd82' : h > 170 ? '#8d8172' :
                    h > 90 ? '#527f3c' : '#79a24e';
      c.fillRect(i * cell, j * cell, cell + 1, cell + 1);
    }
  }

  // view: {state, mission, time, score, targetScreen, message, warnGear, shot}
  function draw(view) {
    const { w, h, dpr } = resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const s = view.state, m = view.mission;
    const altFt = Math.max(0, Math.round(s.pos[1] * 3.28084));
    const spdKt = Math.round(s.speedKt);
    let hdgDeg = Math.round(SR.deg(s.heading)) % 360;
    if (hdgDeg < 0) hdgDeg += 360;
    if (hdgDeg === 0) hdgDeg = 360;

    // --- Top digital readouts: ALT / SPD / HDG (always visible) ----------
    const boxes = [
      ['ALT', altFt.toLocaleString('en-US'), 'ft'],
      ['SPD', String(spdKt), 'kt'],
      ['HDG', String(hdgDeg).padStart(3, '0') + '°', '']
    ];
    const bw = 148, bh = 56, gap = 14, totalW = bw * 3 + gap * 2;
    let bx = (w - totalW) / 2;
    for (const [label, val, unit] of boxes) {
      panel(bx, 12, bw, bh, 10);
      text(label, bx + 34, 26, 13, AMBER, 'center', 800);
      text(val, bx + bw / 2 + 8, 46, 27, '#ffffff', 'center', 800);
      if (unit) text(unit, bx + bw - 20, 50, 13, CYAN, 'center', 700);
      bx += bw + gap;
    }
    // Compass tape under the readouts.
    const tapeW = 440, tapeX = (w - tapeW) / 2, tapeY = 76;
    panel(tapeX, tapeY, tapeW, 30, 8);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(tapeX + 2, tapeY + 2, tapeW - 4, 26, 7); ctx.clip();
    const pxPerDeg = 3.2;
    for (let d = -80; d <= 80; d += 5) {
      let deg = (hdgDeg + d) % 360; if (deg < 0) deg += 360;
      const x = w / 2 + d * pxPerDeg;
      const card = { 0: 'N', 360: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
      if (card) text(card, x, tapeY + 15, 14, card.length === 1 ? AMBER : '#d8e2ee', 'center', 800);
      else if (deg % 30 === 0) text(String(deg / 10), x, tapeY + 15, 12, '#aebdd0', 'center', 700);
      else { ctx.fillStyle = 'rgba(200,215,235,0.6)'; ctx.fillRect(x - 0.7, tapeY + 20, 1.4, 7); }
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(w / 2 - 7, tapeY + 1); ctx.lineTo(w / 2 + 7, tapeY + 1); ctx.lineTo(w / 2, tapeY + 10);
    ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();

    // --- Mission checklist (left) ------------------------------------------
    const cx0 = 16, cy0 = 84;
    panel(cx0, cy0, 218, 148, 12);
    text('DAWN PATROL', cx0 + 109, cy0 + 20, 15, AMBER, 'center', 800);
    const rows = [
      ['Take off', m.tookOff],
      ['Rings  ' + Math.min(m.nextRing, 8) + ' / 8', m.nextRing >= 8],
      ['Land on runway', m.finished]
    ];
    rows.forEach(([label, done], i) => {
      const y = cy0 + 50 + i * 30;
      ctx.beginPath(); ctx.arc(cx0 + 26, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = done ? '#2f9e57' : 'rgba(255,255,255,0.14)'; ctx.fill();
      ctx.strokeStyle = done ? GREEN : 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
      if (done) text('✓', cx0 + 26, y + 0.5, 12, '#ffffff', 'center', 800);
      text(label, cx0 + 46, y, 15, done ? GREEN : '#eef3fa', 'left', 650);
    });
    // Ring progress dots.
    for (let i = 0; i < 8; i++) {
      const x = cx0 + 30 + i * 23, y = cy0 + 128;
      ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = i < m.nextRing ? '#2f9e57' : i === m.nextRing ? AMBER : 'rgba(255,255,255,0.16)';
      ctx.fill();
      text(String(i + 1), x, y + 0.5, 10, '#10151d', 'center', 800);
    }
    // Timer + score under checklist.
    panel(cx0, cy0 + 158, 218, 52, 12);
    const t = Math.max(0, Math.floor(view.time));
    text('TIME  ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'),
         cx0 + 62, cy0 + 184, 16, '#ffffff', 'center', 750);
    text('SCORE  ' + view.score, cx0 + 162, cy0 + 184, 16, AMBER, 'center', 800);

    // --- Minimap (right) ----------------------------------------------------
    const mapSize = 196, mx = w - mapSize - 16, my = 84;
    panel(mx - 8, my - 8, mapSize + 16, mapSize + 16, 14);
    if (!minimapBase) buildMinimapBase(392);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(mx, my, mapSize, mapSize, 9); ctx.clip();
    ctx.drawImage(minimapBase, mx, my, mapSize, mapSize);
    const toMap = (x, z) => [mx + (x / 4200 + 0.5) * mapSize, my + (z / 4200 + 0.5) * mapSize];
    // Runway.
    const [rx1, rz1] = toMap(0, -280), [rx2, rz2] = toMap(0, 280);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(rx1, rz1); ctx.lineTo(rx2, rz2); ctx.stroke();
    // Rings.
    SR.CONFIG.rings.forEach((r, i) => {
      const [px, py] = toMap(r.x, r.z);
      ctx.beginPath(); ctx.arc(px, py, i === m.nextRing ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = i < m.nextRing ? '#2f9e57' : i === m.nextRing ? AMBER : CYAN;
      ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    });
    // Aircraft arrow.
    const [ax, ay] = toMap(s.pos[0], s.pos[2]);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(s.heading);
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = '#c2332b'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    ctx.restore();
    text('N', mx + mapSize - 14, my + 14, 14, '#ffffff', 'center', 800);

    // --- Target marker -------------------------------------------------------
    if (view.targetScreen && m.nextRing < 8) {
      const [tx, ty, dist] = view.targetScreen;
      const pulse = 1 + Math.sin(performance.now() / 180) * 0.12;
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
      ctx.shadowColor = 'rgba(255,160,40,0.9)'; ctx.shadowBlur = 9;
      const r = 17 * pulse;
      ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43);
      ctx.restore();
      ctx.save();
      ctx.shadowColor = 'rgba(20,10,0,0.9)'; ctx.shadowBlur = 6;
      text('RING ' + (m.nextRing + 1) + ' · ' + Math.round(dist) + ' m',
           tx, ty - 36, 15, '#ffd24d', 'center', 850);
      ctx.restore();
    }

    // --- Warnings -------------------------------------------------------------
    const warnY = 128;
    if (s.stalled && Math.floor(performance.now() / 280) % 2 === 0) {
      panel(w / 2 - 86, warnY, 172, 40, 9);
      text('⚠ STALL', w / 2, warnY + 20, 21, '#ff5a4e', 'center', 850);
    } else if (view.warnGear) {
      panel(w / 2 - 118, warnY, 236, 40, 9);
      text('⚠ GEAR UP — press G', w / 2, warnY + 20, 17, AMBER, 'center', 800);
    }
    if (view.message) {
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      const mw = ctx.measureText(view.message).width + 56;
      panel(w / 2 - mw / 2, h * 0.3, mw, 54, 13);
      text(view.message, w / 2, h * 0.3 + 28, 30, '#ffffff', 'center', 800);
    }

    // --- Instrument panel (bottom) -------------------------------------------
    const panelH = 172, py = h - panelH;
    const grad = ctx.createLinearGradient(0, py, 0, h);
    grad.addColorStop(0, 'rgba(16,20,28,0.88)');
    grad.addColorStop(1, 'rgba(8,10,15,0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, py, w, panelH);
    ctx.fillStyle = 'rgba(255,184,77,0.75)';
    ctx.fillRect(0, py, w, 2.5);
    // Panel rivets + title.
    text('SKYWARD RINGS', 86, py + 24, 14, AMBER, 'center', 800);
    text('DAWN PATROL', 86, py + 44, 11, '#9fb2c8', 'center', 700);

    const gr = 55, gy = py + 78;
    const gx = [w / 2 - 385, w / 2 - 231, w / 2 - 77, w / 2 + 77, w / 2 + 231, w / 2 + 385];
    const A0 = SR.rad(-225), A1 = SR.rad(45); // 270° sweep starting lower-left

    // 1 Airspeed (kt).
    gauge(gx[0], gy, gr, 'AIRSPEED · kt', (cx, cy, r) => {
      ctx.beginPath(); ctx.arc(cx, cy, r - 6, SR.rad(135) + (48 / 200) * SR.rad(270),
        SR.rad(135) + (165 / 200) * SR.rad(270));
      ctx.strokeStyle = '#2f9e57'; ctx.lineWidth = 5; ctx.stroke();
      ticks(cx, cy, r, 20, SR.rad(-135), SR.rad(135), 2, i => String(i * 10));
      needle(cx, cy, r, SR.rad(-135 + SR.clamp(spdKt, 0, 200) / 200 * 270));
    });
    // 2 Attitude indicator.
    gauge(gx[1], gy, gr, 'ATTITUDE', (cx, cy, r) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-s.bank);
      const pitchPx = SR.clamp(SR.deg(s.pitch), -40, 40) * 1.5;
      ctx.fillStyle = '#3f7fbf'; ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
      ctx.fillStyle = '#8a6238'; ctx.fillRect(-r, -pitchPx, r * 2, r + pitchPx);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, -pitchPx - 1.4, r * 2, 2.8);
      for (const p of [-20, -10, 10, 20]) {
        const y = -pitchPx - p * 1.5;
        ctx.fillRect(-16, y - 1, 32, 2);
      }
      ctx.restore();
      // Fixed aircraft symbol.
      ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx - 10, cy + 7);
      ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 10, cy + 7);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd24d'; ctx.fill();
      // Bank pointer.
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-s.bank);
      ctx.beginPath(); ctx.moveTo(0, -r + 3); ctx.lineTo(-6, -r + 14); ctx.lineTo(6, -r + 14);
      ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    });
    // 3 Altimeter (ft, 100-ft needle + 1000-ft drum).
    gauge(gx[2], gy, gr, 'ALTIMETER · ft', (cx, cy, r) => {
      ticks(cx, cy, r, 10, 0, SR.rad(324), 1, i => String(i));
      needle(cx, cy, r, SR.rad((altFt % 1000) / 1000 * 360));
      panel(cx - 27, cy + 18, 54, 21, 4);
      text(String(altFt), cx, cy + 29, 14, GREEN, 'center', 800);
    });
    // 4 Heading gyro.
    gauge(gx[3], gy, gr, 'HEADING', (cx, cy, r) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-s.heading);
      const cards = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
      cards.forEach((label, i) => {
        const a = i * Math.PI / 6;
        text(label, Math.sin(a) * (r - 17), -Math.cos(a) * (r - 17),
             label.length === 1 ? 15 : 11, label === 'N' ? AMBER : '#f2ead8', 'center', 800);
      });
      for (let i = 0; i < 36; i++) {
        const a = i * Math.PI / 18;
        ctx.beginPath();
        ctx.moveTo(Math.sin(a) * (r - 6), -Math.cos(a) * (r - 6));
        ctx.lineTo(Math.sin(a) * (r - 2), -Math.cos(a) * (r - 2));
        ctx.strokeStyle = 'rgba(242,234,216,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - r + 1); ctx.lineTo(cx + 7, cy - r + 1); ctx.lineTo(cx, cy - r + 13);
      ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();
      // Mini aircraft.
      ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy + 11);
      ctx.moveTo(cx - 15, cy + 1); ctx.lineTo(cx + 15, cy + 1);
      ctx.moveTo(cx - 7, cy + 11); ctx.lineTo(cx + 7, cy + 11);
      ctx.stroke();
    });
    // 5 Vertical speed (ft/min).
    gauge(gx[4], gy, gr, 'VERT SPEED', (cx, cy, r) => {
      const fpm = SR.clamp(s.vspeed * 196.85, -2000, 2000);
      ticks(cx, cy, r, 8, SR.rad(-210), SR.rad(30), 2,
            i => String(Math.abs(-2000 + i * 500) / 100));
      text('×100 fpm', cx, cy + 34, 9.5, '#9fb2c8', 'center', 700);
      needle(cx, cy, r, SR.rad(-90 + fpm / 2000 * 120));
    });
    // 6 RPM / throttle.
    gauge(gx[5], gy, gr, 'RPM ×100', (cx, cy, r) => {
      ctx.beginPath(); ctx.arc(cx, cy, r - 6, SR.rad(135) + (15 / 30) * SR.rad(270),
        SR.rad(135) + (27 / 30) * SR.rad(270));
      ctx.strokeStyle = '#2f9e57'; ctx.lineWidth = 5; ctx.stroke();
      ticks(cx, cy, r, 15, SR.rad(-135), SR.rad(135), 5, i => String(i * 2));
      needle(cx, cy, r, SR.rad(-135 + (4 + s.throttle * 23) / 30 * 270));
    });

    // Throttle quadrant + gear/flap lamps (right of gauges).
    const qx = w - 118, qy = py + 34;
    text('THR', qx + 20, qy - 8, 12, AMBER, 'center', 800);
    panel(qx, qy, 40, 104, 8);
    const thrH = s.throttle * 96;
    const tgrad = ctx.createLinearGradient(0, qy + 104, 0, qy);
    tgrad.addColorStop(0, '#2f9e57'); tgrad.addColorStop(0.75, '#e8a33a'); tgrad.addColorStop(1, '#ff5a4e');
    ctx.fillStyle = tgrad;
    ctx.fillRect(qx + 5, qy + 100 - thrH, 30, thrH);
    text(Math.round(s.throttle * 100) + '%', qx + 20, qy + 118, 13, '#ffffff', 'center', 800);
    // Gear lamps.
    const lamp = (x, y, on, color, label) => {
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = on ? color : 'rgba(255,255,255,0.13)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
      text(label, x, y + 20, 10, on ? color : '#8a99ad', 'center', 750);
    };
    lamp(w / 2 - 500, py + 52, s.gearDown, GREEN, 'GEAR');
    lamp(w / 2 - 500, py + 108, s.flaps > 0, AMBER, 'FLAPS ' + (s.flaps * 20) + '°');
    lamp(w / 2 + 500, py + 52, view.assist, CYAN, 'ASSIST');
    lamp(w / 2 + 500, py + 108, !SR.audio.muted, GREEN, SR.audio.muted ? 'MUTED' : 'SOUND');
    // Controls hint strip.
    text('Shift/Ctrl throttle · Arrows fly · A/D rudder · F flaps · G gear · C camera · H help',
         w / 2, h - 13, 12.5, 'rgba(200,215,235,0.75)', 'center', 600);
  }

  return { init, draw };
})();
