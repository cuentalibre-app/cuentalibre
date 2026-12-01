const version = import.meta.env.VITE_VERSION as string | undefined;
const revision = import.meta.env.VITE_REVISION as string | undefined;

/**
 * What this build is: the version it was published as (`1.3.9`), baked in when production
 * is promoted and by self-hosters' image builds, or else the short hash of its commit, as
 * in development and on staging.
 */
export const APP_VERSION = version || revision?.slice(0, 7) || undefined;
