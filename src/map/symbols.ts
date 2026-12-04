import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol.js';

/** Area of interest outline: dark green, faint fill so the trails stay readable. */
export const AOI_SYMBOL = new SimpleFillSymbol({
  color: [45, 90, 39, 0.06],
  outline: { color: [45, 90, 39, 1], width: 2.5, style: 'short-dash' },
});

/** Same outline in red for an area over the size limit. */
export const AOI_TOO_LARGE_SYMBOL = new SimpleFillSymbol({
  color: [196, 30, 58, 0.08],
  outline: { color: [196, 30, 58, 1], width: 2.5, style: 'short-dash' },
});
