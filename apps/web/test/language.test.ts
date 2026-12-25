import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTemplate } from '@angular/compiler';
import ts from 'typescript';
import { PATTERN_NAMES, SURFACES } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import catalog from '../../../data/catalog.json';
import schemes from '../../../data/schemes.json';
import { ES } from '../src/app/language/es';

const APP = join(import.meta.dirname, '../src/app');
const files = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|html)$/.test(file) && !/language[\\/]es\.ts$/.test(file));
const read = (file: string) => readFileSync(join(APP, file), 'utf8');
const words = (text: string) => /\p{L}{2}/u.test(text);

/** Names of their own, folders and licences: the same in every language. */
const SAME = new Set(['WingPainter', 'CC BY-SA 3.0', 'Steam / steamapps / common / War Thunder', '_n', 'template_', 'Kaboldy', 'WT Skin Studio', 'War-Thunder-Datamine', 'Ctrl+S', '.zip', 'War Thunder / UserSkins / template_']);
const SPOKEN = ['aria-label', 'aria-description', 'title', 'placeholder', 'alt', 'label', 'shuffle'];

/** Every template, with the file it is in. */
const templates = files.flatMap((file): { readonly file: string; readonly html: string }[] => {
  if (file.endsWith('.html')) return [{ file, html: read(file) }];
  const found: { file: string; html: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'template' && ts.isStringLiteralLike(node.initializer)) found.push({ file, html: node.initializer.text });
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true));
  return found;
});

/** What is written in a template without the pipe. */
const looseIn = (html: string, file: string): string[] => {
  const loose: string[] = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown): void => {
    if (typeof node !== 'object' || node === null || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) return node.forEach(visit);
    const { value, name, attributes, children, branches, groups, cases, empty } = node as Record<string, unknown>;
    if (!attributes && !name && typeof value === 'string') loose.push(value);
    /* Text around `{{ }}`. */
    const inside = (value as { ast?: { strings?: readonly string[] } } | undefined)?.ast?.strings;
    if (inside && !name) loose.push(...inside);
    for (const each of (attributes as { name: string; value: string }[] | undefined) ?? []) if (SPOKEN.includes(each.name)) loose.push(each.value);
    for (const each of [children, branches, groups, cases, empty]) visit(each);
  };
  const { nodes, errors } = parseTemplate(html, file);
  expect(errors ?? []).toEqual([]);
  visit(nodes);
  return loose.map((text) => text.trim()).filter((text) => words(text) && !SAME.has(text));
};

const QUOTED = /'((?:[^'\\]|\\.)*)'/g;
const quotedIn = (code: string) => [...code.matchAll(QUOTED)].map(([, text]) => text.replace(/\\(.)/g, '$1'));

/** What goes to `| t`: a text, or one of two. */
const pipedIn = (html: string) => [
  ...[...html.matchAll(/('(?:[^'\\]|\\.)*')\s*\|\s*t\b/g)].flatMap(([, text]) => quotedIn(text)),
  ...[...html.matchAll(/\?\s*('(?:[^'\\]|\\.)*')\s*:\s*('(?:[^'\\]|\\.)*')\)\s*\|\s*t\b/g)].flatMap(([, one, other]) => quotedIn(`${one} ${other}`)),
];

/** What goes to `say(…)`: every text in its first argument. */
const saidIn = (file: string) => {
  const found: string[] = [];
  const texts = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node)) return void found.push(node.text);
    /* What is asked about is not what is said. */
    if (ts.isConditionalExpression(node)) return [node.whenTrue, node.whenFalse].forEach(texts);
    if (ts.isPropertyAssignment(node)) return texts(node.initializer);
    if (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) return;
    ts.forEachChild(node, texts);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'say' && node.arguments.length) texts(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true));
  return found;
};

/** Every text in single quotes of the code, for the names that reach the screen through a variable. */
const written = new Set(
  [...files.map(read), ...['engine/src/panel-lines.ts', 'engine/src/patterns.ts', 'engine/src/tips.ts', 'engine/src/edge.ts', 'engine/src/outline.ts', 'engine/src/project.ts', 'engine/src/shapes.ts', 'game-files/src/read/skins.ts', 'game-files/src/measure/draft.ts'].map((file) => readFileSync(join(APP, '../../../../packages', file), 'utf8'))].flatMap((code) => [
    ...quotedIn(code),
    ...[...code.matchAll(/^\s*['"]?([A-Z][A-Za-z -]+)['"]?:/gm)].map(([, name]) => name),
  ]),
);
const countries = new Set(catalog.platforms.flatMap(({ aircraft }) => aircraft.flatMap((each: { country: string; operator?: string | null }) => [each.country, ...(each.operator ? [each.operator] : [])])));
/** In the four aircraft of development, which are not in the repository. */
const OF_DEVELOPMENT = ['attack', 'stealth fighter', 'naval fighter', 'fighter-bomber', '4 countries', '8 countries'];
const kinds = ['fighter', 'attack aircraft', 'bomber'];

const asked = new Set([...templates.flatMap(({ html }) => pipedIn(html)), ...files.filter((file) => file.endsWith('.ts')).flatMap(saidIn)].filter(words));

describe('AC-022-3 every text has its Spanish', () => {
  it('no template has loose text', () => {
    expect(templates.length).toBeGreaterThan(25);
    expect(templates.flatMap(({ file, html }) => looseIn(html, file).map((text) => `${file}: ${text}`))).toEqual([]);
  });

  it('none is missing', () => {
    expect(asked.size).toBeGreaterThan(400);
    expect([...asked].filter((text) => !(text in ES))).toEqual([]);
  });

  it('the names of the data are there too', () => {
    const names = [...countries, ...kinds, ...PATTERN_NAMES, ...SURFACES, ...schemes.map(({ name }) => name)];
    expect([...new Set(names)].filter((name) => !(name in ES))).toEqual([]);
  });

  it('each one keeps the places of the values', () => {
    const places = (text: string) => text.split('{}').length;
    expect(Object.entries(ES).filter(([english, spanish]) => places(english) !== places(spanish) || !spanish.trim())).toEqual([]);
  });

  it('none is left over', () => {
    const known = new Set([...asked, ...SURFACES, ...written, ...countries, ...kinds, ...OF_DEVELOPMENT, ...schemes.map(({ name }) => name)]);
    expect(Object.keys(ES).filter((text) => !known.has(text))).toEqual([]);
  });
});
