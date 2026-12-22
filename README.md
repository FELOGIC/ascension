# Ascension

A personal daily dashboard: protein, water, steps, reading, language practice, calories, gym, weight, a growing valley and achievements.

Everything you log stays in your browser on your device (localStorage). Use **Settings → Export backup** now and then to keep a copy, and **Import backup** to move your data to another device.

## Layout
- Site files at the root (served by GitHub Pages): `index.html`, `app.css`, `vendor.js`, `charts.js`, `img/`, icons, `manifest.webmanifest`, `sw.js`.
- Source: `src/app.html` (React 18 + htm + Tailwind classes). `src/sw.js` keeps it working offline.
- `valley/` is the walkable 3D valley. Its source is `src/valley/`; its models (`valley/models/`, made with [Mojulo](https://github.com/zombico/mojulo)) and textures (`valley/tex/`, drawn by `src/build/valley-textures.py`) are kept only there. The app opens it in a frame and sends it what has grown.
- Don't edit the site files by hand. Change `src/`, then run `npm install && npm run build` in `src/build/`.
