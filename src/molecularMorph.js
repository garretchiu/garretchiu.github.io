import * as THREE from 'three';
import {parsePDB} from './pdbParser.js';
import {buildParticleTargets, matchTargetToCurrent} from './molecularShapes.js';
import {MOLECULAR_PARTICLE_CONFIG} from './molecularConfig.js';
import {particleVertexShader, particleFragmentShader} from './particleShaders.js';

const ease = value => value * value * (3 - 2 * value);
const ENTRANCE_DURATION = 3.8;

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
  const topViewYaw = Math.PI / 2;
  root.rotation.y = topViewYaw;
  root.rotation.z = Math.PI;
  scene.add(root);
  root.add(proteinModel);
  const proteinMaterials = new Set();
  proteinModel.traverse(object => { if (object.material) proteinMaterials.add(object.material); });
  const proteinDepthWrite = new Map([...proteinMaterials].map(proteinMaterial => [proteinMaterial, proteinMaterial.depthWrite]));
  const setProteinOpacity = opacity => {
    for (const proteinMaterial of proteinMaterials) proteinMaterial.opacity = opacity;
  };
  const setProteinDepthWrite = enabled => {
    for (const [proteinMaterial, originalValue] of proteinDepthWrite) {
      proteinMaterial.depthWrite = enabled ? originalValue : false;
    }
  };
  setProteinDepthWrite(false);
  setProteinOpacity(0);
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
    uProgress: {value: 1},
    uTime: {value: 0},
    uPixelRatio: {value: 1},
    uPointerActive: {value: 0},
    uMotion: {value: reducedMotion ? 0 : 1},
    uBurst: {value: 0},
    uPointer: {value: new THREE.Vector2(10, 10)},
    uOpacity: {value: 0}
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    transparent: true,
    depthWrite: false
  });
  const originalParticleDepthTest = material.depthTest;
  material.depthTest = false;
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  root.add(particles);

  const pointer = new THREE.Vector2(10, 10);
  let pointerActive = false;
  let dragging = false;
  let dragYaw = topViewYaw;
  let dragPitch = 0;
  let dragX = 0;
  let dragY = 0;
  const setPointer = event => {
    pointer.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2);
    uniforms.uPointer.value.copy(pointer);
    uniforms.uPointerActive.value = reducedMotion || entrancePhase !== 'done' ? 0 : 1;
    pointerActive = !reducedMotion && entrancePhase === 'done';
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
    if (reducedMotion || entrancePhase !== 'done' || event.button !== 0 || event.pointerType !== 'mouse' || !isOverMolecule(event)) return;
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
  let entranceOpacity = 0;
  let entranceFrom = 0;
  let entranceDotsOpacity = 0;
  let entranceDotsFrom = 0;
  let entrancePhase = 'in';
  let entranceStart = 0;
  let entranceDuration = ENTRANCE_DURATION;
  let proteinOpacity = 1;
  let particleOpacity = 0;
  let aboutVisible = false;
  let aboutProteinOpacity = 1;
  let proteinOpacityFrom = proteinOpacity;
  let proteinOpacityTo = 1;
  let particleOpacityFrom = particleOpacity;
  let particleOpacityTo = 0;
  let proteinFadeStart = 0.08;
  let proteinFadeEnd = 0.92;
  let particleFadeStart = 0.26;
  let particleFadeEnd = 1;
  let transitionStart = 0;
  let transitionDuration = 0;
  let hidden = document.hidden;
  let lastTime = 0;
  let elapsed = 0;
  let frameTime = 0;
  let frameCount = 0;
  let qualityCount = count;

  const replayProteinEntrance = event => {
    if (currentShape !== 'protein' || !isOverMolecule(event)) return;
    if (event.target.closest?.('a, button, input, textarea, select, summary, [contenteditable="true"]')) return;
    pointerActive = false;
    uniforms.uPointerActive.value = 0;
    setProteinDepthWrite(false);
    material.depthTest = false;
    entranceFrom = entranceOpacity;
    entranceDotsFrom = entranceDotsOpacity;
    entrancePhase = 'out';
    entranceStart = elapsed;
    entranceDuration = 0.42;
  };
  window.addEventListener('dblclick', replayProteinEntrance);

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
    transitionDuration = reducedMotion ? 0 : 4.4;
    uniforms.uProgress.value = reducedMotion ? 1 : 0;
    uniforms.uBurst.value = 1;
    proteinOpacityFrom = proteinOpacity;
    proteinOpacityTo = name === 'protein' ? 1 : 0;
    particleOpacityFrom = particleOpacity;
    particleOpacityTo = name === 'protein' ? 0 : 0.94;
    proteinFadeStart = name === 'protein' ? 0.08 : 0.42;
    proteinFadeEnd = name === 'protein' ? 0.86 : 1;
    particleFadeStart = name === 'protein' ? 0.1 : 0.48;
    particleFadeEnd = name === 'protein' ? 0.78 : 1;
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
  const aboutSection = document.querySelector('#about');
  const sectionObserver = new IntersectionObserver(entries => {
    for (const entry of entries) visibility.set(entry.target, entry.isIntersecting);
    aboutVisible = visibility.get(aboutSection) ?? false;
    const active = sections.filter(([element]) => visibility.get(element)).sort((a, b) => {
      const center = innerHeight * 0.42;
      const ar = a[0].getBoundingClientRect(), br = b[0].getBoundingClientRect();
      return Math.abs((ar.top + ar.bottom) / 2 - center) - Math.abs((br.top + br.bottom) / 2 - center);
    })[0];
    if (active && (currentShape !== 'protein' || active[1] === 'protein')) morphTo(active[1]);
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
    if (entrancePhase === 'in' || entrancePhase === 'out') {
      const progress = Math.min(1, (elapsed - entranceStart) / entranceDuration);
      const eased = ease(progress);
      if (entrancePhase === 'out') {
        entranceOpacity = entranceFrom * (1 - eased);
        entranceDotsOpacity = entranceDotsFrom * (1 - eased);
        if (progress >= 1) {
          entrancePhase = 'in';
          entranceFrom = 0;
          entranceDotsFrom = 0;
          entranceStart = elapsed;
          entranceDuration = ENTRANCE_DURATION;
        }
      } else {
        entranceOpacity = entranceFrom + (1 - entranceFrom) * eased;
        const dotsIn = ease(Math.min(1, progress / 0.5));
        const dotsOut = 1 - ease(Math.max(0, Math.min(1, (progress - 0.84) / 0.16)));
        entranceDotsOpacity = dotsIn * dotsOut;
        if (progress >= 1) {
          entranceOpacity = 1;
          entranceDotsOpacity = 0;
          entrancePhase = 'done';
          setProteinDepthWrite(true);
          material.depthTest = originalParticleDepthTest;
        }
      }
    }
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
    uniforms.uMotion.value = reducedMotion || entrancePhase !== 'done' ? 0 : 1;
    uniforms.uProgress.value = transitionDuration === 0 ? 1 : Math.min(1, (elapsed - transitionStart) / transitionDuration);
    const stageBlend = ease(uniforms.uProgress.value);
    const proteinBlend = THREE.MathUtils.smoothstep(stageBlend, proteinFadeStart, proteinFadeEnd);
    const particleBlend = THREE.MathUtils.smoothstep(stageBlend, particleFadeStart, particleFadeEnd);
    proteinOpacity = proteinOpacityFrom + (proteinOpacityTo - proteinOpacityFrom) * proteinBlend;
    particleOpacity = particleOpacityFrom + (particleOpacityTo - particleOpacityFrom) * particleBlend;
    const targetAboutOpacity = aboutVisible ? 0.22 : 1;
    aboutProteinOpacity += (targetAboutOpacity - aboutProteinOpacity) * Math.min(1, dt * 3.2);
    setProteinOpacity(proteinOpacity * entranceOpacity * aboutProteinOpacity);
    uniforms.uOpacity.value = (particleOpacity + (currentShape === 'protein' ? entranceDotsOpacity : 0))
      * (currentShape === 'protein' ? aboutProteinOpacity : 1);
    if (!reducedMotion && entrancePhase === 'done') {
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
    window.removeEventListener('dblclick', replayProteinEntrance);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }, {once: true});
}
