# ClpP biochemistry portfolio

Vite + vanilla JavaScript portfolio with a persistent Three.js particle field that morphs between molecular forms as visitors scroll.

## Molecular particle sequence

The hero begins as a dense, multicolored particle rendering of the complete 14-chain ClpP protease assembly from `public/1tyf.pdb`. The About section forms nucleotide units, Experience assembles an amino-acid backbone from chain A, and the Research section forms a DNA double helix. Scroll transitions crossfade the stable protein particle cloud with one persistent particle population between the four targets. Pointer movement rotates the model and gently moves nearby particles.

Edit the target builders in `src/molecularShapes.js` to add or adjust procedural molecular forms. The shared surface sampler can also sample a Three.js mesh, including one loaded from GLB/GLTF, to create another target. Update the section-to-stage map and particle counts in `src/molecularConfig.js`. GPU interpolation and cursor interaction live in `src/molecularMorph.js`; shader code is in `src/particleShaders.js`.

The particle count starts at 24,000 on desktop, 14,000 on lower-core-count devices, and 7,000 on mobile. The renderer reduces the active draw count if frame rate stays low, caps pixel ratio, pauses in hidden tabs, and disables motion under reduced-motion preferences.

## Run locally

Install Node.js, then run `npm install` and `npm run dev`. Create a production build with `npm run build`; Vite writes the static site to `dist/`.

## Personalize

Edit `src/content.js` to change the portfolio text. Replace `public/resume.pdf` with the finished résumé PDF. The included PDF is a placeholder.

## Deploy

For Netlify, set the build command to `npm run build` and publish directory to `dist/`. For GitHub Pages, set Pages to GitHub Actions and publish the `dist` artifact. Vite uses a relative base so the site works below a domain root.
