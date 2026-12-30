/** The published address to test; without one, the tests serve the build. */
export const published = process.env.E2E_URL?.replace(/\/$/, "") || undefined;
