# ClpP biochemistry portfolio

Vite + vanilla JavaScript portfolio with a locally bundled animated protein GIF in the hero background.

## Run locally

Install Node.js, then run npm install and npm run dev. Create a production build with npm run build; Vite writes the static site to dist/.

## Personalize

Edit src/content.js to change the portfolio text. Replace public/resume.pdf with the finished resume PDF. The included PDF is a placeholder.

## Change the hero protein animation

Replace firstglance-rocking-1.gif in the project root with another GIF. src/main.js imports it as a bundled asset, so Vite emits a production-safe URL for GitHub Pages subpaths. The image is decorative and does not require WebGL.

## Deploy

For Netlify, set the build command to npm run build and publish directory to dist. For GitHub Pages, set Pages to GitHub Actions and publish the dist artifact. Vite uses a relative base so the site works below a domain root.
