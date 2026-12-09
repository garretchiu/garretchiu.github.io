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
  const {targets, targetOrders} = buildParticleTargets(chains, count);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 8.4);
  const root = new THREE.Group();
  root.position.x = innerWidth <= 800 ? 0 : 1.35;
  root.scale.setScalar(innerWidth <= 800 ? 0.76 : 1);
  scene.add(root);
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

  const proteinGeometry = new THREE.BufferGeometry();
  const proteinPositions = targets.protein.positions;
  proteinGeometry.setAttribute('position', new THREE.BufferAttribute(proteinPositions, 3));
  proteinGeometry.setAttribute('aFrom', new THREE.BufferAttribute(proteinPositions, 3));
  proteinGeometry.setAttribute('aTo', new THREE.BufferAttribute(proteinPositions, 3));
  proteinGeometry.setAttribute('aFromColor', new THREE.BufferAttribute(targets.protein.colors, 3));
  proteinGeometry.setAttribute('aToColor', new THREE.BufferAttribute(targets.protein.colors, 3));
  proteinGeometry.setAttribute('aDrift', new THREE.BufferAttribute(drift, 3));
  proteinGeometry.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  proteinGeometry.setDrawRange(0, count);
  const proteinUniforms = THREE.UniformsUtils.clone(uniforms);
  proteinUniforms.uProgress.value = 1;
  proteinUniforms.uMotion.value = 0;
  proteinUniforms.uBurst.value = 0;
  proteinUniforms.uPointerActive.value = 0;
  proteinUniforms.uOpacity.value = reducedMotion ? 0.96 : 0;
  const proteinMaterial = new THREE.ShaderMaterial({
    uniforms: proteinUniforms,
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    transparent: true,
    depthWrite: false
  });
  const proteinDots = new THREE.Points(proteinGeometry, proteinMaterial);
  proteinDots.frustumCulled = false;
  root.add(proteinDots);

  const pointer = new THREE.Vector2(10, 10);
  let pointerActive = false;
  let dragging = false;
  let dragYaw = 0;
  let dragPitch = 0;
  let dragX = 0;
  let dragY = 0;
  const setPointer = event => {
    pointer.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2);
    uniforms.uPointer.value.copy(pointer);
    uniforms.uPointerActive.value = reducedMotion ? 0 : 1;
    pointerActive = !reducedMotion;
    if (dragging) {
      dragYaw += (event.clientX - dragX) * 0.012;
      dragPitch = THREE.MathUtils.clamp(dragPitch + (event.clientY - dragY) * 0.009, -Math.PI * 0.48, Math.PI * 0.48);
      dragX = event.clientX;
      dragY = event.clientY;
    }
  };
  const isOverMolecule = event => {
    root.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const center = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld).project(camera);
    const radius = 2.35 * root.scale.x;
    const radiusY = radius / (camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const radiusX = radiusY / camera.aspect;
    const x = event.clientX / innerWidth * 2 - 1;
    const y = 1 - event.clientY / innerHeight * 2;
    return Math.abs(x - center.x) <= radiusX && Math.abs(y - center.y) <= radiusY;
  };
  const beginDrag = event => {
    if (reducedMotion || event.button !== 0 || event.pointerType !== 'mouse' || !isOverMolecule(event)) return;
    if (event.target.closest?.('a, button, input, textarea, select, summary, [contenteditable="true"], .nav, .hero-copy, .about-copy, .timeline-item, .project-card, .skill-group, .contact-inner, h1, h2, h3, p, .section-label, .section-heading, .scroll-cue')) return;
    dragging = true;
    dragYaw = root.rotation.y;
    dragPitch = root.rotation.x;
    dragX = event.clientX;
    dragY = event.clientY;
    document.documentElement.classList.add('molecule-dragging');
    event.preventDefault();
  };
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const idleYaw = Math.sin(elapsed * 0.14) * 0.035;
    const idlePitch = Math.sin(elapsed * 0.11) * 0.02;
    const hoverYaw = pointerActive ? pointer.x * 0.22 : 0;
    const hoverPitch = pointerActive ? -pointer.y * 0.14 : 0;
    dragYaw = root.rotation.y - idleYaw - hoverYaw;
    dragPitch = root.rotation.x - idlePitch - hoverPitch;
    document.documentElement.classList.remove('molecule-dragging');
  };
  const clearPointer = () => {
    endDrag();
    uniforms.uPointerActive.value = 0;
    pointerActive = false;
  };
  const onPointerOut = event => { if (!event.relatedTarget) clearPointer(); };
  const onVisibilityChange = () => { hidden = document.hidden; lastTime = 0; };
  window.addEventListener('pointermove', setPointer, {passive: true});
  window.addEventListener('pointerdown', beginDrag, {passive: false});
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', clearPointer);
  window.addEventListener('pointerout', onPointerOut);

  let currentShape = 'protein';
  let proteinOpacity = reducedMotion ? 0.96 : 0;
  let particleOpacity = reducedMotion ? 0 : 0.88;
  let proteinOpacityFrom = proteinOpacity;
  let proteinOpacityTo = 0.96;
  let particleOpacityFrom = particleOpacity;
  let particleOpacityTo = 0;
  let proteinFadeStart = 0.08;
  let proteinFadeEnd = 0.92;
  let particleFadeStart = 0.18;
  let particleFadeEnd = 0.78;
  let transitionStart = 0;
  let transitionDuration = reducedMotion ? 0 : 5.2;
  let hidden = document.hidden;
  let lastTime = 0;
  let elapsed = 0;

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
    transitionDuration = reducedMotion ? 0 : 4.8;
    uniforms.uProgress.value = reducedMotion ? 1 : 0;
    uniforms.uBurst.value = 1;
    proteinOpacityFrom = proteinOpacity;
    proteinOpacityTo = name === 'protein' ? 0.96 : 0;
    particleOpacityFrom = particleOpacity;
    particleOpacityTo = name === 'protein' ? 0 : 0.92;
    proteinFadeStart = name === 'protein' ? 0.08 : 0.5;
    proteinFadeEnd = name === 'protein' ? 0.88 : 1;
    particleFadeStart = name === 'protein' ? 0.18 : 0.76;
    particleFadeEnd = name === 'protein' ? 0.8 : 1;
    if (reducedMotion) {
      proteinOpacity = proteinOpacityTo;
      particleOpacity = particleOpacityTo;
      proteinUniforms.uOpacity.value = proteinOpacity;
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
    proteinUniforms.uPixelRatio.value = uniforms.uPixelRatio.value;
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
    uniforms.uTime.value = elapsed;
    uniforms.uProgress.value = transitionDuration === 0 ? 1 : Math.min(1, (elapsed - transitionStart) / transitionDuration);
    const stageBlend = ease(uniforms.uProgress.value);
    const proteinBlend = THREE.MathUtils.smoothstep(stageBlend, proteinFadeStart, proteinFadeEnd);
    const particleBlend = THREE.MathUtils.smoothstep(stageBlend, particleFadeStart, particleFadeEnd);
    proteinOpacity = proteinOpacityFrom + (proteinOpacityTo - proteinOpacityFrom) * proteinBlend;
    particleOpacity = particleOpacityFrom + (particleOpacityTo - particleOpacityFrom) * particleBlend;
    proteinUniforms.uTime.value = elapsed;
    proteinUniforms.uOpacity.value = proteinOpacity;
    uniforms.uOpacity.value = particleOpacity;
    particles.visible = particleOpacity > 0.001;
    proteinDots.visible = proteinOpacity > 0.001;
    if (!reducedMotion) {
      const targetYaw = dragging ? dragYaw : dragYaw + (pointerActive ? pointer.x * 0.22 : 0) + Math.sin(elapsed * 0.14) * 0.035;
      const targetPitch = dragging ? dragPitch : dragPitch + (pointerActive ? -pointer.y * 0.14 : 0) + Math.sin(elapsed * 0.11) * 0.02;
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
    window.removeEventListener('pointerdown', beginDrag);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('blur', clearPointer);
    window.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    geometry.dispose();
    proteinGeometry.dispose();
    material.dispose();
    proteinMaterial.dispose();
    renderer.dispose();
  }, {once: true});
}
