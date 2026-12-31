/**
 * The perks' icons, drawn for this game: PERK_ICONS[perk] is the inside of a 24 × 24 SVG in the text's colour, like the
 * killstreak rewards' (REWARDS in ui/streaks.js). A new perk of core/loadouts.js needs one here.
 */
export const PERK_ICONS = Object.freeze({
  // a magazine going in fast
  sleight: '<path fill-rule="evenodd" d="M10.5 6.5h8.2l1.8 14-8.4 1.5zM13 9.5l.3 2 4.2-.4-.2-1.6zm.6 4 .3 2 4.2-.5-.2-1.7zm.6 4 .3 2 4.2-.6-.2-1.7z"/><path d="M11.4 5.3 12 2.6h1.6l.7 2.7zM15 5.3l.6-2.7h1.6l.7 2.7zM2 8h6v1.6H2zM4 12.2h5v1.6H4zM2 16.4h7.6V18H2z"/>',
  // a scope's ring and lines
  steady: '<path fill-rule="evenodd" d="M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8zm0 1.9a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z"/><path d="M11.2.8h1.6v7.4h-1.6zM11.2 15.8h1.6v7.4h-1.6zM.8 11.2h7.4v1.6H.8zM15.8 11.2h7.4v1.6h-7.4z"/><circle cx="12" cy="12" r="1.3"/>',
  // a running shoe
  marathon: '<path d="M7 7.4l3.6-1.6 1.5 2.4c.9.7 1.8.5 2.6-.4l1.3-1 4 5.2c2 .5 3.2 1.3 3.2 3.2v1.4H7z"/><path d="M7 17.8h16.2v2H7zM1 8.4h4.6V10H1zM2.6 12h3v1.6h-3zM.6 15.6h5v1.6h-5z"/>',
  // a vest and its plate
  flak: '<path fill-rule="evenodd" d="M6.6 1.8h2.6C9.6 4 10.6 5 12 5s2.4-1 2.8-3.2h2.6l.8 5.4 2.3 2.4V22h-17V9.600l2.3-2.400zM7.500 9.200v6h9v-6zM7.500 17v2.600h3.700V17zm5.300 0v2.600h3.700V17z"/>',
  // a blast
  danger: '<path fill-rule="evenodd" d="M12.0 0.8L13.7 6.7L17.3 4.7L16.5 8.7L22.7 8.5L17.6 12.0L20.6 14.8L16.5 15.3L18.6 21.1L13.7 17.3L12.0 21.0L10.3 17.3L5.4 21.1L7.5 15.3L3.4 14.8L6.4 12.0L1.3 8.5L7.5 8.7L6.7 4.7L10.3 6.7zM12 8.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z"/>',
  // a footprint nobody hears
  silence: '<path d="M8.300 1.800c2.900 0 4.200 2.500 4 5.700-.2 2.600-1 4.200-1.200 6.400H5.800C5.600 11.500 4.200 9.900 4.200 7.100c0-3 1.500-5.300 4.100-5.300zM5.900 15.500h5.100c.1 3.200-.6 6.300-2.600 6.300s-2.600-3.100-2.500-6.300zM15 8.300 16.200 7.100 18.400 9.300 20.600 7.100 21.800 8.300 19.600 10.500 21.800 12.700 20.600 13.900 18.400 11.700 16.200 13.900 15 12.700 17.200 10.500z"/>'
});
