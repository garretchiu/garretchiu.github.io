export const content = {
  name: 'Garret Chiu', initials: 'G', role: 'Biochemistry student · aspiring research scientist',
  tagline: 'Curious about the molecular machinery of life.', interests: '[INTERESTS] — protein engineering, molecular biology, and therapeutic discovery.',
  seeking: 'Summer 2027 internships in molecular biology & drug discovery',
  about: [
    'I am a Biochemistry and Molecular Biology student at the University of Massachusetts Amherst with research experience in protein biochemistry, molecular biology, and cell biology. As an undergraduate researcher, I study protein degradation pathways and DNA methylation, developing and optimizing biochemical assays to investigate protein function and protease-substrate interactions.',
    'I am passionate about understanding the molecular mechanisms underlying disease and exploring how fundamental cellular processes can be harnessed to develop innovative therapeutics. I hope to contribute to research that bridges fundamental biological discovery and therapeutic development.'
  ],
  university: '[UNIVERSITY]', year: '[YEAR]', email: 'hello@example.com', linkedin: 'https://www.linkedin.com/', github: 'https://github.com/',
  experience: [{date:'2025 — Present',title:'B.S. Biochemistry',place:'[UNIVERSITY] · [YEAR]',detail:'Coursework in molecular biology, organic chemistry, genetics, and biophysical chemistry.'},{date:'Summer 2025',title:'Undergraduate Research Assistant',place:'Molecular Biology Laboratory',detail:'Supported a small team investigating protein expression and purification; maintained careful records and shared weekly findings.'},{date:'2024 — Present',title:'Peer Science Tutor',place:'[UNIVERSITY] Learning Center',detail:'Helped students build confidence with foundational chemistry and biology through patient, practical explanations.'}],
  research: [
    {title:'RcdA Regulation of Cell Cycle-Regulated Methyltransferase (CcrM)', detail:'Investigated how the adaptor protein RcdA influenced the proteolytic degradation and DNA methylation activity of CcrM. This project explores how a single adaptor protein could regulate both protein abundance and DNA methylation efficiency.'},
    {title:'Heme-Dependent Regulation of Irr Degradation in Brucella abortus', detail:'Studied the in vitro degradation of the Iron Response Regulator (Irr) by the Lon protease in Brucella abortus. By examining how heme availability affects Irr degradation, this project aims to better understand the molecular mechanisms regulating bacterial iron homeostasis.'},
    {title:'Characterizing Gene Knockouts in Sinorhizobium meliloti', detail:'Grew and studied Sinorhizobium meliloti strains with targeted gene deletions to investigate the roles of specific genes in bacterial physiology. Used microscopy to observe and compare cellular morphology across knockout strains, with the goal of better understanding how specific genes influence bacterial structure and function.', images:[{label:'Wild Type (WT)',src:new URL('../10-08-26 WT Sm 5.jpg',import.meta.url).href,alt:'Wild-type Sinorhizobium meliloti microscopy image'},{label:'Gene Knockout',src:new URL('../10-08-26 DelRcdA -IptG Sm 1.jpg',import.meta.url).href,alt:'Gene-knockout Sinorhizobium meliloti microscopy image'}]}
  ],
  featuredSkills: [
    ['Protein purification', ['Ni-NTA', 'AKTA FPLC']],
    ['Cell culture', ['Bacterial culture', 'Mammalian cell culture', 'Transformations', 'Gene deletion studies']],
    ['Protein degradation', ['Gel-based assays', 'Fluorescence-based assays', 'SDS-PAGE']],
    ['DNA work', ['PCR', 'DNA/RNA isolation', 'DNA methylation assay']]
  ],
  projects:[{title:'Protein expression & purification',description:'A guided research project exploring recombinant protein expression, purification, and the relationship between protocol choices and yield.',techniques:['PCR','SDS-PAGE','Affinity chromatography']},{title:'Enzyme kinetics study',description:'Compared reaction rates across substrate concentrations and interpreted Michaelis–Menten behavior from replicate measurements.',techniques:['Spectrophotometry','Data analysis','Python']},{title:'A structural look at ClpP',description:'An independent exploration of the ClpP protease assembly, using molecular visualization to connect its architecture with ATP-dependent proteolysis.',techniques:['PDB','PyMOL','Structural biology'],link:'https://www.rcsb.org/structure/1TYF'}],
  skills:{lab:['PCR','Agarose gel electrophoresis','SDS-PAGE','Western blot','Pipetting','Cell culture','Spectrophotometry','Chromatography'],computational:['PyMOL','Python','R','BLAST','ImageJ','Microsoft Excel'],people:['Scientific writing','Team collaboration','Lab notebooking','Presentation','Peer mentoring']}
};
