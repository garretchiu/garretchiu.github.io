import * as THREE from 'three';
import {MOLECULAR_PARTICLE_CONFIG} from './molecularConfig.js';

const atomGeometry = new THREE.SphereGeometry(1, 7, 5);
const bondGeometry = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const structureMaterial = new THREE.MeshBasicMaterial({color: 0xffffff});
const yAxis = new THREE.Vector3(0, 1, 0);
const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();

function addAtom(group, position, radius = 0.09) {
  const mesh = new THREE.Mesh(atomGeometry, structureMaterial);
  mesh.position.copy(position);
  mesh.scale.setScalar(radius);
  group.add(mesh);
}

function addBond(group, start, end, radius = 0.035) {
  const direction = end.clone().sub(start);
  const length = direction.length();
  if (length < 0.0001) return;
  const mesh = new THREE.Mesh(bondGeometry, structureMaterial);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(yAxis, direction.multiplyScalar(1 / length));
  mesh.scale.set(radius, length, radius);
  group.add(mesh);
}

function addRing(group, points, radius) {
  for (let i = 0; i < points.length; i++) {
    addAtom(group, points[i], radius);
    addBond(group, points[i], points[(i + 1) % points.length], radius * 0.42);
  }
}

function makeNucleotide(group) {
  const phosphate = new THREE.Vector3(-0.29, 0.02, 0);
  const phosphateOxygens = [
    new THREE.Vector3(-0.39, 0.14, 0.03),
    new THREE.Vector3(-0.39, -0.12, 0.03),
    new THREE.Vector3(-0.21, 0.02, 0.16),
    new THREE.Vector3(-0.21, 0.02, -0.16)
  ];
  addAtom(group, phosphate, 0.085);
  for (const oxygen of phosphateOxygens) {
    addAtom(group, oxygen, 0.052);
    addBond(group, phosphate, oxygen, 0.028);
  }

  const sugar = [
    new THREE.Vector3(-0.04, 0.13, 0.00),
    new THREE.Vector3(0.04, 0.04, 0.12),
    new THREE.Vector3(0.03, -0.10, 0.08),
    new THREE.Vector3(-0.10, -0.10, -0.05),
    new THREE.Vector3(-0.13, 0.04, -0.09)
  ];
  addRing(group, sugar, 0.055);
  addBond(group, phosphateOxygens[0], sugar[0], 0.028);

  const purineSix = [
    new THREE.Vector3(0.20, 0.10, 0), new THREE.Vector3(0.28, 0.14, 0.12),
    new THREE.Vector3(0.42, 0.08, 0.14), new THREE.Vector3(0.46, -0.03, 0.03),
    new THREE.Vector3(0.37, -0.08, -0.08), new THREE.Vector3(0.23, -0.02, -0.10)
  ];
  const purineFive = [purineSix[1], purineSix[2], new THREE.Vector3(0.53, 0.15, 0.23),
    new THREE.Vector3(0.44, 0.28, 0.22), new THREE.Vector3(0.32, 0.27, 0.14)];
  addRing(group, purineSix, 0.05);
  // Fused purine rings share their connecting bond instead of drawing it twice.
  for (let i = 2; i < purineFive.length; i++) {
    addAtom(group, purineFive[i], 0.05);
    addBond(group, purineFive[i], purineFive[(i + 1) % purineFive.length], 0.022);
  }
  addBond(group, sugar[1], purineSix[0], 0.028);
}

function createNucleotideTarget() {
  const group = new THREE.Group();
  const unitCount = 28;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < unitCount; i++) {
    const y = 1 - 2 * (i + 0.5) / unitCount;
    const radial = Math.sqrt(1 - y * y);
    const theta = i * goldenAngle;
    const direction = new THREE.Vector3(Math.cos(theta) * radial, y, Math.sin(theta) * radial);
    const unit = new THREE.Group();
    unit.position.copy(direction).multiplyScalar(1.48 + 0.12 * Math.sin(i * 1.7));
    unit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    unit.rotateZ(i * 2.399);
    makeNucleotide(unit);
    group.add(unit);
  }
  return group;
}

function createAminoAcidTarget(chains) {
  const chain = chains.find(item => item.id === 'A') || chains[0];
  const residues = chain.residues.filter(residue => residue.atoms.CA);
  const caPositions = residues.map(residue => new THREE.Vector3(...residue.atoms.CA));
  const box = new THREE.Box3().setFromPoints(caPositions);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const scale = 3.75 / Math.max(size.x, size.y, size.z);
  const group = new THREE.Group();
  const toWorld = xyz => new THREE.Vector3(...xyz).sub(center).multiplyScalar(scale);
  const worldResidues = residues.map(residue => ({residue, atoms: Object.fromEntries(
    Object.entries(residue.atoms).map(([name, xyz]) => [name, toWorld(xyz)])
  )}));

  for (let i = 0; i < worldResidues.length; i++) {
    const {atoms} = worldResidues[i];
    const n = atoms.N, ca = atoms.CA, c = atoms.C, o = atoms.O;
    if (n) addAtom(group, n, 0.062);
    if (ca) addAtom(group, ca, 0.075);
    if (c) addAtom(group, c, 0.067);
    if (o) addAtom(group, o, 0.052);
    if (n && ca) addBond(group, n, ca, 0.027);
    if (ca && c) addBond(group, ca, c, 0.027);
    if (c && o) addBond(group, c, o, 0.024);

    if (ca && n && c) {
      const sideDirection = ca.clone().sub(n).add(ca.clone().sub(c)).normalize();
      const side = atoms.CB || ca.clone().addScaledVector(sideDirection, 0.105);
      addBond(group, ca, side, 0.024);
      addAtom(group, side, 0.061);
    }
    const next = worldResidues[i + 1]?.atoms.N;
    if (c && next && c.distanceTo(next) < 0.16) addBond(group, c, next, 0.026);
  }
  return group;
}

function createDnaTarget() {
  const group = new THREE.Group();
  const basePairs = 32;
  const twist = Math.PI * 2 / 10.5;
  const rise = 0.128;
  const radius = 0.92;
  const strands = [[], []];
  for (let i = 0; i < basePairs; i++) {
    const angle = i * twist;
    const y = (i - (basePairs - 1) / 2) * rise;
    strands[0].push(new THREE.Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle)));
    strands[1].push(new THREE.Vector3(-radius * Math.cos(angle), y, -radius * Math.sin(angle)));
  }
  for (const strand of strands) {
    for (let i = 0; i < strand.length; i++) {
      addAtom(group, strand[i], 0.072);
      if (i > 0) addBond(group, strand[i - 1], strand[i], 0.036);
    }
  }
  for (let i = 0; i < basePairs; i++) {
    const [left, right] = [strands[0][i], strands[1][i]];
    const middle = left.clone().add(right).multiplyScalar(0.5);
    const first = left.clone().lerp(middle, 0.43);
    const second = middle.clone().lerp(right, 0.43);
    addBond(group, left, right, 0.025);
    addAtom(group, first, 0.045);
    addAtom(group, second, 0.045);
  }
  return group;
}

function sampleSurface(group, count, seed) {
  group.updateMatrixWorld(true);
  let triangleCount = 0;
  group.traverse(object => {
    if (object.isMesh) triangleCount += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  const triangles = new Float32Array(triangleCount * 9);
  const cumulativeAreas = new Float32Array(triangleCount);
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  let index = 0, totalArea = 0;
  group.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    const position = geometry.attributes.position;
    const indices = geometry.index;
    const n = indices ? indices.count : position.count;
    for (let i = 0; i < n; i += 3) {
      const ia = indices ? indices.getX(i) : i;
      const ib = indices ? indices.getX(i + 1) : i + 1;
      const ic = indices ? indices.getX(i + 2) : i + 2;
      va.fromBufferAttribute(position, ia).applyMatrix4(object.matrixWorld);
      vb.fromBufferAttribute(position, ib).applyMatrix4(object.matrixWorld);
      vc.fromBufferAttribute(position, ic).applyMatrix4(object.matrixWorld);
      edgeA.subVectors(vb, va);
      edgeB.subVectors(vc, va);
      const area = edgeA.cross(edgeB).length() * 0.5;
      if (area < 1e-10) continue;
      const offset = index * 9;
      triangles[offset] = va.x; triangles[offset + 1] = va.y; triangles[offset + 2] = va.z;
      triangles[offset + 3] = vb.x; triangles[offset + 4] = vb.y; triangles[offset + 5] = vb.z;
      triangles[offset + 6] = vc.x; triangles[offset + 7] = vc.y; triangles[offset + 8] = vc.z;
      totalArea += area;
      cumulativeAreas[index] = totalArea;
      index++;
    }
  });
  if (!index || totalArea === 0) return new Float32Array(count * 3);

  const output = new Float32Array(count * 3);
  let state = seed >>> 0;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const areaPick = random() * totalArea;
    let low = 0, high = index - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (cumulativeAreas[mid] < areaPick) low = mid + 1;
      else high = mid;
    }
    const offset = low * 9;
    const u = Math.sqrt(random()), v = random();
    const wa = 1 - u, wb = u * (1 - v), wc = u * v;
    const out = i * 3;
    output[out] = triangles[offset] * wa + triangles[offset + 3] * wb + triangles[offset + 6] * wc;
    output[out + 1] = triangles[offset + 1] * wa + triangles[offset + 4] * wb + triangles[offset + 7] * wc;
    output[out + 2] = triangles[offset + 2] * wa + triangles[offset + 5] * wb + triangles[offset + 8] * wc;
  }
  return output;
}

function disposeShape(group) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  group.clear();
}

function pointOrder(points) {
  const length = points.length / 3;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let i = 0; i < length; i++) box.expandByPoint(point.fromArray(points, i * 3));
  const size = box.getSize(new THREE.Vector3());
  const order = Array.from({length}, (_, i) => i);
  const keys = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    const o = i * 3;
    const x = Math.floor(((points[o] - box.min.x) / (size.x || 1)) * 1023);
    const y = Math.floor(((points[o + 1] - box.min.y) / (size.y || 1)) * 1023);
    const z = Math.floor(((points[o + 2] - box.min.z) / (size.z || 1)) * 1023);
    keys[i] = x * 1048576 + y * 1024 + z;
  }
  order.sort((a, b) => keys[a] - keys[b]);
  return order;
}

function matchTargetToCurrent(target, current, toOrder) {
  const fromOrder = pointOrder(current);
  const matched = new Float32Array(target.length);
  const count = current.length / 3;
  for (let rank = 0; rank < count; rank++) {
    const from = fromOrder[rank] * 3;
    const to = toOrder[rank] * 3;
    matched.set(target.subarray(to, to + 3), from);
  }
  return matched;
}

export function buildParticleTargets(chains, count) {
  const shapeBuilders = {
    nucleotides: () => createNucleotideTarget(),
    aminoAcids: () => createAminoAcidTarget(chains),
    dna: () => createDnaTarget()
  };
  const targets = {};
  for (const [name, build] of Object.entries(shapeBuilders)) {
    const shape = build();
    targets[name] = sampleSurface(shape, count, MOLECULAR_PARTICLE_CONFIG.targetSeeds[name]);
    disposeShape(shape);
  }
  const targetOrders = Object.fromEntries(Object.entries(targets).map(([name, points]) => [name, pointOrder(points)]));
  return {targets, targetOrders};
}

export {matchTargetToCurrent};
