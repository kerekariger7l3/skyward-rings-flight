// Golden-hour island: analytic heightfield, vertex-colour biomes, runway,
// village, lighthouse, windmill, hangars, trees and clouds. All procedural.
SR.terrain = (function () {
  const C = SR.CONFIG, hex = SR.hex;
  const clamp = SR.clamp, lerp = SR.lerp;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Deterministic value noise.
  function hash(ix, iz) {
    let n = (ix * 374761393 + iz * 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), sx),
                lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), sx), sz);
  }
  function fbm(x, z) {
    return noise(x, z) * 0.55 + noise(x * 2.1 + 13, z * 2.1 + 7) * 0.28 +
           noise(x * 4.3 + 31, z * 4.3 + 17) * 0.17;
  }

  const riverX = z => 470 + 190 * Math.sin(z * 0.0016 + 0.6);

  function heightAt(x, z) {
    const d = Math.hypot(x / 1780, z / 1780);
    const coast = smooth(1.08, 0.52, d);
    const n = fbm(x * 0.0016, z * 0.0016);
    const ridgeBase = 1 - Math.abs(2 * fbm(x * 0.00105 + 7.3, z * 0.00105 + 2.1) - 1);
    const ridge = ridgeBase * ridgeBase;
    const west = smooth(-150, -1150, x);            // mountain spine to the west
    const north = smooth(-950, -1650, z);          // peaks across the north
    const southHill = smooth(650, 1350, z) * 0.45;
    let h = -16 + coast * (30 + n * 42 + west * ridge * 300 +
                           north * ridge * 150 + southHill * ridge * 120);
    // River valley carving (east of the airfield, flowing north to the sea).
    if (z > -1650 && z < 650) {
      const rd = Math.abs(x - riverX(z));
      const carve = smooth(95, 26, rd);
      h = lerp(h, -2.5, carve);
    }
    // Lake NE of the field.
    const ld = Math.hypot(x - 760, z + 420);
    h = lerp(h, -3, smooth(300, 150, ld) * 0.95);
    // North valley corridor: the departure path stays low to the coast.
    if (z < -200) {
      const corridor = smooth(460, 150, Math.abs(x)) * smooth(-200, -750, z);
      h = lerp(h, Math.min(h, 30 + n * 22), corridor * 0.9);
    }
    // Airfield plateau: flat around the runway, gentle fields beyond.
    const dx = Math.max(Math.abs(x) - 120, 0), dz = Math.max(Math.abs(z) - 360, 0);
    const fd = Math.hypot(dx, dz);
    h = lerp(C.runway.elevation, h, smooth(0, 300, fd));
    return Math.min(h, 305);
  }

  function slopeAt(x, z) {
    const e = 14;
    const gx = heightAt(x + e, z) - heightAt(x - e, z);
    const gz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.hypot(gx, gz) / (2 * e);
  }

  const FIELD = ['#7fae4c', '#93bc55', '#c9b458', '#6d9c46', '#a8c25e', '#86a94f'].map(hex);
  function biome(x, z, h, slope) {
    const n = fbm(x * 0.004 + 40, z * 0.004 + 9);
    let c;
    if (h < 2.6) c = hex('#e3c98f');                                   // sand shore
    else if (h > 212 && slope < 0.85) c = hex('#f4f1ea');             // snow cap
    else if (slope > 0.62 || h > 168) c = n > 0.5 ? hex('#6a5c4f') : hex('#7d6f60'); // rock
    else if (h < 42 && Math.abs(x) < 780 && Math.abs(z) < 950) {
      // Patchwork farm fields around the airfield.
      const cell = hash(Math.floor(x / 150), Math.floor(z / 150));
      c = FIELD[Math.floor(cell * FIELD.length) % FIELD.length].slice();
      if (n > 0.72) c = hex('#4e7d3a');                                // hedgerow clumps
    } else if (n > 0.46) c = n > 0.62 ? hex('#3f6d34') : hex('#527f3c'); // forest
    else c = hex('#79a24e');                                           // meadow
    if (h >= 2.6 && h < 5) c = hex('#d9bd82');                         // beach band
    const shade = 0.92 + n * 0.16;
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  }

  function buildTerrainGeo() {
    const N = 176, size = C.worldSize, step = size / N, half = size / 2;
    const g = new SR.Geo();
    const P = [], Col = [], Nor = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -half + i * step, z = -half + j * step;
      const h = heightAt(x, z);
      P.push([x, h, z]);
      const e = 12;
      const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      Nor.push(SR.vec.norm([-gx, 1, -gz]));
      Col.push(biome(x, z, h, Math.hypot(gx, gz)));
    }
    const idx = (i, j) => j * (N + 1) + i;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
      // Two triangles with smooth vertex normals/colours (manual vert push).
      for (const k of [a, d, b, b, d, c]) g.vert(P[k], Nor[k], Col[k], 0);
    }
    return g;
  }

  function buildWaterGeo() {
    const g = new SR.Geo(), S = 9000;
    // Slight colour variation via a few large translucent-looking bands is
    // faked in the shader specular; geometry is one calm plane.
    g.quad([-S, 0, -S], [-S, 0, S], [S, 0, S], [S, 0, -S], hex('#1d5f74'), 0);
    return g;
  }

  // ---- props -------------------------------------------------------------
  function tree(g, x, y, z, s, rand) {
    const trunk = hex('#6b4a2f');
    g.tube([x, y, z], [x, y + 3.2 * s, z], 0.35 * s, 0.22 * s, trunk, 0, 6);
    const greens = ['#2f6132', '#3a7038', '#477f3c', '#2a552e'];
    const c = hex(greens[Math.floor(rand() * greens.length)]);
    if (rand() < 0.55) { // pine: stacked cones
      g.cone([x, y + 2.4 * s, z], 2.6 * s, 6.5 * s, c, 0, 8);
      g.cone([x, y + 5.6 * s, z], 1.8 * s, 5 * s, c, 0, 8);
    } else {             // round canopy
      g.sphere([x, y + 6 * s, z], 3.4 * s, c, 0, 8, 0.85);
      g.sphere([x + 1.8 * s, y + 4.6 * s, z + 1 * s], 2.2 * s, c, 0, 7, 0.85);
    }
  }

  function house(g, x, z, yaw, rand) {
    const y = heightAt(x, z);
    const walls = ['#f2e6cf', '#e8d8b8', '#f6efe2', '#e3c9a8'][Math.floor(rand() * 4)];
    const roof = ['#b5523c', '#9c4634', '#7a4a3a', '#c25e42'][Math.floor(rand() * 4)];
    const w = 11 + rand() * 6, d = 9 + rand() * 5, h = 5 + rand() * 2.5;
    g.box([x, y + h / 2, z], [w, h, d], hex(walls), 0, yaw);
    // Pitched roof as a prism ridge along local X, rotated by yaw.
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const L = (px, py, pz) => [x + px * cs + pz * sn, y + py, z - px * sn + pz * cs];
    const rh = 3.4;
    g.flat(L(-w/2-0.8, h, -d/2-0.8), L(w/2+0.8, h, -d/2-0.8), L(w/2+0.8, h+rh, 0), L(-w/2-0.8, h+rh, 0), hex(roof), 0);
    g.flat(L(w/2+0.8, h, d/2+0.8), L(-w/2-0.8, h, d/2+0.8), L(-w/2-0.8, h+rh, 0), L(w/2+0.8, h+rh, 0), hex(roof), 0);
    g.tri(L(-w/2, h, -d/2), L(-w/2, h, d/2), L(-w/2, h+rh, 0), hex(walls), 0);
    g.tri(L(w/2, h, d/2), L(w/2, h, -d/2), L(w/2, h+rh, 0), hex(walls), 0);
    // Warm lit windows facing the evening.
    const win = hex('#ffd98a');
    for (let i = -1; i <= 1; i++)
      g.box(L(i * w / 3.2, h * 0.55, -d / 2 - 0.15), [1.5, 1.8, 0.3], win, 0.85, yaw);
  }

  function buildProps() {
    const g = new SR.Geo();
    const rand = SR.rng(20261219);
    const R = C.runway;

    // Trees: forest belts + scattered, never on runway/village/water.
    let placed = 0, guard = 0;
    while (placed < 950 && guard++ < 9000) {
      const x = (rand() * 2 - 1) * 1750, z = (rand() * 2 - 1) * 1750;
      if (Math.abs(x) < 130 && Math.abs(z) < 420) continue;
      if (x > 150 && x < 520 && z > 40 && z < 420) continue;      // village
      const h = heightAt(x, z);
      if (h < 4 || h > 165 || slopeAt(x, z) > 0.55) continue;
      if (Math.abs(x - riverX(z)) < 55 && z < 650) continue;
      tree(g, x, h - 0.3, z, 0.8 + rand() * 1.5, rand);
      placed++;
    }
    // Village east of the field with a little church spire.
    for (let i = 0; i < 26; i++) {
      const x = 210 + rand() * 280, z = 70 + rand() * 320;
      if (Math.abs(x - riverX(z)) < 70) continue;
      house(g, x, z, (rand() - 0.5) * 0.9, rand);
    }
    for (let i = 0; i < 10; i++) { // farmsteads scattered in the fields
      const x = (rand() * 2 - 1) * 700, z = (rand() * 2 - 1) * 800;
      if (Math.abs(x) < 160 && Math.abs(z) < 430) continue;
      if (heightAt(x, z) < 4) continue;
      house(g, x, z, rand() * Math.PI, rand);
    }
    const cy = heightAt(330, 210);
    g.box([330, cy + 7, 210], [13, 14, 20], hex('#f4ead2'), 0, 0.2);
    g.box([330, cy + 20, 202], [6, 14, 6], hex('#efe2c4'), 0, 0.2);
    g.cone([330, cy + 27, 202], 4.6, 11, hex('#8a4a3a'), 0, 4);

    // Lighthouse on the NE shore (scan east until the coast).
    let lx = 900; while (lx < 1700 && heightAt(lx, -620) > 9) lx += 20;
    const ly = Math.max(heightAt(lx, -620), 1);
    for (let i = 0; i < 5; i++)
      g.tube([lx, ly + i * 7, -620], [lx, ly + (i + 1) * 7, -620],
             4.6 - i * 0.35, 4.25 - i * 0.35, hex(i % 2 ? '#f2ede0' : '#c8433a'), 0, 12);
    g.tube([lx, ly + 35, -620], [lx, ly + 39, -620], 3.1, 3.1, hex('#2e3440'), 0, 12);
    g.sphere([lx, ly + 37, -620], 2.1, hex('#ffe9a8'), 1.6, 10);
    g.cone([lx, ly + 39, -620], 3.8, 4.5, hex('#2e3440'), 0, 12);
    house(g, lx - 26, -590, 0.4, rand);

    // Windmill on the western foothills (blades are static geometry).
    const wx = -640, wz = 430, wy = heightAt(wx, wz);
    g.tube([wx, wy, wz], [wx, wy + 26, wz], 6.5, 4.2, hex('#efe6d2'), 0, 12);
    g.cone([wx, wy + 26, wz], 5.4, 6, hex('#9c4634'), 0, 12);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.5;
      const tip = [wx + Math.cos(a) * 17, wy + 27 + Math.sin(a) * 17, wz - 6];
      g.tube([wx, wy + 27, wz - 6], tip, 0.5, 0.3, hex('#7a5a3a'), 0, 5);
      g.box([(wx + tip[0]) / 2 + Math.cos(a + 1.57) * 2.2,
             (wy + 27 + tip[1]) / 2 + Math.sin(a + 1.57) * 2.2, wz - 6.4],
            [9, 3.6, 0.25], hex('#f6efe0'), 0, -a);
    }

    // --- Airfield ---------------------------------------------------------
    const ry = R.elevation;
    // Apron + taxiway.
    g.flat([R.halfWidth, ry + 0.06, 60], [120, ry + 0.06, 60],
           [120, ry + 0.06, 300], [R.halfWidth, ry + 0.06, 300], hex('#5b6066'), 0);
    // Runway slab, threshold piano keys, centreline, edge stripes.
    g.flat([-R.halfWidth, ry + 0.12, -R.halfLength], [R.halfWidth, ry + 0.12, -R.halfLength],
           [R.halfWidth, ry + 0.12, R.halfLength], [-R.halfWidth, ry + 0.12, R.halfLength],
           hex('#3c4148'), 0);
    const paint = hex('#f5f2e8');
    for (const endZ of [-R.halfLength + 16, R.halfLength - 16])
      for (let i = 0; i < 6; i++) {
        const x = -11 + i * 4.4;
        g.flat([x, ry + 0.2, endZ - 11], [x + 2.2, ry + 0.2, endZ - 11],
               [x + 2.2, ry + 0.2, endZ + 11], [x, ry + 0.2, endZ + 11], paint, 0.12);
      }
    for (let z = -R.halfLength + 44; z < R.halfLength - 40; z += 36)
      g.flat([-0.7, ry + 0.2, z], [0.7, ry + 0.2, z], [0.7, ry + 0.2, z + 18], [-0.7, ry + 0.2, z + 18], paint, 0.12);
    for (const sx of [-R.halfWidth + 0.8, R.halfWidth - 0.8])
      g.flat([sx - 0.45, ry + 0.18, -R.halfLength], [sx + 0.45, ry + 0.18, -R.halfLength],
             [sx + 0.45, ry + 0.18, R.halfLength], [sx - 0.45, ry + 0.18, R.halfLength], paint, 0.1);
    // Touchdown zone marks.
    for (const sx of [-6, 6]) for (let i = 0; i < 3; i++) {
      const z = R.halfLength - 70 - i * 26;
      g.flat([sx - 1.1, ry + 0.2, z], [sx + 1.1, ry + 0.2, z],
             [sx + 1.1, ry + 0.2, z + 13], [sx - 1.1, ry + 0.2, z + 13], paint, 0.12);
    }
    // Edge lights (amber, emissive) + threshold greens / end reds.
    for (let z = -R.halfLength; z <= R.halfLength; z += 40)
      for (const sx of [-R.halfWidth - 2.5, R.halfWidth + 2.5])
        g.sphere([sx, ry + 0.9, z], 0.55, hex('#ffca7a'), 1.5, 6);
    for (let i = 0; i < 8; i++) {
      const x = -R.halfWidth + i * (2 * R.halfWidth / 7);
      g.sphere([x, ry + 0.9, R.halfLength + 2], 0.6, hex('#51ff8a'), 1.6, 6);
      g.sphere([x, ry + 0.9, -R.halfLength - 2], 0.6, hex('#ff5a4e'), 1.6, 6);
    }
    // PAPI lights west of the touchdown zone (2 white / 2 red on glidepath).
    for (let i = 0; i < 4; i++)
      g.box([-R.halfWidth - 9 - i * 4.5, ry + 1.1, R.halfLength - 85],
            [2.6, 1.4, 1.2], hex(i < 2 ? '#ffffff' : '#ff4438'), 1.7, 0);
    // Approach light gantry south of the threshold.
    for (let i = 1; i <= 5; i++) {
      const z = R.halfLength + i * 42;
      g.box([0, ry + 1 + i * 0.4, z], [10 - i, 0.5, 0.5], hex('#d8dde2'), 0, 0);
      for (let k = -2; k <= 2; k++)
        g.sphere([k * (2.2 - i * 0.18), ry + 1.6 + i * 0.4, z], 0.5, hex('#fff3c4'), 1.6, 6);
    }
    // Hangars with arched roofs + control tower.
    for (let i = 0; i < 3; i++) {
      const hx = 86, hz = 96 + i * 74;
      g.box([hx, ry + 6, hz], [34, 12, 44], hex(i % 2 ? '#8b93a0' : '#7d8794'), 0, 0);
      g.tube([hx, ry + 12, hz - 22], [hx, ry + 12, hz + 22], 17, 17, hex('#a8433a'), 0, 12, 0.42);
      g.box([hx - 17.3, ry + 5.5, hz], [0.6, 11, 30], hex('#4a5058'), 0, 0);
      g.box([hx - 17.7, ry + 9.5, hz], [0.4, 1.6, 30], hex('#ffd98a'), 0.7, 0);
    }
    g.tube([58, ry, 330], [58, ry + 24, 330], 4.5, 3.6, hex('#e9e2d0'), 0, 10);
    g.tube([58, ry + 24, 330], [58, ry + 29, 330], 6.4, 6.4, hex('#22303e'), 0.25, 10);
    g.sphere([58, ry + 26.5, 330], 5.6, hex('#ffd98a'), 0.9, 10, 0.42);
    g.cone([58, ry + 29, 330], 7, 3.5, hex('#9c4634'), 0, 10);
    g.sphere([58, ry + 33.5, 330], 0.8, hex('#ff5a4e'), 1.8, 6);
    // Windsock.
    g.tube([-34, ry, 210], [-34, ry + 9, 210], 0.22, 0.22, hex('#d8dde2'), 0, 6);
    g.tube([-34, ry + 8.8, 210], [-34 + 6.5, ry + 8.1, 212], 1.15, 0.4, hex('#ff7a2e'), 0.25, 8);
    // Parked planes + fuel drums for scale.
    for (let i = 0; i < 2; i++) {
      const px = 46 + i * 26, pz = 268 - i * 8, yaw = 0.5 + i * 0.7;
      g.box([px, ry + 2.2, pz], [2.2, 2.2, 11], hex(i ? '#3a6ea8' : '#c8433a'), 0, yaw);
      g.box([px, ry + 3.4, pz], [15, 0.35, 2.6], hex('#f2ede0'), 0, yaw);
    }
    for (let i = 0; i < 6; i++)
      g.tube([30 + (i % 3) * 2.4, ry, 150 + Math.floor(i / 3) * 2.4],
             [30 + (i % 3) * 2.4, ry + 1.8, 150 + Math.floor(i / 3) * 2.4],
             0.9, 0.9, hex(i % 2 ? '#c8433a' : '#3a6ea8'), 0, 8);
    // Roads: village street + coast road hint.
    g.flat([150, heightAt(150, 40) + 0.25, 40], [158, heightAt(158, 40) + 0.25, 40],
           [520, heightAt(520, 430) + 0.25, 430], [512, heightAt(512, 430) + 0.25, 430],
           hex('#6a6e73'), 0);
    return g;
  }

  function buildClouds() {
    const g = new SR.Geo();
    const rand = SR.rng(777);
    const white = hex('#fff6ea'), shade = hex('#f3d9c2');
    for (let i = 0; i < 46; i++) {
      const x = (rand() * 2 - 1) * 2600, z = (rand() * 2 - 1) * 2600;
      const y = 680 + rand() * 300, s = 42 + rand() * 88;
      const puffs = 4 + Math.floor(rand() * 4);
      for (let p = 0; p < puffs; p++) {
        const px = x + (rand() - 0.5) * s * 1.7;
        const pz = z + (rand() - 0.5) * s * 0.7;
        const py = y + (rand() - 0.5) * 22;
        g.sphere([px, py, pz], s * (0.32 + rand() * 0.3), p % 3 ? white : shade, 0.78, 9, 0.62);
      }
    }
    return g;
  }

  return { heightAt, slopeAt, riverX, buildTerrainGeo, buildWaterGeo,
           buildProps, buildClouds };
})();
