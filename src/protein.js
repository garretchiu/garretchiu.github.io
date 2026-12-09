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
  const center=min.map((v,k)=>(v+max[k])/2), scale=4.4/Math.max(...max.map((v,k)=>v-min[k]));
  const rest=new Float32Array(atoms.length*3), pos=new Float32Array(atoms.length*3), vel=new Float32Array(atoms.length*3), colors=new Float32Array(atoms.length*3), color=new THREE.Color();
  const chainIndex=new Map(chains.map((c,i)=>[c,i])), seen=new Map(chains.map(c=>[c,0])); atoms.forEach((a,i)=>{const o=i*3;rest[o]=(a.x-center[0])*scale;rest[o+1]=(a.y-center[1])*scale;rest[o+2]=(a.z-center[2])*scale;pos.set(rest.subarray(o,o+3),o); const ci=chainIndex.get(a.chain), n=seen.get(a.chain), t=n/Math.max(1,grouped.get(a.chain).length-1);seen.set(a.chain,n+1); color.setHSL(.49+ci/14*.24+t*.035,.66,.55); colors.set(color.toArray(),o);});
  console.info(`1TYF alpha-carbon atoms: ${atoms.length}`);
  // Turn each C-alpha trace into a broad, colored ribbon instead of a cloud of beads.
  const ribbons=[];
  for(const chain of chains){
    const chainAtoms=grouped.get(chain), indices=chainAtoms.map(a=>atoms.indexOf(a));
    const positions=new Float32Array(indices.length*6), ribbonColors=new Float32Array(indices.length*6), ribbonIndices=[];
    for(let i=0;i<indices.length;i++){
      const atomColor=colors.subarray(indices[i]*3,indices[i]*3+3);
      ribbonColors.set(atomColor,i*6); ribbonColors.set(atomColor,i*6+3);
      if(i<indices.length-1){const a=i*2,b=a+1,c=a+2,d=a+3;ribbonIndices.push(a,c,b,b,c,d);}
    }
    const ribbonGeo=new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
    ribbonGeo.setAttribute('color',new THREE.BufferAttribute(ribbonColors,3));
    ribbonGeo.setIndex(ribbonIndices); ribbonGeo.computeVertexNormals();
    const ribbon=new THREE.Mesh(ribbonGeo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.38,metalness:.06,emissive:0x173d42,emissiveIntensity:.65}));
    root.add(ribbon); ribbons.push({indices,geometry:ribbonGeo});
  }
  let pointer=new THREE.Vector2(9,9), active=false, target=new THREE.Vector2(), elapsed=0, last=0,acc=0, hidden=false;
  const onMove=e=>{pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);active=true}; window.addEventListener('pointermove',onMove,{passive:true});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.position.x=innerWidth>720?.55:0;camera.updateProjectionMatrix()} resize();window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{hidden=document.hidden;last=0});
  const raycaster=new THREE.Raycaster();
  function frame(now){requestAnimationFrame(frame);if(hidden)return;const dt=Math.min(.04,(now-last)/1000||0);last=now; elapsed+=dt;
    if(!reduced){acc+=dt;const step=1/120;while(acc>=step){raycaster.setFromCamera(pointer,camera);const origin=raycaster.ray.origin,direction=raycaster.ray.direction;for(let i=0;i<atoms.length;i++){const o=i*3,rx=pos[o]-origin.x,ry=pos[o+1]-origin.y,rz=pos[o+2]-origin.z,along=Math.max(0,rx*direction.x+ry*direction.y+rz*direction.z),dx=rx-along*direction.x,dy=ry-along*direction.y,dz=rz-along*direction.z,d=Math.hypot(dx,dy,dz);let fx=(rest[o]-pos[o])*SPRING_STIFFNESS,fy=(rest[o+1]-pos[o+1])*SPRING_STIFFNESS,fz=(rest[o+2]-pos[o+2])*SPRING_STIFFNESS;if(active&&d<REPULSION_RADIUS){const f=REPULSION_STRENGTH*Math.pow(1-d/REPULSION_RADIUS,2)/(d||1);fx+=dx*f;fy+=dy*f;fz+=dz*f;}vel[o]=(vel[o]+fx*step)*Math.exp(-DAMPING*step);vel[o+1]=(vel[o+1]+fy*step)*Math.exp(-DAMPING*step);vel[o+2]=(vel[o+2]+fz*step)*Math.exp(-DAMPING*step);pos[o]+=vel[o]*step;pos[o+1]+=vel[o+1]*step;pos[o+2]+=vel[o+2]*step;}acc-=step;}}
    root.rotation.y=reduced?0:Math.sin(elapsed*.18)*.15+pointer.x*PARALLAX_AMOUNT;root.rotation.x=reduced?0:.34+pointer.y*PARALLAX_AMOUNT;root.rotation.z=reduced?.34:.34+elapsed*.035;
    for(const ribbon of ribbons){
      const points=ribbon.indices, attr=ribbon.geometry.attributes.position, width=.095;
      for(let i=0;i<points.length;i++){
        const idx=points[i]*3, prev=points[Math.max(0,i-1)]*3, next=points[Math.min(points.length-1,i+1)]*3;
        const tx=pos[next]-pos[prev],ty=pos[next+1]-pos[prev+1],tz=pos[next+2]-pos[prev+2],len=Math.hypot(tx,ty,tz)||1;
        let nx=-ty/len,ny=tx/len,nz=0,nlen=Math.hypot(nx,ny,nz);
        if(nlen<.001){nx=1;ny=0;nz=0;nlen=1;} nx/=nlen;ny/=nlen;nz/=nlen;
        const o=i*6, jit=reduced?0:Math.sin(elapsed*1.2+i*.19)*IDLE_JITTER;
        attr.array[o]=pos[idx]+nx*width+jit; attr.array[o+1]=pos[idx+1]+ny*width; attr.array[o+2]=pos[idx+2]+nz*width;
        attr.array[o+3]=pos[idx]-nx*width+jit; attr.array[o+4]=pos[idx+1]-ny*width; attr.array[o+5]=pos[idx+2]-nz*width;
      }
      attr.needsUpdate=true; ribbon.geometry.computeVertexNormals();
    }
    renderer.render(scene,camera);
  } requestAnimationFrame(frame);
}
