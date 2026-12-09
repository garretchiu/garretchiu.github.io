export function parsePDB(text) {
  const atoms=[]; let modelSeen=false, inFirst=true;
  for(const line of text.split(/\r?\n/)) {
    if(line.startsWith('MODEL')) { if(modelSeen) inFirst=false; else modelSeen=true; continue; }
    if(line.startsWith('ENDMDL')) { if(modelSeen) break; continue; }
    if(!inFirst || !line.startsWith('ATOM  ') || line.length<54) continue;
    const alt=line[16]; if(alt && alt!==' ' && alt!=='A') continue;
    if(line.slice(12,16).trim()!=='CA') continue;
    const xyz=[Number(line.slice(30,38)),Number(line.slice(38,46)),Number(line.slice(46,54))];
    if(xyz.some(v=>!Number.isFinite(v))) continue;
    atoms.push({chain:line[21].trim()||'_',residue:Number(line.slice(22,26)),x:xyz[0],y:xyz[1],z:xyz[2]});
  }
  return atoms;
}
