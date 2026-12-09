export const MOLECULAR_PARTICLE_CONFIG = {
  mobileBreakpoint: 700,
  mobileCount: 7000,
  reducedDesktopCount: 14000,
  desktopCount: 24000,
  targetSeeds: {nucleotides: 11, aminoAcids: 23, dna: 37},
  sectionStages: [
    ['.hero', 'nucleotides'],
    ['#about', 'aminoAcids'],
    ['#experience', 'aminoAcids'],
    ['#projects', 'dna'],
    ['.skills-section', 'dna'],
    ['#contact', 'dna']
  ],
  stageLabels: {
    nucleotides: 'NUCLEOTIDES',
    aminoAcids: 'AMINO ACID CHAIN',
    dna: 'DNA DOUBLE HELIX'
  }
};
