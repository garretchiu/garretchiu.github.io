# ClpP biochemistry portfolio

Vite + vanilla JavaScript portfolio, with a locally bundled Three.js molecular background. The PDB caption uses the file's actual title and compound: Clp peptidase (ClpP).

## Run locally

Install Node.js, then run `npm install` and `npm run dev`. Create a production build with `npm run build`; Vite writes the static site to `dist/`.

## Personalize

Edit `src/content.js` to change every visible portfolio text value, including name, biography, opportunities, education, experience, projects, skills, email, and profile links. Replace `public/resume.pdf` with the finished résumé PDF. The included PDF is a clearly labeled placeholder.

## Change the molecular structure

Replace `public/1tyf.pdb` with a PDB-format coordinate file and update the UI caption in `src/main.js` and relevant metadata. The parser reads ATOM alpha-carbon records, first MODEL only, and blank/A alternate conformations. It renders each chain in its own teal-to-violet tone and connects adjacent Cα atoms only when the distance is at most 4.5 Å.

This repository's 1TYF HEADER/TITLE/COMPND identify Clp peptidase (ClpP). REMARK 350 describes a tetradecamer and provides a single BIOMT operation, the identity transform, for chains A–N. The coordinate file contains those 14 chains already, so applying the identity once retains the deposited full assembly. `USE_BIOMT` is true in `src/protein.js`; no extra copies are generated.

## Tune the interaction

Edit the documented constants at the top of `src/protein.js`: `REPULSION_RADIUS`, `REPULSION_STRENGTH`, `SPRING_STIFFNESS`, `DAMPING`, `IDLE_JITTER`, and `PARALLAX_AMOUNT`. The simulation uses a fixed 120 Hz integration step and capped frame delta. It respects reduced-motion preferences, pauses while hidden, caps pixel ratio at 2, and leaves a gradient fallback when WebGL is unavailable. Google Fonts are an optional stylesheet request; local system fallbacks remain available offline.

## Deploy

For Netlify, set the build command to `npm run build` and publish directory to `dist`. For GitHub Pages, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions** and publish the `dist` artifact. Vite uses `base: './'` in `vite.config.js`, and runtime asset URLs are built from `import.meta.env.BASE_URL`, so the site works when hosted below a domain root.
