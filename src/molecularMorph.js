import * as THREE from 'three';
import {parsePDB} from './pdbParser.js';
import {buildParticleTargets, matchTargetToCurrent} from './molecularShapes.js';
import {MOLECULAR_PARTICLE_CONFIG} from './molecularConfig.js';
import {particleVertexShader, particleFragmentShader} from './particleShaders.js';

const ease = value => value * value * (3 - 2 * value);

export async function startMolecularMorph(canvas) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'});
  } catch {
    return;
  }

  const response = await fetch(`${import.meta.env.BASE_URL}1tyf.pdb`);
  if (!response.ok) return;
  const chains = parsePDB(await response.text());
  const config = MOLECULAR_PARTICLE_CONFIG;
  const count = innerWidth <= config.mobileBreakpoint
    ? config.mobileCount
    : (navigator.hardwareConcurrency <= 4 ? config.reducedDesktopCount : config.desktopCount);
  const {targets, targetOrders, proteinModel} = buildParticleTargets(chains, count);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
  keyLight.position.set(-3.5, 4.5, 6);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xdde8ff, 0.45);
  fillLight.position.set(4, -2, -3);
  scene.add(fillLight);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 8.4);
  const root = new THREE.Group();
  root.position.x = innerWidth <= 800 ? 0 : 1.35;
  root.scale.setScalar(innerWidth <= 800 ? 0.76 : 1);
  scene.add(root);
  root.add(proteinModel);
  const proteinMaterials = new Set();
  proteinModel.traverse(object => { if (object.material) proteinMaterials.add(object.material); });
  const setProteinOpacity = opacity => {
    const transparent = opacity < 0.999;
    for (const proteinMaterial of proteinMaterials) {
      proteinMaterial.opacity = opacity;
      if (proteinMaterial.transparent !== transparent) {
        proteinMaterial.transparent = transparent;
        proteinMaterial.depthWrite = !transparent;
        proteinMaterial.needsUpdate = true;
      }
    }
  };
  const from = targets.protein.positions.slice();
  const to = targets.protein.positions.slice();
  const fromColors = targets.protein.colors.slice();
  const toColors = targets.protein.colors.slice();
  const drift = new Float32Array(count * 3);
  const tone = new Float32Array(count);
  let randomState = 0x4d4f4c45;
  const random = () => {
    randomState = (1664525 * randomState + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const radial = Math.sqrt(1 - z * z);
    drift[o] = Math.cos(angle) * radial;
    drift[o + 1] = Math.sin(angle) * radial;
    drift[o + 2] = z;
    tone[i] = random();
    if (!reducedMotion) {
      const spread = 0.48 + tone[i] * 0.58;
      from[o] += drift[o] * spread;
      from[o + 1] += drift[o + 1] * spread;
      from[o + 2] += drift[o + 2] * spread;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(from, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aFrom', new THREE.BufferAttribute(from, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aTo', new THREE.BufferAttribute(to, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aFromColor', new THREE.BufferAttribute(fromColors, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aToColor', new THREE.BufferAttribute(toColors, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aDrift', new THREE.BufferAttribute(drift, 3));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  geometry.setDrawRange(0, count);
  const uniforms = {
    uProgress: {value: reducedMotion ? 1 : 0},
    uTime: {value: 0},
    uPixelRatio: {value: 1},
    uPointerActive: {value: 0},
    uMotion: {value: reducedMotion ? 0 : 1},
    uBurst: {value: 0},
    uPointer: {value: new THREE.Vector2(10, 10)},
    uOpacity: {value: reducedMotion ? 0 : 0.88}
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    transparent: true,
    depthWrite: false
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  root.add(particles);

  const pointer = new THREE.Vector2(10, 10);
  let pointerActive = false;
  const setPointer = event => {
    pointer.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2);
    uniforms.uPointer.value.copy(pointer);
    uniforms.uPointerActive.value = reducedMotion ? 0 : 1;
    pointerActive = !reducedMotion;
  };
  const clearPointer = () => { uniforms.uPointerActive.value = 0; pointerActive = false; };
  const onPointerOut = event => { if (!event.relatedTarget) clearPointer(); };
  const onVisibilityChange = () => { hidden = document.hidden; lastTime = 0; };
  window.addEventListener('pointermove', setPointer, {passive: true});
  window.addEventListener('blur', clearPointer);
  window.addEventListener('pointerout', onPointerOut);

  let currentShape = 'protein';
  let proteinOpacity = reducedMotion ? 1 : 0;
  let particleOpacity = reducedMotion ? 0 : 0.88;
  let proteinOpacityFrom = proteinOpacity;
  let proteinOpacityTo = 1;
  let particleOpacityFrom = particleOpacity;
  let particleOpacityTo = 0;
  let proteinFadeStart = 0.34;
  let proteinFadeEnd = 0.96;
  let particleFadeStart = 0.12;
  let particleFadeEnd = 0.74;
  let transitionStart = 0;
  let transitionDuration = reducedMotion ? 0 : 5.2;
  let hidden = document.hidden;
  let lastTime = 0;
  let elapsed = 0;
  let frameTime = 0;
  let frameCount = 0;
  let qualityCount = count;

  function morphTo(name) {
    if (!targets[name] || name === currentShape) return;
    const progress = uniforms.uProgress.value;
    const blend = ease(progress);
    for (let i = 0; i < from.length; i += 3) {
      const particle = i / 3;
      const burst = Math.sin(Math.PI * progress) * (0.1 + tone[particle] * 0.07)
        * uniforms.uMotion.value * uniforms.uBurst.value;
      from[i] = from[i] + (to[i] - from[i]) * blend + drift[i] * burst;
      from[i + 1] = from[i + 1] + (to[i + 1] - from[i + 1]) * blend + drift[i + 1] * burst;
      from[i + 2] = from[i + 2] + (to[i + 2] - from[i + 2]) * blend + drift[i + 2] * burst;
    }
    const matched = matchTargetToCurrent(targets[name], from, targetOrders[name]);
    to.set(matched.positions);
    for (let i = 0; i < fromColors.length; i++) fromColors[i] += (toColors[i] - fromColors[i]) * blend;
    toColors.set(matched.colors);
    geometry.attributes.aFrom.needsUpdate = true;
    geometry.attributes.aTo.needsUpdate = true;
    geometry.attributes.aFromColor.needsUpdate = true;
    geometry.attributes.aToColor.needsUpdate = true;
    geometry.attributes.position.needsUpdate = true;
    currentShape = name;
    transitionStart = elapsed;
    transitionDuration = reducedMotion ? 0 : 2.8;
    uniforms.uProgress.value = reducedMotion ? 1 : 0;
    uniforms.uBurst.value = 1;
    proteinOpacityFrom = proteinOpacity;
    proteinOpacityTo = name === 'protein' ? 1 : 0;
    particleOpacityFrom = particleOpacity;
    particleOpacityTo = name === 'protein' ? 0 : 0.94;
    proteinFadeStart = name === 'protein' ? 0.34 : 0;
    proteinFadeEnd = name === 'protein' ? 0.96 : 0.72;
    particleFadeStart = name === 'protein' ? 0.12 : 0.12;
    particleFadeEnd = name === 'protein' ? 0.74 : 0.86;
    if (reducedMotion) {
      proteinOpacity = proteinOpacityTo;
      particleOpacity = particleOpacityTo;
      setProteinOpacity(proteinOpacity);
      uniforms.uOpacity.value = particleOpacity;
    }
    const label = document.querySelector('#molecular-stage');
    if (label) label.textContent = config.stageLabels[name];
  }

  const sections = config.sectionStages
    .map(([selector, shape]) => [document.querySelector(selector), shape])
    .filter(([element]) => element);
  const visibility = new Map(sections.map(([element]) => [element, false]));
  const sectionObserver = new IntersectionObserver(entries => {
    for (const entry of entries) visibility.set(entry.target, entry.isIntersecting);
    const active = sections.filter(([element]) => visibility.get(element)).sort((a, b) => {
      const center = innerHeight * 0.42;
      const ar = a[0].getBoundingClientRect(), br = b[0].getBoundingClientRect();
      return Math.abs((ar.top + ar.bottom) / 2 - center) - Math.abs((br.top + br.bottom) / 2 - center);
    })[0];
    if (active) morphTo(active[1]);
  }, {rootMargin: '-22% 0px -48% 0px', threshold: 0});
  for (const [element] of sections) sectionObserver.observe(element);

  function resize() {
    const width = innerWidth, height = innerHeight;
    root.position.x = width <= 800 ? 0 : 1.35;
    root.scale.setScalar(width <= 800 ? 0.76 : 1);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    renderer.setPixelRatio(Math.min(devicePixelRatio, width <= 700 ? 1.25 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    uniforms.uPixelRatio.value = Math.min(devicePixelRatio, width <= 700 ? 1.25 : 1.75);
  }
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVisibilityChange);

  let animationFrame = 0;
  function frame(now) {
    animationFrame = requestAnimationFrame(frame);
    if (hidden) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;
    elapsed += dt;
    frameTime += dt;
    frameCount++;
    if (frameTime > 2) {
      const fps = frameCount / frameTime;
      if (fps < 42 && qualityCount > Math.min(count, 7000)) {
        qualityCount = Math.max(Math.min(count, 7000), Math.floor(qualityCount * 0.78));
        geometry.setDrawRange(0, qualityCount);
      } else if (fps > 57 && qualityCount < count) {
        qualityCount = Math.min(count, qualityCount + 3000);
        geometry.setDrawRange(0, qualityCount);
      }
      frameTime = 0;
      frameCount = 0;
    }
    uniforms.uTime.value = elapsed;
    uniforms.uProgress.value = transitionDuration === 0 ? 1 : Math.min(1, (elapsed - transitionStart) / transitionDuration);
    const stageBlend = ease(uniforms.uProgress.value);
    const proteinBlend = THREE.MathUtils.smoothstep(stageBlend, proteinFadeStart, proteinFadeEnd);
    const particleBlend = THREE.MathUtils.smoothstep(stageBlend, particleFadeStart, particleFadeEnd);
    proteinOpacity = proteinOpacityFrom + (proteinOpacityTo - proteinOpacityFrom) * proteinBlend;
    particleOpacity = particleOpacityFrom + (particleOpacityTo - particleOpacityFrom) * particleBlend;
    setProteinOpacity(proteinOpacity);
    uniforms.uOpacity.value = particleOpacity;
    if (!reducedMotion) {
      const targetYaw = (pointerActive ? pointer.x * 0.52 : 0) + Math.sin(elapsed * 0.14) * 0.035;
      const targetPitch = (pointerActive ? -pointer.y * 0.38 : 0) + Math.sin(elapsed * 0.11) * 0.02;
      root.rotation.y += (targetYaw - root.rotation.y) * Math.min(1, dt * 5.5);
      root.rotation.x += (targetPitch - root.rotation.x) * Math.min(1, dt * 5.5);
    }
    renderer.render(scene, camera);
  }
  animationFrame = requestAnimationFrame(frame);

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(animationFrame);
    sectionObserver.disconnect();
    window.removeEventListener('pointermove', setPointer);
    window.removeEventListener('blur', clearPointer);
    window.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }, {once: true});
}
