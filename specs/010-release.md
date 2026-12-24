# 010 Release

Making the site public. Nothing here starts before O1 in `docs/decisions.md` is settled in writing.

- A build for the public fails if any platform lacks `"publishable": true` in its `platform.json`. Today none has it: see `docs/legal.md`.
- Static hosting with a strict content policy: scripts and fonts only from the site itself, no requests to other sites. The maps are too heavy for the code repository: they go to the hosting on their own (O3).
- First-load budget: 350 KB of compressed JavaScript before choosing an aircraft; Three.js loads with the editor. Opening an aircraft downloads only its files.
- Credits and licences page.

## Acceptance
- **AC-010-1** The public build fails with an unpublishable platform and says which one.
- **AC-010-2** With the network off after opening an aircraft, the editor still paints and downloads.
- **AC-010-3** The browser's network log shows no request to any other site.
- **AC-010-4** O1 is settled in writing before the site is public.
