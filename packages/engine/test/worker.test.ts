import { afterEach, describe, expect, it } from 'vitest';
import { connectEngine, decodeMap, exportSheet, paint, prepare, serveEngine, type EngineClient, type Port } from '../src';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { RANGE, SIDE, STEP, toyArt, toyMap, toyPlatform, toyProject, toyTga } from './support/toy';

const portOf = (port: MessagePort): Port => ({ send: (message, transfer) => port.postMessage(message, transfer), listen: (receive) => void port.on('message', receive) });

let stop = () => {};
afterEach(() => stop());

const start = async (): Promise<EngineClient> => {
  const { port1, port2 } = new MessageChannel();
  serveEngine(portOf(port2), () => new Promise((resolve) => setTimeout(resolve)));
  const client = connectEngine(portOf(port1));
  stop = () => {
    client.dispose();
    port1.close();
  };
  await client.openPlatform(toyPlatform);
  await client.addMap('sheet', toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
  return client;
};
const recipe = () => prepare(toyProject(), toyPlatform, { art: new Map([['n', toyArt()]]) });
const map = () => decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });

describe('the engine in a worker', () => {
  it('gives the same as without one', async () => {
    const client = await start();
    await client.setArt('n', toyArt());
    const wanted = new Uint8ClampedArray(SIDE * SIDE * 4);
    paint(map(), recipe(), wanted);
    expect(Buffer.compare(new Uint8Array(await client.paint('sheet', toyProject())), new Uint8Array(wanted))).toBe(0);
    const progress: number[] = [];
    expect(Buffer.compare(await client.exportSheet('sheet', toyProject(), (done) => progress.push(done)), exportSheet(map(), recipe()))).toBe(0);
    expect(progress).toEqual(Array.from({ length: 16 }, (_, i) => (i + 1) / 16));
  });

  it('stops an export in the middle and goes on working', async () => {
    const client = await start();
    const abort = new AbortController();
    const progress: number[] = [];
    const sheet = client.exportSheet('sheet', toyProject(), (done) => { progress.push(done); abort.abort(); }, abort.signal);
    await expect(sheet).rejects.toMatchObject({ name: 'AbortError' });
    expect(progress).toEqual([1 / 16]);
    expect(await client.paint('sheet', toyProject())).toHaveLength(SIDE * SIDE * 4);
  });

  it('answers a repaint while it exports', async () => {
    const client = await start();
    const order: string[] = [];
    await Promise.all([client.exportSheet('sheet', toyProject()).then(() => order.push('sheet')), client.paint('sheet', toyProject()).then(() => order.push('picture'))]);
    expect(order).toEqual(['picture', 'sheet']);
  });

  it('brings errors back with their name', async () => {
    const client = await start();
    await expect(client.readPanelLines(toyTga(1024, { flat: true }), 'sheet')).rejects.toMatchObject({ name: 'PanelLinesError', problem: 'colour sheet' });
    await expect(client.paint('other', toyProject())).rejects.toThrow('The map other is not open.');
    const waiting = client.paint('sheet', toyProject());
    client.dispose();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
  });
});
