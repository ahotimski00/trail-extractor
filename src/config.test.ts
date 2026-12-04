import { describe, expect, it } from 'vitest';
import { DEFAULT_OVERPASS_URL, readConfig } from './config';

describe('readConfig', () => {
  it('falls back to OSM tiles and the default Overpass endpoint when env is empty', () => {
    expect(readConfig({})).toEqual({ arcgisApiKey: null, overpassUrl: DEFAULT_OVERPASS_URL });
  });

  it('treats blank values as unset', () => {
    const config = readConfig({ VITE_ARCGIS_API_KEY: '  ', VITE_OVERPASS_URL: '' });
    expect(config.arcgisApiKey).toBeNull();
    expect(config.overpassUrl).toBe(DEFAULT_OVERPASS_URL);
  });

  it('uses provided values, trimmed', () => {
    const config = readConfig({
      VITE_ARCGIS_API_KEY: ' abc123 ',
      VITE_OVERPASS_URL: 'https://example.org/api/interpreter',
    });
    expect(config).toEqual({
      arcgisApiKey: 'abc123',
      overpassUrl: 'https://example.org/api/interpreter',
    });
  });
});
