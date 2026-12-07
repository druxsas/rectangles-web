# Backlog

Ideas agreed on but not built yet.

## Share image for a saved skate setup

Added 2026-12-07.

Sharing a saved setup (deck viewer, `app/src/components/skate/DeckPanel.tsx`)
sends a text and a `?setup=` link. It carries no picture of the board, so the
preview on social networks is the site's generic one.

To build:

- Render a picture of the custom complete (graphic, truck base and wheel
  colours, setup name) when it is saved or shared.
- Attach it where the platform allows it (the system share sheet on phones
  accepts files).
- Use it as the link preview: a per-setup Open Graph image served for
  `?setup=` links, so X, WhatsApp and Facebook show the board.
