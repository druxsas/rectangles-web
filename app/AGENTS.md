<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Pictures: always retina, always light

**Both, every time.** Sharp on a retina screen (2× the size it is shown at) and optimized in weight. Never drop below retina to save weight, and never ship a heavy file for the sake of sharpness.

A picture weighs twice: its file on the way down, and its **width × height × 4 bytes** in the visitor's memory, however small the file is. Enough large ones and Safari closes the page on iPhones. Before adding any:

- Never commit a source picture. Originals stay in `/Images` (not in git); `scripts/optimize-*.mjs` write what goes in `public/`.
- WebP, cut from the original (never from another compressed copy), with no loss anyone can see at retina size.
- Size: exactly retina, what it is shown at × 2: no less, no more. A picture shown at two sizes has two cuts (`src/lib/photo.ts`): a thumbnail never loads the large one.
- Phones get their own cut: photos through `srcSet`, and the 3D store's pictures and models through `scripts/optimize-phone-assets.mjs` (run it after adding or changing any texture or model).
- After adding pictures or 3D pieces, measure the memory on a phone, not only the download.
