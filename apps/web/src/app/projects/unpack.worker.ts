import { ProjectFileError } from './project-file-error';
import { unpackProject } from './project-zip';

self.addEventListener('message', async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage(unpackProject(new Uint8Array(await data.arrayBuffer())));
  } catch (error) {
    self.postMessage({ problem: error instanceof ProjectFileError ? error.message : '', why: String(error) });
  }
});
