// Minimal column-major 4x4 matrix helpers (WebGL convention).
SR.mat4 = {
  identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; },
  multiply(a, b) { // returns a*b
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    }
    return o;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0];
  },
  lookAt(eye, center, up) {
    let zx = eye[0]-center[0], zy = eye[1]-center[1], zz = eye[2]-center[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx/=l; zy/=l; zz/=l;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    l = Math.hypot(xx, xy, xz) || 1; xx/=l; xy/=l; xz/=l;
    const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    return [xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0,
      -(xx*eye[0]+xy*eye[1]+xz*eye[2]),
      -(yx*eye[0]+yy*eye[1]+yz*eye[2]),
      -(zx*eye[0]+zy*eye[1]+zz*eye[2]), 1];
  },
  translate(x, y, z) { const m = SR.mat4.identity(); m[12]=x; m[13]=y; m[14]=z; return m; },
  rotateX(a) { const c=Math.cos(a), s=Math.sin(a);
    return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]; },
  rotateY(a) { const c=Math.cos(a), s=Math.sin(a);
    return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]; },
  rotateZ(a) { const c=Math.cos(a), s=Math.sin(a);
    return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]; },
  scale(x, y, z) { return [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1]; },
  // Compose T * Ry * Rx * Rz * S — heading, then pitch, then roll.
  compose(pos, heading, pitch, roll, s) {
    const M = SR.mat4;
    let m = M.translate(pos[0], pos[1], pos[2]);
    m = M.multiply(m, M.rotateY(heading));
    m = M.multiply(m, M.rotateX(pitch));
    m = M.multiply(m, M.rotateZ(roll));
    if (s) m = M.multiply(m, M.scale(s[0], s[1], s[2]));
    return m;
  },
  transformPoint(m, p) {
    return [
      m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12],
      m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13],
      m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14]
    ];
  }
};
SR.vec = {
  sub: (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]],
  add: (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]],
  scale: (a,s) => [a[0]*s, a[1]*s, a[2]*s],
  dot: (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2],
  cross: (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm(a) { const l = SR.vec.len(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
};
