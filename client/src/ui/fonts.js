/**
 * The display face: Barlow Condensed (SIL Open Font License, from @fontsource),
 * medium and bold, Latin only. Registered from JS so only the woff2 files are
 * bundled (inlined in the single-file build). Until it loads, and if it never
 * does, the CSS stack falls back to other condensed faces (styles/tokens.css).
 * Imported for its side effect by src/index.js.
 */
import bold from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2';
import medium from '@fontsource/barlow-condensed/files/barlow-condensed-latin-500-normal.woff2';

if (typeof FontFace === 'function' && document.fonts) {
  [[medium, '500'], [bold, '700']].forEach(([url, weight]) => {
    const face = new FontFace('Barlow Condensed', `url(${url}) format('woff2')`, { weight, display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => { /* the fallback stack stays */ });
  });
}
