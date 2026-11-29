/* ==========================================================================
   3D-modeller för Skoterbacken.
   AUTOGENERERAD av agents/model-agent.mjs — ändra inte för hand.
   Kör: node agents/model-agent.mjs --write
   ========================================================================== */

import * as THREE from '../lib/three.module.js';

const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });

function box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

export function buildSled() {
  const g = new THREE.Group();

  const bodyMat   = M(0xd62828);
  const stripeMat = M(0x7f1d1d);
  const darkMat   = M(0x23262b, { roughness: 0.9 });
  const seatMat   = M(0x1d1d1d, { roughness: 0.95 });
  const navyMat   = M(0x1e3a8a, { roughness: 0.9 });
  const glassMat  = M(0x9bd1e5, { roughness: 0.15, transparent: true, opacity: 0.62 });
  const skiMat    = M(0xffd60a, { roughness: 0.45, metalness: 0.15 });
  const chromeMat = M(0x8a929c, { roughness: 0.3, metalness: 0.7 });
  const trackMat  = M(0x1f2124, { roughness: 1 });

  // Skrov
  g.add(box(0.95, 0.42, 2.30, bodyMat, 0, 0.55, 0));
  g.add(box(0.99, 0.10, 2.34, stripeMat, 0, 0.36, 0));
  g.add(box(0.90, 0.26, 0.85, bodyMat, 0, 0.80, -0.72, -0.10));      // motorhuv
  g.add(box(0.58, 0.05, 0.30, darkMat, 0, 0.93, -0.95, -0.10));      // gallerluftintag

  // Vindrutglas + stolpar
  g.add(box(0.68, 0.34, 0.05, glassMat, 0, 1.02, -0.30, -0.45));
  g.add(box(0.05, 0.36, 0.05, darkMat,  0.33, 1.00, -0.28, -0.45));
  g.add(box(0.05, 0.36, 0.05, darkMat, -0.33, 1.00, -0.28, -0.45));

  // Stol + ryggstöd
  g.add(box(0.68, 0.20, 1.15, seatMat, 0, 0.88, 0.42));
  g.add(box(0.68, 0.34, 0.14, seatMat, 0, 1.06, 1.00, 0.15));

  // Förare
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 3, 8), navyMat);
  torso.position.set(0, 1.20, 0.38); g.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), M(0xf1f1f1, { roughness: 0.35 }));
  helmet.position.set(0, 1.54, 0.38); g.add(helmet);
  g.add(box(0.24, 0.07, 0.03, darkMat, 0, 1.54, 0.22));              // visir
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.30, 3, 6), navyMat);
  armL.position.set(0.24, 1.18, 0.02); armL.rotation.x = -0.55; g.add(armL);
  const armR = armL.clone(); armR.position.x = -0.24; g.add(armR);

  // Styrstång + handtag
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), darkMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.06, -0.40); g.add(bar);
  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), seatMat);
  gripL.rotation.z = Math.PI / 2; gripL.position.set(0.45, 1.06, -0.40); g.add(gripL);
  const gripR = gripL.clone(); gripR.position.x = -0.45; g.add(gripR);

  // Skidor med uppböjda nosar
  for (const side of [-1, 1]) {
    g.add(box(0.26, 0.07, 1.05, skiMat, side * 0.44, 0.18, -1.02, 0, side * -0.06));
    g.add(box(0.26, 0.07, 0.26, skiMat, side * 0.44, 0.25, -1.56, -0.40, side * -0.06));
  }

  // Band + bandribbor
  g.add(box(0.60, 0.30, 1.15, trackMat, 0, 0.30, 0.62));
  const ribMat = M(0x0e0f10);
  for (let i = 0; i < 5; i++) g.add(box(0.64, 0.05, 0.09, ribMat, 0, 0.47, 0.18 + i * 0.22));

  // Avgasrör + bakre bagagehäck + baklykta
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.15; exhaust.position.set(0.26, 0.52, 1.18); g.add(exhaust);
  g.add(box(0.72, 0.05, 0.30, darkMat, 0, 1.02, 1.14));
  g.add(box(0.18, 0.10, 0.04, M(0x330000, { emissive: 0xff3333, emissiveIntensity: 0.9 }), 0, 0.95, 1.23));

  // Strålkastare: Spotlight som lyser framåt mot snön
  g.add(box(0.24, 0.14, 0.06, M(0xfff3b0, { emissive: 0xffd166, emissiveIntensity: 1 }), 0, 0.88, -1.19));
  const headBeam = new THREE.SpotLight(0xffc978, 90, 26, 0.55, 0.5, 1.6);
  headBeam.position.set(0, 0.90, -1.20);
  headBeam.target.position.set(0, 0.05, -11);
  g.add(headBeam, headBeam.target);

  return g;
}

/* Snökapor för granar (instansieras i spelet, en per träd) */
export function buildSnowCapGeometry() {
  return new THREE.ConeGeometry(0.62, 0.9, 7);
}
