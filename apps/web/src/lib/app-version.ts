const version = import.meta.env.VITE_VERSION as string | undefined;
const revision = import.meta.env.VITE_REVISION as string | undefined;

/**
 * The version this build was published as (`1.3.9`), baked in when production is promoted and
 * by self-hosters' image builds; unset in development and on staging.
 */
export const RELEASE_VERSION = version || undefined;

/**
 * What this build is: its release version, or else the short hash of its commit, as in
 * development and on staging.
 */
export const APP_VERSION = RELEASE_VERSION || revision?.slice(0, 7) || undefined;
