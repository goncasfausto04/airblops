/**
 * The menu's pictures, taken in the game itself and saved as small files (assets/pictures/, by
 * tools/ui/pictures.mjs; take them again when the place one shows has changed):
 *
 *   tile-ffa (the big one), tile-zm, tile-ar, tile-gg     the play screen's tiles, already darkened for the words on them
 *   <map>, <map>-night                                    the loading screen's, and the match bar's map buttons
 *
 * API
 *   picture(name) -> url | null    null when there is none (the screens do without)
 *   loadingPicture(map, mood)      a map's; without one of the night, the day's
 *   fetchPicture(url)              have the browser get it ready to be shown; resolves once it is (or can't be)
 */
const files = import.meta.glob('../assets/pictures/*.webp', { eager: true, query: '?url', import: 'default' });

export const picture = (name) => files[`../assets/pictures/${name}.webp`] || null;
export const loadingPicture = (map, mood = 'day') => (mood === 'night' && picture(`${map}-night`)) || picture(map);

const fetched = new Map();   // url -> { image, ready } (kept, so the browser keeps it too)
export function fetchPicture(url) {
  if (!url) return Promise.resolve();
  if (!fetched.has(url)) {
    const image = new Image();
    image.src = url;
    fetched.set(url, { image, ready: image.decode().catch(() => { /* the screens do without */ }) });
  }
  return fetched.get(url).ready;
}
