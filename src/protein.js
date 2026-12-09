import * as THREE from 'three';
import {parsePDB} from './pdbParser.js';

// Jmol-like chain colors sampled by eye from the 1TYF reference GIF.
const CHAIN_COLORS = [
  '#d579cf', '#dc796d', '#82ae36', '#34b6c9', '#d85950', '#8d5597', '#56b3d2',
  '#55c2bf', '#add65a', '#82be72', '#c49a66', '#e88dac', '#e6d74e', '#a888bd'
];
const HELIX_WIDTH = 0.12;
const SHEET_WIDTH = 0.24;
const LOOP_RADIUS = 0.026;

const point = xyz => new THREE.Vector3(xyz[0], xyz[1], xyz[2]);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function splitRuns(residues) {
  const runs = [];
  let current = [];
  for (const residue of residues) {
    if (!residue.atoms.CA) {
      if (current.length > 1) runs.push(current);
      current = [];
      continue;
    }
    const previous = current[current.length - 1];
    if (previous && point(previous.atoms.CA).distanceTo(point(residue.atoms.CA)) > 4.5) {
      if (current.length > 1) runs.push(current);
      current = [];
    }
    current.push(residue);
  }
  if (current.length > 1) runs.push(current);
  return runs;
}

function makeRibbonGeometry(residues, scale, center, width, arrow) {
  const ca = residues.map(residue => point(residue.atoms.CA).sub(center).multiplyScalar(scale));
  const controls = [];
  ca.forEach((position, i) => {
    const tangent = ca[Math.min(i + 1, ca.length - 1)].clone().sub(ca[Math.max(i - 1, 0)]).normalize();
    const residue = residues[i];
    let direction = null;
    if (residue.atoms.N && residue.atoms.C) {
      const n = point(residue.atoms.N).sub(point(residue.atoms.CA));
      const c = point(residue.atoms.C).sub(point(residue.atoms.CA));
      direction = n.cross(c).cross(tangent).normalize();
    }
    if (!direction || direction.lengthSq() < 0.01) {
      const fallback = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      direction = tangent.clone().cross(fallback).cross(tangent).normalize();
    }
    if (controls.length && direction.dot(controls[controls.length - 1].width) < 0) direction.negate();
    controls.push({position, width: direction});
  });

  const divisionsPerResidue = 3;
  const steps = (ca.length - 1) * divisionsPerResidue + 1;
  const curve = new THREE.CatmullRomCurve3(ca, false, 'centripetal');
  const positionArray = new Float32Array(steps * 6);
  const indices = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const scaled = t * (controls.length - 1);
    const controlIndex = Math.min(controls.length - 2, Math.floor(scaled));
    const fraction = scaled - controlIndex;
    const centerPoint = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const axis = controls[controlIndex].width.clone().lerp(controls[controlIndex + 1].width, fraction);
    axis.addScaledVector(tangent, -axis.dot(tangent)).normalize();
    const arrowScale = arrow ? clamp((1 - t) * (steps - 1) / 5, 0, 1) : 1;
    const halfWidth = width * arrowScale;
    const offset = i * 6;
    positionArray[offset] = centerPoint.x + axis.x * halfWidth;
    positionArray[offset + 1] = centerPoint.y + axis.y * halfWidth;
    positionArray[offset + 2] = centerPoint.z + axis.z * halfWidth;
    positionArray[offset + 3] = centerPoint.x - axis.x * halfWidth;
    positionArray[offset + 4] = centerPoint.y - axis.y * halfWidth;
    positionArray[offset + 5] = centerPoint.z - axis.z * halfWidth;
    if (i < steps - 1) {
      const left = i * 2, right = left + 1, nextLeft = left + 2, nextRight = left + 3;
      indices.push(left, right, nextLeft, right, nextRight, nextLeft);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positionArray, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeLoopGeometry(residues, scale, center) {
  const points = residues.map(residue => point(residue.atoms.CA).sub(center).multiplyScalar(scale));
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, Math.max(10, (points.length - 1) * 5), LOOP_RADIUS, 5, false);
}

function mergeSegmentGeometries(geometries) {
  const positions = [];
  const indices = [];
  let vertexOffset = 0;
  for (const geometry of geometries) {
    const position = geometry.attributes.position.array;
    for (const value of position) positions.push(value);
    const index = geometry.getIndex();
    if (index) {
      for (const value of index.array) indices.push(value + vertexOffset);
    } else {
      for (let i = 0; i < position.length / 3; i++) indices.push(i + vertexOffset);
    }
    vertexOffset += position.length / 3;
    geometry.dispose();
  }
  const combined = new THREE.BufferGeometry();
  combined.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  combined.setIndex(indices);
  combined.computeVertexNormals();
  return combined;
}

function createProtein(chains, root, scale, center) {
  const meshes = [];
  chains.forEach((chain, chainIndex) => {
    const geometries = [];
    for (const run of splitRuns(chain.residues)) {
      let start = 0;
      while (start < run.length) {
        const type = run[start].secondary;
        let end = start + 1;
        while (end < run.length && run[end].secondary === type) end++;
        const segment = run.slice(start, end);
        if (segment.length > 1) {
          const geometry = type === 'loop'
            ? makeLoopGeometry(segment, scale, center)
            : makeRibbonGeometry(segment, scale, center, type === 'sheet' ? SHEET_WIDTH : HELIX_WIDTH, type === 'sheet');
          geometries.push(geometry);
        }
        start = end;
      }
    }
    if (!geometries.length) return;
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color(CHAIN_COLORS[chainIndex % CHAIN_COLORS.length]),
      specular: new THREE.Color('#777777'),
      shininess: 38,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#000000')
    });
    const mesh = new THREE.Mesh(mergeSegmentGeometries(geometries), material);
    mesh.userData.chain = chain.id;
    root.add(mesh);
    meshes.push(mesh);
  });
  return meshes;
}

export async function startProtein(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'});
  } catch {
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 8.4);
  const root = new THREE.Group();
  const baseRotation = new THREE.Euler(-0.18, 0.18, 0.32);
  const basePosition = new THREE.Vector3(1.05, 0, 0);
  root.rotation.copy(baseRotation);
  root.position.copy(basePosition);
  scene.add(root);
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
  keyLight.position.set(-3, 5, 7);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.75);
  fillLight.position.set(4, -3, -2);
  scene.add(fillLight);

  let chains;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}1tyf.pdb`);
    if (!response.ok) return;
    chains = parsePDB(await response.text());
  } catch {
    return;
  }
  const residues = chains.flatMap(chain => chain.residues).filter(residue => residue.atoms.CA);
  if (!residues.length) return;

  const bounds = new THREE.Box3();
  for (const residue of residues) bounds.expandByPoint(point(residue.atoms.CA));
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 4.2 / Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y, bounds.max.z - bounds.min.z);
  const meshes = createProtein(chains, root, scale, center);

  const pointer = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster();
  let inside = false;
  let hoveredChain = null;
  let hidden = document.hidden;
  let elapsed = 0;
  let lastTime = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = canvas.closest('.hero');

  const onPointerMove = event => {
    const rect = hero.getBoundingClientRect();
    inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) return;
    const canvasRect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - canvasRect.left) / canvasRect.width * 2 - 1, 1 - (event.clientY - canvasRect.top) / canvasRect.height * 2);
  };
  const onPointerLeave = () => { inside = false; hoveredChain = null; };
  const onVisibilityChange = () => { hidden = document.hidden; lastTime = 0; };
  window.addEventListener('pointermove', onPointerMove, {passive: true});
  hero.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function resize() {
    const width = innerWidth;
    const height = hero.clientHeight || innerHeight;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function frame(now) {
    requestAnimationFrame(frame);
    if (hidden) return;
    const dt = Math.min(0.04, (now - lastTime) / 1000 || 0);
    lastTime = now;
    elapsed += dt;

    const targetY = baseRotation.y + (inside && !reducedMotion ? pointer.x * 0.44 : 0);
    const targetX = baseRotation.x + (inside && !reducedMotion ? -pointer.y * 0.3 : 0);
    root.rotation.y += (targetY + (reducedMotion ? 0 : Math.sin(elapsed * 0.12) * 0.035) - root.rotation.y) * 0.075;
    root.rotation.x += (targetX - root.rotation.x) * 0.075;
    const targetPositionX = basePosition.x + (inside && !reducedMotion ? pointer.x * 0.26 : 0);
    const targetPositionY = inside && !reducedMotion ? -pointer.y * 0.16 : basePosition.y;
    root.position.x += (targetPositionX - root.position.x) * 0.075;
    root.position.y += (targetPositionY - root.position.y) * 0.075;

    raycaster.setFromCamera(pointer, camera);
    const hit = inside ? raycaster.intersectObjects(meshes, false)[0] : null;
    const nextChain = hit ? hit.object.userData.chain : null;
    if (nextChain !== hoveredChain) {
      hoveredChain = nextChain;
      for (const mesh of meshes) {
        const active = hoveredChain && mesh.userData.chain === hoveredChain;
        mesh.material.emissive.set(active ? '#383838' : '#000000');
        mesh.material.emissiveIntensity = active ? 0.42 : 0;
      }
      canvas.style.cursor = hoveredChain ? 'pointer' : '';
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
