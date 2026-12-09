export const MOLECULAR_PARTICLE_CONFIG = {
  mobileBreakpoint: 700,
  mobileCount: 18000,
  reducedDesktopCount: 32000,
  desktopCount: 56000,
  targetSeeds: {protein: 5, nucleotides: 11, aminoAcids: 23, dna: 37},
  sectionStages: [
    ['.hero', 'protein'],
    ['#about', 'nucleotides'],
    ['#experience', 'aminoAcids'],
    ['#projects', 'dna'],
    ['.skills-section', 'dna'],
    ['#contact', 'dna']
  ],
  stageLabels: {
    protein: 'ClpP PROTEIN · 1TYF',
    nucleotides: 'NUCLEOTIDES',
    aminoAcids: 'AMINO ACID CHAIN',
    dna: 'DNA DOUBLE HELIX'
  }
};
