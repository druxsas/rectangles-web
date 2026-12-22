# Rectangle's — Web

An independent culture store you walk into: skate, music, video games and retro computing. Scroll from the street to the counter, take a board off the wall and rebuild it, play the arcade cabinets, put a record on, and buy from the iMac.

Fictional portfolio project by **Daniel Rolón** · [rectangles-web.vercel.app](https://rectangles-web.vercel.app)

![The storefront at night](app/public/og/facade.jpg)

## Structure

```
.
├── app/            The site (see app/README.md)
├── assets-src/     Source models and textures, before optimising
├── Brandbook/      Brand guidelines: PDF and Markdown
├── tokens/         Design tokens, the source of truth for colour, type and spacing
├── BACKLOG.md      Ideas agreed on but not built
└── CREDITS.md      Third-party models, textures and fonts
```

## Stack

Next.js 16 (App Router, Turbopack, Cache Components) · React 19 · React Three Fiber, drei and postprocessing · Lenis and GSAP · Zustand · Tailwind CSS v4 with Style Dictionary tokens · Neon Postgres · Resend · Vercel (hosting and BotID)

## Run it

```bash
cd app
pnpm install
pnpm dev
```

No keys are needed: without them the checkout goes through and nothing is stored or sent.
