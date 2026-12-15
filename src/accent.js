// The previous site's four "ink" hues (blue, red, purple, yellow), kept as
// the new design's only colour: each project owns one, in order.
export const ACCENTS = ['#AFD2E6', '#E6AFAF', '#D8AFE6', '#E6DBAF'];

export const accentFor = index => ACCENTS[index % ACCENTS.length];
