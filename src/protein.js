import * as THREE from 'three';
import {parsePDB} from './pdbParser.js';
// Physics tuning: cursor influence range in scene units.
export const REPULSION_RADIUS = 0.48;
// Peak outward force when an atom lies on the cursor ray.
export const REPULSION_STRENGTH = 8;
// Spring pull that returns displaced atoms to their molecular positions.
export const SPRING_STIFFNESS = 18;
// Velocity loss per second; lower values produce longer, softer bounces.
export const DAMPING = 5.5;
// Amplitude of subtle organic motion, in scene units.
export const IDLE_JITTER = 0.012;
// Strength of cursor-driven tilt, in radians.
export const PARALLAX_AMOUNT = 0.055;
// The file already contains all 14 chains; its only BIOMT is identity.
export const USE_BIOMT = true;

export async function startProtein(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'}); } catch { return; }
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(36,1,.1,100);
  camera.position.z=9;
  const root=new THREE.Group(); root.rotation.z=.34; scene.add(root);
  scene.add(new THREE.AmbientLight(0xffffff,2));
  const light=new THREE.PointLight(0x82e7dc,48); light.position.set(-3,4,6); scene.add(light);
  let atoms=[];
  try { atoms=parsePDB(await (await fetch(`${import.meta.env.BASE_URL}1tyf.pdb`)).text()); } catch { return; }
  if(!atoms.length)return;
  const chains=[...new Set(atoms.map(a=>a.chain))], grouped=new Map(chains.map(c=>[c,[]])); atoms.forEach(a=>grouped.get(a.chain).push(a));
  let links=[]; for(const arr of grouped.values()) for(let i=1;i<arr.length;i++) if(Math.hypot(arr[i].x-arr[i-1].x,arr[i].y-arr[i-1].y,arr[i].z-arr[i-1].z)<=4.5) links.push([atoms.indexOf(arr[i-1]),atoms.indexOf(arr[i])]);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]; atoms.forEach(a=>[a.x,a.y,a.z].forEach((v,k)=>{min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v)}));
  const center=min.map((v,k)=>(v+max[k])/2), scale=3.6/Math.max(...max.map((v,k)=>v-min[k]));
  const rest=new Float32Array(atoms.length*3), pos=new Float32Array(atoms.length*3), vel=new Float32Array(atoms.length*3), colors=new Float32Array(atoms.length*3), color=new THREE.Color();
  const chainIndex=new Map(chains.map((c,i)=>[c,i])), seen=new Map(chains.map(c=>[c,0])); atoms.forEach((a,i)=>{const o=i*3;rest[o]=(a.x-center[0])*scale;rest[o+1]=(a.y-center[1])*scale;rest[o+2]=(a.z-center[2])*scale;pos.set(rest.subarray(o,o+3),o); const ci=chainIndex.get(a.chain), n=seen.get(a.chain), t=n/Math.max(1,grouped.get(a.chain).length-1);seen.set(a.chain,n+1); color.setHSL(.49+ci/14*.24+t*.035,.66,.55); colors.set(color.toArray(),o);});
  console.info(`1TYF alpha-carbon atoms: ${atoms.length}`);
  const geo=new THREE.SphereGeometry(.032,atoms.length>6000?5:7,atoms.length>6000?4:6), mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.12});
  const mesh=new THREE.InstancedMesh(geo,mat,atoms.length); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor=new THREE.InstancedBufferAttribute(colors,3); root.add(mesh);
  const linePositions=new Float32Array(links.length*6), lineGeo=new THREE.BufferGeometry(); lineGeo.setAttribute('position',new THREE.BufferAttribute(linePositions,3).setUsage(THREE.DynamicDrawUsage)); const bonds=new THREE.LineSegments(lineGeo,new THREE.LineBasicMaterial({color:0x8bd9d2,transparent:true,opacity:.27}));root.add(bonds);
  const dummy=new THREE.Object3D(); let pointer=new THREE.Vector2(9,9), active=false, target=new THREE.Vector2(), elapsed=0, last=0,acc=0, hidden=false;
  const onMove=e=>{pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);active=true}; window.addEventListener('pointermove',onMove,{passive:true});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.position.x=innerWidth>720?.55:0;camera.updateProjectionMatrix()} resize();window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{hidden=document.hidden;last=0});
  const raycaster=new THREE.Raycaster();
  function frame(now){requestAnimationFrame(frame);if(hidden)return;const dt=Math.min(.04,(now-last)/1000||0);last=now; elapsed+=dt;
    if(!reduced){acc+=dt;const step=1/120;while(acc>=step){raycaster.setFromCamera(pointer,camera);const origin=raycaster.ray.origin,direction=raycaster.ray.direction;for(let i=0;i<atoms.length;i++){const o=i*3,rx=pos[o]-origin.x,ry=pos[o+1]-origin.y,rz=pos[o+2]-origin.z,along=Math.max(0,rx*direction.x+ry*direction.y+rz*direction.z),dx=rx-along*direction.x,dy=ry-along*direction.y,dz=rz-along*direction.z,d=Math.hypot(dx,dy,dz);let fx=(rest[o]-pos[o])*SPRING_STIFFNESS,fy=(rest[o+1]-pos[o+1])*SPRING_STIFFNESS,fz=(rest[o+2]-pos[o+2])*SPRING_STIFFNESS;if(active&&d<REPULSION_RADIUS){const f=REPULSION_STRENGTH*Math.pow(1-d/REPULSION_RADIUS,2)/(d||1);fx+=dx*f;fy+=dy*f;fz+=dz*f;}vel[o]=(vel[o]+fx*step)*Math.exp(-DAMPING*step);vel[o+1]=(vel[o+1]+fy*step)*Math.exp(-DAMPING*step);vel[o+2]=(vel[o+2]+fz*step)*Math.exp(-DAMPING*step);pos[o]+=vel[o]*step;pos[o+1]+=vel[o+1]*step;pos[o+2]+=vel[o+2]*step;}acc-=step;}}
    root.rotation.y=reduced?0:Math.sin(elapsed*.18)*.15+pointer.x*PARALLAX_AMOUNT;root.rotation.x=reduced?0:.34+pointer.y*PARALLAX_AMOUNT;root.rotation.z=reduced?.34:.34+elapsed*.035;
    for(let i=0;i<atoms.length;i++){const o=i*3,jit=reduced?0:Math.sin(elapsed*1.2+i*.19)*IDLE_JITTER;dummy.position.set(pos[o]+jit,pos[o+1],pos[o+2]);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}mesh.instanceMatrix.needsUpdate=true;
    for(let i=0;i<links.length;i++){const [a,b]=links[i],o=i*6;linePositions.set(pos.subarray(a*3,a*3+3),o);linePositions.set(pos.subarray(b*3,b*3+3),o+3)}lineGeo.attributes.position.needsUpdate=true;
    renderer.render(scene,camera);
  } requestAnimationFrame(frame);
}
