// Tiny triangle-soup geometry builder with flat shading and vertex colours.
// Vertex layout: position(3) normal(3) colour(3) emissive(1).
SR.hex = function (h) {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
SR.Geo = class {
  constructor() { this.data = []; }
  vert(p, n, c, e) { this.data.push(p[0],p[1],p[2], n[0],n[1],n[2], c[0],c[1],c[2], e||0); }
  tri(a, b, c, col, e) {
    const u = SR.vec.sub(b, a), v = SR.vec.sub(c, a);
    let n = SR.vec.cross(u, v); const l = SR.vec.len(n);
    n = l ? SR.vec.scale(n, 1 / l) : [0, 1, 0];
    this.vert(a, n, col, e); this.vert(b, n, col, e); this.vert(c, n, col, e);
  }
  quad(a, b, c, d, col, e) { this.tri(a, b, c, col, e); this.tri(a, c, d, col, e); }
  // Same quad with reversed winding (for ground planes listed x-then-z).
  flat(a, b, c, d, col, e) { this.quad(a, d, c, b, col, e); }
  // Axis-aligned box centred at c with size s; optional yaw.
  box(c, s, col, e, yaw) {
    const x=s[0]/2, y=s[1]/2, z=s[2]/2, cs=Math.cos(yaw||0), sn=Math.sin(yaw||0);
    const P = (px,py,pz) => [c[0]+px*cs+pz*sn, c[1]+py, c[2]-px*sn+pz*cs];
    const a=P(-x,-y,-z), b=P(x,-y,-z), d=P(x,-y,z), f=P(-x,-y,z);
    const a2=P(-x,y,-z), b2=P(x,y,-z), d2=P(x,y,z), f2=P(-x,y,z);
    this.quad(a2,f2,d2,b2,col,e); this.quad(a,b,d,f,col,e);
    this.quad(b,a,a2,b2,col,e);   this.quad(f,d,d2,f2,col,e);
    this.quad(d,b,b2,d2,col,e);   this.quad(a,f,f2,a2,col,e);
  }
  // Tapered tube between two points (fuselage sections, trunks, masts).
  tube(p0, p1, r0, r1, col, e, seg, squashY) {
    seg = seg || 10; squashY = squashY || 1;
    const axis = SR.vec.norm(SR.vec.sub(p1, p0));
    const helper = Math.abs(axis[1]) > 0.9 ? [1,0,0] : [0,1,0];
    const u = SR.vec.norm(SR.vec.cross(axis, helper));
    const v = SR.vec.cross(axis, u);
    const ring = (p, r) => {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const t = i / seg * Math.PI * 2;
        pts.push([p[0] + (u[0]*Math.cos(t) + v[0]*Math.sin(t)) * r,
                  p[1] + (u[1]*Math.cos(t) + v[1]*Math.sin(t)) * r * squashY,
                  p[2] + (u[2]*Math.cos(t) + v[2]*Math.sin(t)) * r]);
      }
      return pts;
    };
    const A = ring(p0, r0), B = ring(p1, r1);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      this.quad(A[i], A[j], B[j], B[i], col, e);
    }
    if (r0 > 0.01) for (let i = 0; i < seg; i++) this.tri(p0, A[(i+1)%seg], A[i], col, e);
    if (r1 > 0.01) for (let i = 0; i < seg; i++) this.tri(p1, B[i], B[(i+1)%seg], col, e);
  }
  cone(base, r, h, col, e, seg) {
    this.tube(base, [base[0], base[1] + h, base[2]], r, 0.001, col, e, seg || 8);
  }
  sphere(c, r, col, e, seg, squashY) {
    seg = seg || 10; squashY = squashY || 1;
    const rings = 6; let prev = null;
    for (let i = 0; i <= rings; i++) {
      const phi = i / rings * Math.PI;
      const y = Math.cos(phi) * r * squashY, rr = Math.sin(phi) * r;
      const pts = [];
      for (let j = 0; j < seg; j++) {
        const t = j / seg * Math.PI * 2;
        pts.push([c[0] + Math.cos(t) * rr, c[1] + y, c[2] + Math.sin(t) * rr]);
      }
      if (prev) for (let j = 0; j < seg; j++) {
        const k = (j + 1) % seg;
        this.quad(prev[j], prev[k], pts[k], pts[j], col, e);
      }
      prev = pts;
    }
  }
  // Flat prism (wing / tailplane): planform points [x,z], thickness t at height y.
  prism(plan, y, t, colTop, colBot, e) {
    const top = plan.map(p => [p[0], y + t/2, p[1]]);
    const bot = plan.map(p => [p[0], y - t/2, p[1]]);
    for (let i = 1; i < plan.length - 1; i++) {
      this.tri(top[0], top[i+1], top[i], colTop, e);
      this.tri(bot[0], bot[i], bot[i+1], colBot || colTop, e);
    }
    for (let i = 0; i < plan.length; i++) {
      const j = (i + 1) % plan.length;
      this.quad(bot[i], bot[j], top[j], top[i], colTop, e);
    }
  }
  get count() { return this.data.length / 10; }
  toFloat32() { return new Float32Array(this.data); }
};
