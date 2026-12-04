/** App-wide constants and environment configuration. No SDK or React imports. */

/** Largest area of interest the app will query, in square kilometers. */
export const MAX_AOI_KM2 = 2500;

/** Default public Overpass API endpoint. */
export const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

/**
 * Overpass servers offered in Settings. Only servers that answered a test query from a
 * browser are listed; anything else can be entered as a custom URL.
 */
export const OVERPASS_SERVERS: { label: string; url: string }[] = [
  { label: 'overpass-api.de (main public server)', url: DEFAULT_OVERPASS_URL },
];

/** Where the map opens: Mount Desert Island, Maine. */
export const INITIAL_CENTER: [number, number] = [-68.25, 44.34];
export const INITIAL_ZOOM = 11;

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors, ODbL';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

export interface AppConfig {
  /** ArcGIS API key for basemap styles, or null to fall back to OpenStreetMap tiles. */
  arcgisApiKey: string | null;
  /** Overpass API interpreter endpoint. */
  overpassUrl: string;
}

type Env = Partial<Record<'VITE_ARCGIS_API_KEY' | 'VITE_OVERPASS_URL', string>>;

/** Read app configuration from Vite environment variables, applying defaults. */
export function readConfig(env: Env): AppConfig {
  const key = env.VITE_ARCGIS_API_KEY?.trim();
  const overpass = env.VITE_OVERPASS_URL?.trim();
  return {
    arcgisApiKey: key ? key : null,
    overpassUrl: overpass ? overpass : DEFAULT_OVERPASS_URL,
  };
}
