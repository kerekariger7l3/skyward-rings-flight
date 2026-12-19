// Raw WebGL renderer: one lit vertex-colour shader (sun + fog + specular
// glint for water), a gradient sky dome with sun glow, emissive rings with
// a beacon pillar, blob shadow and ring-burst particles. No libraries.
SR.render = (function () {
  let gl, prog, skyProg, pointProg, bufs = {}, canvas;
  const M = SR.mat4;

  const VS = `
    attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol; attribute float aEmis;
    uniform mat4 uMVP; uniform mat4 uModel;
    varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vEmis;
    void main(){
      vec4 w = uModel * vec4(aPos, 1.0);
      vWorld = w.xyz;
      vNorm = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
      vCol = aCol; vEmis = aEmis;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }`;
  const FS = `
    precision mediump float;
    varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vEmis;
    uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uCam;
    uniform vec3 uFog; uniform float uFogDensity; uniform float uAlpha;
    uniform float uSpec; uniform vec3 uTint; uniform float uTime;
    void main(){
      vec3 n = normalize(vNorm);
      float diff = max(dot(n, uSunDir), 0.0);
      vec3 amb = mix(vec3(0.34,0.36,0.44), vec3(0.52,0.46,0.40), n.y*0.5+0.5);
      vec3 col = vCol * uTint * (amb + diff * uSunCol);
      vec3 viewDir = normalize(uCam - vWorld);
      if (uSpec > 0.001) {
        vec3 hv = normalize(viewDir + uSunDir);
        float sp = pow(max(dot(n, hv), 0.0), 90.0);
        col += uSunCol * sp * uSpec;
        float sparkle = sin(vWorld.x*0.55 + uTime*1.7) * sin(vWorld.z*0.48 - uTime*1.3);
        col += uSunCol * max(sparkle, 0.0) * 0.02 * uSpec;
      }
      col += vCol * uTint * vEmis;
      float dist = length(uCam - vWorld);
      float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFog, clamp(f, 0.0, 1.0));
      gl_FragColor = vec4(col, uAlpha);
    }`;
  const SKY_VS = `
    attribute vec3 aPos; uniform mat4 uMVP; varying vec3 vDir;
    void main(){ vDir = aPos; vec4 p = uMVP * vec4(aPos,1.0);
      gl_Position = p.xyww; }`;
  const SKY_FS = `
    precision mediump float; varying vec3 vDir;
    uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol;
    void main(){
      vec3 d = normalize(vDir);
      float h = clamp(d.y, -0.08, 1.0);
      vec3 col = mix(uHorizon, uTop, pow(max(h,0.0), 0.55));
      float s = max(dot(d, uSunDir), 0.0);
      col += uSunCol * (pow(s, 350.0) * 1.6 + pow(s, 24.0) * 0.38 + pow(s, 5.0) * 0.14);
      col = mix(col, uHorizon * 0.92, smoothstep(0.02, -0.08, d.y));
      gl_FragColor = vec4(col, 1.0);
    }`;
  const PT_VS = `
    attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;
    uniform mat4 uVP; varying vec3 vCol;
    void main(){ vCol = aCol; vec4 p = uVP * vec4(aPos,1.0);
      gl_PointSize = aSize * 300.0 / max(p.w, 1.0); gl_Position = p; }`;
  const PT_FS = `
    precision mediump float; varying vec3 vCol;
    void main(){ vec2 q = gl_PointCoord - 0.5;
      float a = smoothstep(0.5, 0.08, length(q));
      gl_FragColor = vec4(vCol, a); }`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p));
    const locs = {};
    const nA = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < nA; i++) { const a = gl.getActiveAttrib(p, i); locs[a.name] = gl.getAttribLocation(p, a.name); }
    const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < nU; i++) { const u = gl.getActiveUniform(p, i); locs[u.name] = gl.getUniformLocation(p, u.name); }
    return { p, locs };
  }
  function buffer(geo) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, geo.toFloat32(), gl.STATIC_DRAW);
    return { b, count: geo.count };
  }
  function torusGeo() {
    const g = new SR.Geo(), seg = 44, tube = 10, R = 1, r = 0.045;
    const pt = (i, j) => {
      const a = i / seg * Math.PI * 2, b = j / tube * Math.PI * 2;
      const cx = Math.cos(a) * R, cy = Math.sin(a) * R;
      return [cx + Math.cos(a) * Math.cos(b) * r, cy + Math.sin(a) * Math.cos(b) * r,
              Math.sin(b) * r];
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      g.quad(a, b, c, d, [1, 1, 1], 0.9);
    }
    return g;
  }
  function beaconGeo() {
    const g = new SR.Geo();
    g.tube([0, -1, 0], [0, 1, 0], 0.82, 0.82, [1, 1, 1], 0.55, 20);
    return g;
  }
  function circleGeo() {
    const g = new SR.Geo(), seg = 24;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      g.tri([0, 0, 0], [Math.cos(a1), 0, Math.sin(a1)], [Math.cos(a0), 0, Math.sin(a0)],
            [0.05, 0.05, 0.08], 0);
    }
    return g;
  }
  function skyGeo() {
    const g = new SR.Geo();
    g.sphere([0, 0, 0], 100, [1, 1, 1], 0, 24, 1);
    return g;
  }

  function init(cv) {
    canvas = cv;
    gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('WebGL unavailable');
    prog = program(VS, FS); skyProg = program(SKY_VS, SKY_FS);
    pointProg = program(PT_VS, PT_FS);
    bufs.terrain = buffer(SR.terrain.buildTerrainGeo());
    bufs.water = buffer(SR.terrain.buildWaterGeo());
    bufs.props = buffer(SR.terrain.buildProps());
    bufs.clouds = buffer(SR.terrain.buildClouds());
    bufs.body = buffer(SR.aircraft.buildBody());
    bufs.prop = buffer(SR.aircraft.buildProp());
    bufs.gear = buffer(SR.aircraft.buildGear());
    bufs.disc = buffer(SR.aircraft.buildPropDisc());
    bufs.torus = buffer(torusGeo());
    bufs.beacon = buffer(beaconGeo());
    bufs.circle = buffer(circleGeo());
    bufs.sky = buffer(skyGeo());
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  function bindGeo(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.b);
    const L = prog.locs, stride = 40;
    gl.enableVertexAttribArray(L.aPos);
    gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(L.aNorm);
    gl.vertexAttribPointer(L.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(L.aCol);
    gl.vertexAttribPointer(L.aCol, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(L.aEmis);
    gl.vertexAttribPointer(L.aEmis, 1, gl.FLOAT, false, stride, 36);
  }

  let vp, camPos, sun;
  function drawGeo(buf, model, opts) {
    opts = opts || {};
    const L = prog.locs;
    gl.uniformMatrix4fv(L.uModel, false, model);
    gl.uniformMatrix4fv(L.uMVP, false, M.multiply(vp, model));
    gl.uniform1f(L.uAlpha, opts.alpha != null ? opts.alpha : 1);
    gl.uniform1f(L.uSpec, opts.spec || 0);
    gl.uniform3fv(L.uTint, opts.tint || [1, 1, 1]);
    if (opts.alpha != null && opts.alpha < 1) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, opts.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    }
    bindGeo(buf);
    gl.drawArrays(gl.TRIANGLES, 0, buf.count);
    if (opts.alpha != null && opts.alpha < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
  }

  // particles: array of {p:[x,y,z], c:[r,g,b], size}
  function drawParticles(list) {
    if (!list.length) return;
    const data = new Float32Array(list.length * 7);
    list.forEach((pt, i) => data.set([...pt.p, ...pt.c, pt.size], i * 7));
    gl.useProgram(pointProg.p);
    const L = pointProg.locs;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(L.aPos);
    gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(L.aCol);
    gl.vertexAttribPointer(L.aCol, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(L.aSize);
    gl.vertexAttribPointer(L.aSize, 1, gl.FLOAT, false, 28, 24);
    gl.uniformMatrix4fv(L.uVP, false, vp);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, list.length);
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.deleteBuffer(b);
    gl.useProgram(prog.p);
  }

  function draw(view) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    camPos = view.camPos; sun = view.sun;
    const proj = M.perspective(SR.rad(view.fov || 62), w / h, 0.5, 12000);
    const viewM = M.lookAt(view.camPos, view.camTarget, view.camUp || [0, 1, 0]);
    vp = M.multiply(proj, viewM);

    // Sky dome (depth pinned to far plane).
    gl.useProgram(skyProg.p);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.sky.b);
    gl.enableVertexAttribArray(skyProg.locs.aPos);
    gl.vertexAttribPointer(skyProg.locs.aPos, 3, gl.FLOAT, false, 40, 0);
    const skyMVP = M.multiply(proj, M.multiply(
      M.lookAt([0, 0, 0], SR.vec.sub(view.camTarget, view.camPos), view.camUp || [0, 1, 0]),
      M.identity()));
    gl.uniformMatrix4fv(skyProg.locs.uMVP, false, skyMVP);
    gl.uniform3fv(skyProg.locs.uTop, sun.top);
    gl.uniform3fv(skyProg.locs.uHorizon, sun.horizon);
    gl.uniform3fv(skyProg.locs.uSunDir, sun.dir);
    gl.uniform3fv(skyProg.locs.uSunCol, sun.col);
    gl.drawArrays(gl.TRIANGLES, 0, bufs.sky.count);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.useProgram(prog.p);
    const L = prog.locs;
    gl.uniform3fv(L.uSunDir, sun.dir);
    gl.uniform3fv(L.uSunCol, sun.col);
    gl.uniform3fv(L.uCam, camPos);
    gl.uniform3fv(L.uFog, sun.fog);
    gl.uniform1f(L.uFogDensity, sun.fogDensity);
    gl.uniform1f(L.uTime, view.time);

    const I = M.identity();
    drawGeo(bufs.water, I, { spec: 1.15 });
    drawGeo(bufs.terrain, I);
    drawGeo(bufs.props, I);
    drawGeo(bufs.clouds, I, { alpha: 0.9 });

    // Blob shadow under the aircraft.
    const pl = view.plane;
    const altAbove = Math.max(pl.pos[1] - view.shadowY, 0);
    const shScale = 7 + altAbove * 0.05;
    const shAlpha = SR.clamp(0.42 - altAbove * 0.0011, 0.05, 0.42);
    drawGeo(bufs.circle,
      M.compose([pl.pos[0], view.shadowY + 0.35, pl.pos[2]], -pl.heading, 0, 0,
                [shScale * 1.25, 1, shScale * 0.8]),
      { alpha: shAlpha });

    // Rings: next = pulsing gold + beacon, upcoming = teal, passed = green.
    view.rings.forEach((r, i) => {
      if (i > view.nextRing) return; // only the active hoop: no stray rings in frame
      const isNext = i === view.nextRing;
      const passed = i < view.nextRing;
      const pulse = isNext ? 1 + Math.sin(view.time * 3.2) * 0.045 : 1;
      const R = SR.CONFIG.ringRadius * pulse;
      const model = M.compose([r.x, r.y, r.z], -SR.rad(r.heading), 0, 0, [R, R, R]);
      const tint = passed ? [0.25, 0.9, 0.4] : isNext ? [1.0, 0.72, 0.16] : [0.2, 0.85, 0.9];
      const camDist = SR.vec.len(SR.vec.sub([r.x, r.y, r.z], camPos));
      const fade = isNext ? 1 : SR.clamp((camDist - 90) / 160, 0, 1) *
                   SR.clamp((1500 - camDist) / 600, 0, 1);
      drawGeo(bufs.torus, model, { tint, alpha: (passed ? 0.55 : 0.96) * fade });
      if (isNext) {
        const bh = Math.max(r.y, 60);
        drawGeo(bufs.beacon,
          M.compose([r.x, r.y - bh / 2 + 4, r.z], 0, 0, 0, [R * 0.55, bh / 2, R * 0.55]),
          { tint: [1.0, 0.78, 0.3], alpha: 0.07 + Math.sin(view.time * 3.2) * 0.025, additive: true });
        // Inner glow disc so the hoop reads from any angle.
        drawGeo(bufs.circle,
          M.multiply(M.compose([r.x, r.y, r.z], -SR.rad(r.heading), 0, 0, [R, R, R]),
                     M.rotateX(Math.PI / 2)),
          { tint: [1.0, 0.8, 0.35], alpha: 0.1, additive: true });
      }
    });

    // Aircraft (model yaw/pitch/roll signs per flight.js conventions).
    const planeModel = M.compose(pl.pos, -pl.heading, pl.pitch, -pl.bank);
    drawGeo(bufs.body, planeModel);
    if (pl.gearDown || view.gearAnim > 0.05) drawGeo(bufs.gear, planeModel);
    const propModel = M.multiply(planeModel,
      M.multiply(M.translate(0, 0.05, -4.72), M.rotateZ(pl.propAngle)));
    drawGeo(bufs.prop, propModel);
    if (pl.throttle > 0.04 || pl.speedKt > 30)
      drawGeo(bufs.disc, M.multiply(planeModel, M.translate(0, 0.05, -4.66)),
              { alpha: 0.16 + pl.throttle * 0.1 });

    drawParticles(view.particles || []);
  }

  return { init, draw };
})();
