# 010 Release

Making the site public. It holds no aircraft: each user reads them from their own game (spec 012).

- A build for the public leaves out `public/platforms/`, and fails if anything from it is there.
- Static hosting with a strict content policy: scripts and fonts only from the site itself, no requests to other sites. It works in a folder of a domain, such as GitHub Pages.
- First-load budget: 350 KB of compressed JavaScript before choosing an aircraft; Three.js and the reader of the game load when they are needed.
- An icon for the tab, and a card with a picture for whoever shares the link (added on 2026-12-25).
- Credits and licences page, with the GPL-3 of the published app and a link to the source.

## Acceptance
- **AC-010-1** The public build holds nothing of the game, and fails if it would.
- **AC-010-2** With the network off after opening an aircraft, the editor still paints and downloads.
- **AC-010-3** The browser's network log shows no request to any other site.
- **AC-010-6** The published site has its icon, and a card of 1200 × 630 where its page says.
