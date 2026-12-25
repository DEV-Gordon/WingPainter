import { afterEach, describe, expect, it } from 'vitest';
import { connectEngine, decodeMap, exportSheet, outlineOf, paint, prepare, serveEngine, type EngineClient, type PaintLayer, type PathStroke, type Port, type Project, type Stroke } from '../src';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { RANGE, samePicture, SIDE, STEP, toyArt, toyMap, toyPlatform, toyProject, toyStrokes, toyTga } from './support/toy';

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

describe('drawing in a worker', () => {
  const layerOf = (strokes: readonly Stroke[]): PaintLayer => ({ kind: 'paint', id: 'p1', name: 'Paint 1', opacity: 85, strokes });
  const having = (strokes: readonly Stroke[]): Project => ({ ...toyProject(), layers: toyProject().layers.map((l) => (l.kind === 'paint' ? layerOf(strokes) : l)) });
  const { path, ...brush } = toyStrokes[0] as PathStroke;

  it('AC-008-3 only sends what changed, and it is the picture the finished stroke leaves', async () => {
    const client = await start();
    const before = having(toyStrokes.slice(1, 3));
    const picture = await client.paint('sheet', before);
    await client.startStroke(before, 'p1', brush);
    let sent = 0;
    for (let end = 6; end <= path.length; end += 6) {
      const { texels, rgba } = await client.drawStroke('sheet', path.slice(0, end));
      texels.forEach((texel, i) => picture.set(rgba.subarray(i * 4, i * 4 + 4), texel * 4));
      sent = Math.max(sent, texels.length);
    }
    expect(sent).toBeGreaterThan(50);
    expect(sent).toBeLessThan((SIDE * SIDE) / 20);
    const wanted = await client.paint('sheet', having([...before.layers.flatMap((l) => (l.kind === 'paint' ? l.strokes : [])), { ...brush, path }]));
    expect(samePicture(picture, wanted)).toBe(true);
    expect((await client.drawStroke('sheet', path)).texels).toHaveLength(0);
  });

  it('sends each stroke once, and paints the same as if it sent them all', async () => {
    const { port1, port2 } = new MessageChannel();
    const sizes: number[] = [];
    const near = portOf(port1);
    serveEngine(portOf(port2), () => new Promise((resolve) => setTimeout(resolve)));
    const client = connectEngine({ ...near, send: (message, transfer) => { sizes.push(JSON.stringify(message).length); near.send(message, transfer); } });
    stop = () => { client.dispose(); port1.close(); };
    await client.openPlatform(toyPlatform);
    await client.addMap('sheet', toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
    const long: PathStroke = { ...brush, path: Array.from({ length: 200 }, () => path).flat() };
    await client.paint('sheet', having([long]));
    const again = await client.paint('sheet', having([long, toyStrokes[4]]));
    expect(sizes.at(-1)!).toBeLessThan(sizes.at(-2)! / 3);
    const wanted = new Uint8ClampedArray(SIDE * SIDE * 4);
    paint(map(), prepare(having([long, toyStrokes[4]]), toyPlatform), wanted);
    expect(samePicture(again, wanted)).toBe(true);
    expect(samePicture(await client.paint('sheet', having([])), await client.paint('sheet', having([])))).toBe(true);
  });

  it('takes the colour of the paint, without the shade of its place', async () => {
    const client = await start();
    const project = having([{ tool: 'fill', color: '#d3222a', area: 'Wings', strength: 1 }]);
    const bare = { ...project, layers: project.layers.filter((l) => l.kind === 'paint' || l.kind === 'base').map((l) => (l.kind === 'paint' ? { ...l, opacity: 100 } : l)) };
    const color = (await client.colourAt('sheet', bare, 60, 340))!;
    const near = [1, 3, 5].map((i) => Math.abs(parseInt(color.slice(i, i + 2), 16) - parseInt('d3222a'.slice(i - 1, i + 1), 16)));
    expect(Math.max(...near)).toBeLessThanOrEqual(1);
    expect(await client.colourAt('sheet', bare, 300, 400)).toBeNull();
  });
});

describe('shapes in a worker', () => {
  it('knows the outline of the aircraft, and which shape is on a texel', async () => {
    const client = await start();
    const outline = (await client.outline(['sheet']))!;
    expect(outline).toEqual(outlineOf([map()]));
    const base = { tool: 'shape', strength: 1, sides: 'Both', color: '#ff0000' } as const;
    const strokes: readonly Stroke[] = [
      { ...base, id: 'nose', shape: 'Nose', tip: 5, length: 3, topOnly: false, width: 1 },
      { ...base, id: 'band', shape: 'Band', on: 'Fuselage', at: 4, middle: 0, width: 0.5, angle: 0, count: 1, second: '#ffffff' },
      { tool: 'fill', color: '#00ff00', area: 'Whole aircraft', strength: 1 },
    ];
    const project = toyProject();
    const layers = project.layers.map((l) => (l.kind === 'paint' ? { ...l, strokes } : l));
    const at = (x: number) => client.shapeAt('sheet', { ...project, layers }, 'p1', Math.round(x / (STEP * 0.98)) + SIDE / 2, 60);
    expect([await at(4), await at(3), await at(0)]).toEqual(['band', 'nose', null]);
  });
});
