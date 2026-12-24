import { decodeMap, type PositionMap } from '../map';
import type { Artwork } from '../marks';
import { paint } from '../paint';
import { findJoints, PanelLinesError, readPanelLines, type PanelLines } from '../panel-lines';
import type { Platform } from '../platform';
import type { Project } from '../project';
import { prepare } from '../recipe';
import { CancelledError, paintBands, sheetBands } from '../sheet';
import type { Failure, Job, Port, Reply, Request } from './protocol';

/** Maps up to this many rows are painted in one go. Larger ones stop between bands to read messages. */
const AT_ONCE = 1024;

/**
 * Runs the engine at the far end of a port. `pause` must let waiting messages in before it resolves, for example with
 * `setTimeout`: it is how a cancellation gets through while a sheet is being painted.
 */
export const serveEngine = (port: Port, pause: () => Promise<void>): void => {
  let platform: Platform | null = null;
  let panelLines: PanelLines | null = null;
  let joints: Float32Array | null = null;
  const maps = new Map<string, PositionMap>();
  const art = new Map<string, Artwork>();
  const cancelled = new Set<number>();
  const running = new Set<number>();

  const send = (reply: Reply, transfer?: ArrayBuffer[]) => port.send(reply, transfer);
  const mapCalled = (name: string) => {
    const map = maps.get(name);
    if (!map) throw new Error(`The map ${name} is not open.`);
    return map;
  };
  const recipeFor = (project: Project) => {
    if (!platform) throw new Error('No platform is open.');
    return prepare(project, platform, { art, panelLines, joints });
  };
  const breathe = async (id: number) => {
    await pause();
    if (cancelled.has(id)) throw new CancelledError();
  };

  const run = async (id: number, job: Job): Promise<Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer> | null> => {
    switch (job.kind) {
      case 'open platform':
        platform = job.platform;
        maps.clear();
        art.clear();
        panelLines = joints = null;
        return null;
      case 'add map':
        maps.set(job.map, decodeMap(job.rgba, job.width, job.height, job.options));
        return null;
      case 'drop map':
        maps.delete(job.map);
        return null;
      case 'set art':
        if (job.art) art.set(job.id, job.art);
        else art.delete(job.id);
        return null;
      case 'read panel lines': {
        const map = mapCalled(job.joints);
        const lines = readPanelLines(job.tga);
        panelLines = lines;
        joints = findJoints(map, lines);
        return null;
      }
      case 'drop panel lines':
        panelLines = joints = null;
        return null;
      case 'paint': {
        const map = mapCalled(job.map);
        /* A newer project may have cancelled this one while it waited. */
        await breathe(id);
        const picture = new Uint8ClampedArray(map.width * map.height * 4);
        if (map.height <= AT_ONCE) paint(map, recipeFor(job.project), picture);
        else for (const done of paintBands(map, recipeFor(job.project), picture)) if (done < 1) await breathe(id);
        return picture;
      }
      case 'export': {
        const bands = sheetBands(mapCalled(job.map), recipeFor(job.project));
        for (;;) {
          await breathe(id);
          const step = bands.next();
          if (step.done) return step.value;
          send({ id, progress: step.value });
        }
      }
    }
  };

  const failureOf = (error: unknown): Failure => {
    if (error instanceof PanelLinesError) return { name: error.name, message: error.message, problem: error.problem };
    return error instanceof Error ? { name: error.name, message: error.message } : { name: 'Error', message: String(error) };
  };

  port.listen((message) => {
    const request = message as Request;
    if ('cancel' in request) {
      if (running.has(request.cancel)) cancelled.add(request.cancel);
      return;
    }
    const { id, job } = request;
    running.add(id);
    run(id, job)
      .then(
        (result) => send({ id, result }, result ? [result.buffer] : []),
        (error: unknown) => send({ id, failure: failureOf(error) }),
      )
      .finally(() => {
        running.delete(id);
        cancelled.delete(id);
      });
  });
};
