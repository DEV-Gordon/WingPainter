# Constitution

1. **Simple first.** Someone who has never made a skin downloads a good one in under two minutes: choose the aircraft, choose a scheme, name it, download. The first time, they also choose the folder of their game; the two minutes start after that. Everything else is optional and stays out of the way.
2. **Paint in space, not on the sheet.** Every colour is a function of a 3D point on the aircraft. That is why marks cross from part to part and one design fits several variants. Nothing is stored as pixels of the sheet, with one exception: a skin that the user brings from their own `UserSkins` (spec 017).
3. **One engine.** The viewer and the download use the same code. What you see is what the game gets.
4. **The engine knows nothing about the web.** `packages/engine` has no Angular, no DOM and no fetch. It takes arrays and returns arrays. It runs in a worker and in Node.
5. **Nothing destructive.** Layers can be hidden, moved and edited at any time. Every change can be undone.
6. **The user's files stay on their computer.** No uploads, no server, no tracking.
7. **No game files in the repository or on the site.** See `legal.md`.
8. **English everywhere in the repository.**
9. **Aircraft are data.** Adding one never changes code. If one needs code, the format of the platform is missing something: fix the format.
10. **Ready to grow, not grown.** Storage and catalogue sit behind interfaces, so accounts or a gallery can come later without touching the editor. Do not build them now.
11. **It must work with a keyboard, with a finger and with a screen reader.** Visible focus, real labels, contrast of 4.5:1 for text.

## Budgets
Measured in Chrome on a mid-range laptop with integrated graphics.

| What | Limit |
|---|---|
| First screen usable on a 10 Mbps connection | 3 s |
| Reading an aircraft from the game, the first time | 10 s |
| Opening an aircraft | 2 s |
| Changing a colour, until it shows | 100 ms |
| Changing pattern, seed or size | 400 ms |
| Brush, per frame while drawing | 33 ms, 95th percentile |
| Turning the aircraft | 60 fps |
| Downloading one variant | 5 s |
| Memory in use while editing | 700 MB |

The prototype, on two cores and no graphics card: camouflage at 1024 × 1024 in about 240 ms, full repaint in 55 ms, brush frame around 16 ms, download of one variant in 2.5 to 4.5 s.
