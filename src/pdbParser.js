const atomNames = new Set(['N', 'CA', 'C', 'O', 'CB']);

export function parsePDB(text) {
  const secondary = [];
  const chainMap = new Map();
  let modelSeen = false;
  let inFirstModel = true;
  let atomsStarted = false;

  for (const line of text.split(/\r?\n/)) {
    const record = line.slice(0, 6).trim();
    if (record === 'MODEL') {
      if (modelSeen) inFirstModel = false;
      else modelSeen = true;
      continue;
    }
    if (record === 'ENDMDL') {
      if (modelSeen) break;
      continue;
    }

    if (!atomsStarted && record === 'HELIX') {
      secondary.push({type: 'helix', chain: line[19].trim() || '_', start: Number(line.slice(21, 25)), end: Number(line.slice(33, 37))});
      continue;
    }
    if (!atomsStarted && record === 'SHEET') {
      secondary.push({type: 'sheet', chain: line[21].trim() || '_', start: Number(line.slice(22, 26)), end: Number(line.slice(33, 37))});
      continue;
    }
    if (record !== 'ATOM' || !inFirstModel || line.length < 54) continue;
    atomsStarted = true;

    const alt = line[16];
    if (alt && alt !== ' ' && alt !== 'A') continue;
    const atom = line.slice(12, 16).trim();
    if (!atomNames.has(atom)) continue;

    const chainId = line[21].trim() || '_';
    const residueNumber = Number(line.slice(22, 26));
    const insertion = line[26].trim();
    const residueKey = `${residueNumber}${insertion}`;
    const xyz = [Number(line.slice(30, 38)), Number(line.slice(38, 46)), Number(line.slice(46, 54))];
    if (xyz.some(value => !Number.isFinite(value))) continue;

    if (!chainMap.has(chainId)) chainMap.set(chainId, new Map());
    const residues = chainMap.get(chainId);
    if (!residues.has(residueKey)) residues.set(residueKey, {
      chain: chainId,
      number: residueNumber,
      insertion,
      name: line.slice(17, 20).trim(),
      atoms: {},
      secondary: 'loop'
    });
    const residue = residues.get(residueKey);
    if (!residue.atoms[atom] || alt === 'A') residue.atoms[atom] = xyz;
  }

  const chains = [...chainMap].map(([id, residueMap]) => {
    const residues = [...residueMap.values()].sort((a, b) => a.number - b.number || a.insertion.localeCompare(b.insertion));
    for (const residue of residues) {
      const region = secondary.find(item => item.chain === id && residue.number >= item.start && residue.number <= item.end);
      if (region) residue.secondary = region.type;
    }
    return {id, residues};
  });

  return chains;
}
