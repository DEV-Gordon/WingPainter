/** The largest file that is opened, in bytes, and the most it can hold. */
export const MOST_BYTES = 100_000_000;

/** Why a project file was not opened. Its message is for the user. */
export class ProjectFileError extends Error {
  override readonly name = 'ProjectFileError';
}

export const TOO_BIG = 'This file is too big to be a WingPainter project.';
export const NOT_ONE = 'This is not a WingPainter project.';
export const DAMAGED = 'This project file is damaged, so it was not opened.';
export const MANY = 'This file has many skins. Open it from the first screen, with Recover skins or Open project file.';
export const NEWER = 'This project was made with a newer version of WingPainter. Reload the page to get it.';
export const UNREADABLE = 'This file could not be opened. Try again.';
