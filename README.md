# ClpP biochemistry portfolio

Vite + vanilla JavaScript portfolio with an interactive Three.js cartoon model of ClpP in the hero background. The model is constructed from the locally bundled 1TYF PDB coordinates and its HELIX/SHEET annotations; the GIF in the project root is retained as a visual reference, not used as the rendered protein.

## Run locally

Install Node.js, then run `npm install` and `npm run dev`. Create a production build with `npm run build`; Vite writes the static site to `dist/`.

## Personalize

Edit `src/content.js` to change the portfolio text. Replace `public/resume.pdf` with the finished résumé PDF. The included PDF is a placeholder.

## Change the protein model

Replace `public/1tyf.pdb` with another PDB-format coordinate file and update the caption in `src/main.js`. The parser reads the first model, alpha-carbon and backbone N/C coordinates, plus PDB HELIX and SHEET records. Cartoon ribbons and loops are generated from those coordinates. The visual reference for the current structure is `firstglance-rocking-1.gif`.

## Deploy

For Netlify, set the build command to `npm run build` and publish directory to `dist/`. For GitHub Pages, set Pages to GitHub Actions and publish the `dist` artifact. Vite uses a relative base so the site works below a domain root.
