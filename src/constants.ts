export const PRODUCTION_API_BASE_URL = "https://api.akatan.io/api/openpixl";

/**
 * Which API a key belongs to, by its prefix: live keys are production's, test keys the test environment's, and dev
 * keys a backend on this machine. A key with another prefix goes to production.
 */
export const API_BASE_URLS: Readonly<Record<string, string>> = {
  opx_live_: PRODUCTION_API_BASE_URL,
  opx_test_: "https://akatan.cloud.run/api/openpixl",
  opx_dev_: "http://localhost:4000/api/openpixl",
};

/** The API base URL for an API key. */
export function apiBaseUrlFor(apiKey: string): string {
  const prefix = Object.keys(API_BASE_URLS).find((candidate) => apiKey.startsWith(candidate));
  return prefix ? API_BASE_URLS[prefix] : PRODUCTION_API_BASE_URL;
}
