/**
 * The cuts of a product photo (scripts/optimize-shop.mjs). A picture takes
 * its pixels × 4 bytes of memory however light its file is: each place asks
 * for the size it shows, not for the largest one.
 */
const MAIN = /^(\/shop\/p\/.+-main(?:-\d+)?)\.webp$/;

/** For the big photo on a product's page: phones take the 1200 px one. */
export const photoSet = (src: string) => {
  const name = MAIN.exec(src)?.[1];
  return name && { srcSet: `${name}-1200.webp 1200w, ${src} 1706w`, sizes: "(max-width: 767px) 100vw, 853px" };
};

/** For the small ones. */
export const thumb = (src: string) => src.replace(MAIN, "$1-thumb.webp");
