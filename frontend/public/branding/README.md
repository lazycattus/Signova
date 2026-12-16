# Signova brand assets

Approved reference: the project owner's “Signova— Brand Review.png”, Variation D / Unified Communication.

- `signova-logo.svg`: full hand + custom Signova wordmark, for white website/AAC/report headers.
- `signova-hand.svg`: standalone hand symbol, reserved for compact placements.
- `signova-app-icon.svg`: supplied navy rounded-square app icon, used by both favicon endpoints.

These SVG files frame the original embedded PNG using viewBox coordinates. They preserve the supplied pixels, gradient, custom lettering and hand details without redrawing. They are raster-backed SVG containers, not traced vector paths, and retain the source's white background. The full mark is intended for normal header/report sizes, not unlimited enlargement. Keep proportions with width:auto or height:auto and object-fit:contain. No logo fonts or external image hosts are required.

The backend has a copy of the full asset under static/branding for self-contained daily report HTML. If updating the full mark, update both copies together. Generated image candidates evaluated during preparation were not selected; the shipped assets use the original reference artwork.

The existing favicon.svg and aac-favicon.svg are copies of signova-app-icon.svg. HTML entry points include a cache version so the new icon is requested after this update. Brand integration does not change app-wide colours, patient workflows or database records.
