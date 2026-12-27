import PHONE from "@/canvas/phoneAssets.json";

const VERSION = process.env.NEXT_PUBLIC_ASSETS;

/**
 * The address to download one of the store's own files from, with the
 * version of the files on it (next.config.ts): browsers keep a versioned
 * file for good, and a new version is a new address.
 */
export const assetUrl = (url: string) => (VERSION && /^\/(models|textures|draco|video)\//.test(url) && !url.includes("?") ? `${url}?v=${VERSION}` : url);

/** Fits a phone: a smaller copy where there is one (scripts/optimize-phone-assets.mjs). */
export const phoneUrl = (url: string) => (PHONE as Record<string, string>)[url] ?? url;

/** The whole picture, on phones too: for the one thing somebody is looking at. Let go of it afterwards. */
export const wholeUrl = (url: string) => `${url}?v=${VERSION || "whole"}`;
