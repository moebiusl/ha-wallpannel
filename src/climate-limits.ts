/**
 * Plausible Grenzen für Heizungen. Home Assistant meldet `min_temp`/`max_temp` je nach Gerät
 * ungeprüft (manche Thermostate liefern Rohwerte wie 300). Der Regler darf nie darüber hinaus.
 */
export const CLIMATE_MIN = 5;
export const CLIMATE_MAX = 30;
/** Weiter Rahmen, den der Server für einen Sollwert überhaupt annimmt. */
export const CLIMATE_SERVER_MIN = 4;
export const CLIMATE_SERVER_MAX = 35;

export function climateLimits(min: unknown, max: unknown): { min: number; max: number } {
  const low = typeof min === "number" && Number.isFinite(min) ? Math.max(CLIMATE_MIN, min) : CLIMATE_MIN;
  const high = typeof max === "number" && Number.isFinite(max) ? Math.min(CLIMATE_MAX, max) : CLIMATE_MAX;
  return high > low ? { min: low, max: high } : { min: CLIMATE_MIN, max: CLIMATE_MAX };
}
