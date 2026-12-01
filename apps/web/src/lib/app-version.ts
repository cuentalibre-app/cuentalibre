/**
 * The version this build was published as (`1.3.9`), baked in when production is promoted
 * and by self-hosters' image builds; development and staging builds have none.
 */
export const APP_VERSION = (import.meta.env.VITE_VERSION as string | undefined) || undefined;
