const VERSION = process.env.NEXT_PUBLIC_ASSETS;

/**
 * The address to download one of the store's own files from, with the
 * version of the files on it (next.config.ts): browsers keep a versioned
 * file for good, and a new version is a new address.
 */
export const assetUrl = (url: string) => (VERSION && /^\/(models|textures|draco|video)\//.test(url) && !url.includes("?") ? `${url}?v=${VERSION}` : url);
