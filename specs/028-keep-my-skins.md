# 028 Not losing the skins

Accepted by Carlos on 2026-12-27, for 0.1.1. Today the skins are lost if the data of the browser is deleted.

- **Save all my skins**, in My skins, gives one file with all of them. **Recover skins** adds those of such a file. It never replaces one: a skin that is already there, and is the same, is not added again.
- The app asks the browser not to delete its data when it needs room. Browsers may say no.
- After some work without a copy, one quiet line in My skins offers it. It can be closed.

## Acceptance
- **AC-028-1** Save all, delete the data, recover: the same skins, with their images, brushes and names.
- **AC-028-2** Recovering twice does not repeat any, and never changes those that are there.
- **AC-028-3** A damaged skin in the file is named, and the others are recovered.
- **AC-028-4** A hundred skins are saved without running out of memory.
- **AC-028-5** The browser is asked to keep the data once there is a skin worth keeping, and a no does not bother anybody.
