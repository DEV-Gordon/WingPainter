# 004 Download

The reason the tool exists. Screens `08` and `09`.

## Flow
1. **Download** or Ctrl+E. If the platform has several variants, a dialog asks for them, and shows the name to change it. Every skin has a name from the start (spec 020). At least one variant stays chosen; with more than two there is **Select all**. Variants that are not Ready say "(to test)", with a warning to look at the skin in the game before sharing it. The choice is remembered.
2. A progress bar while it paints.
3. The browser saves the ZIP and the dialog shows three steps: unzip into `War Thunder/UserSkins`, refresh the list in Customization, choose the skin. **How to install** shows the same steps at any time.

## The file
One folder per variant with the `.blk` and one `.tga` per texture. Nearly always that is two files:
```
Red_Devil_FA-18C_Late/
  fa_18c_late.blk
  fa_18c_late.tga
```
```
name:t="user"

replace_tex{
  from:t="fa_18c_late_c*"
  to:t="fa_18c_late.tga"
}
```
`from` is copied from the variant's `textures`: never build it from the file name, in 138 aircraft it is different (`f-84f_germany.blk` replaces `f_84f_germany_c*`). A second texture adds another `replace_tex` block and its own `.tga`, named like its `from`. Exact texts are in `tests/golden/geometry.json`, under `blk`.

Lines end in CR LF. There is no `_n` file: the game then uses its own relief, gloss and metal.

**Folder name:** the skin's name without accents, only A–Z, a–z, 0–9, `_` and `-`, spaces as `_`, 40 characters at most. If nothing is left, ask for a letter or a number. Avoid names Windows reserves (CON, NUL…). With several variants, add `_` and the variant's name. The game lists the folder's name, so the dialog shows it before downloading.

## Acceptance
- **AC-004-1** The ZIP opens in Windows Explorer and 7-Zip, with only those files.
- **AC-004-2** "Tiburón del Desierto #1" gives `Tiburon_del_Desierto_1`.
- **AC-004-3** One variant in under 5 s, and the page keeps answering. *This is for a sheet of 2048. For one of 4096, see AC-016-6.*
- **AC-004-4** Cancelling, or a failure, keeps the project and offers to try again.
- **AC-004-6** The eight F-35A come out of one ZIP in under 12 s, painted once.
- **AC-004-7** The `.blk` texts match the golden ones, also with two textures.
- **AC-004-5 (Carlos, in the game)** Su-25, F/A-18A, F-35A and F-84F show the skin on the right parts, with the game's own relief. Wheels, gear and nozzles stay as they should.
