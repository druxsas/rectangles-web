# The site

```bash
pnpm dev            # http://localhost:3000, and the same port on this computer's Wi-Fi address for phones
pnpm lint
pnpm typecheck
pnpm a11y:contrast  # every text colour against its background
pnpm test:quick     # build + server and site tests, no graphics card needed (what CI runs)
pnpm test:e2e       # build + everything, 3D store included
```

## Where things are

| Folder | What |
|---|---|
| `src/app` | Pages and API: the store (`/`), a shared setup (`/s/[code]`), `/styleguide`, `/api/orders`, `/api/profile`, `/api/arcade` |
| `src/scenes/store` | The 3D store: building, furniture, walls, camera stops (`keyframes`) |
| `src/canvas` | The canvas, quality tiers, downloads (retries, versioned addresses) |
| `src/components` | What is laid over the scene: captions, panels, the online store |
| `src/stores` | State (Zustand) |
| `src/server` | Orders, profiles and email |
| `e2e` | Playwright tests |
| `scripts` | Asset pipelines; each says how to use it at the top |

## Environment

All optional in development. `src/server/orders.ts` and `src/server/profiles.ts` describe each one.

| Variable | For |
|---|---|
| `DATABASE_URL` | Neon Postgres. Tables are created on first use |
| `RESEND_API_KEY`, `ORDER_NOTIFY_FROM`, `ORDER_NOTIFY_TO` | Order and sign-in emails |
| `ORDERS_HASH_SECRET` | Key for the hashes of visitors' addresses |
| `SITE_URL` | The site's own address, if it is not Vercel's production domain |

## Good to know

- **Assets.** Files in `public/{models,textures,draco,video}` are cached for good under `?v=<hash>`, worked out at build time (`next.config.ts`). Replace a file and its address changes by itself.
- **three.js updates.** Copy `three/examples/jsm/libs/draco/gltf` to `public/draco` again.
- **Link previews.** `node scripts/build-og.mjs`, with `pnpm dev` running, after changing the facade, the deck graphics or the setup colours.
- **Online store pictures.** `node scripts/build-store-shots.mjs`, with `pnpm dev` running, after changing the board, a deck graphic, the setup colours or the garments: the store shows the shop's own models.
- **Security policy.** A new outside script, frame or API has to be added to the list in `next.config.ts`.
- **Personal data.** Buyers' names and emails are erased from orders after a year, or when they delete their profile.
- **Version.** Bump `src/lib/version.ts` and `package.json` in every pull request.
