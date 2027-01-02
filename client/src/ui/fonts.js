/**
 * The game's faces, both SIL Open Font License, from @fontsource, Latin only: Barlow Condensed (medium, semibold and
 * bold) for names and numbers, and Barlow Semi Condensed (regular and medium) for the menu's small words.
 * Registered from JS so only the woff2 files are bundled. Until they load, and if they never
 * do, the CSS stacks fall back to other faces (styles/tokens.css).
 * Imported for its side effect by src/index.js.
 */
import bold from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2';
import semibold from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2';
import medium from '@fontsource/barlow-condensed/files/barlow-condensed-latin-500-normal.woff2';
import body from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-400-normal.woff2';
import bodyMedium from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal.woff2';

const FACES = [
  ['Barlow Condensed', '500', medium], ['Barlow Condensed', '600', semibold], ['Barlow Condensed', '700', bold],
  ['Barlow Semi Condensed', '400', body], ['Barlow Semi Condensed', '500', bodyMedium]
];

if (typeof FontFace === 'function' && document.fonts) {
  FACES.forEach(([family, weight, url]) => {
    const face = new FontFace(family, `url(${url}) format('woff2')`, { weight, display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => { /* the fallback stack stays */ });
  });
}
