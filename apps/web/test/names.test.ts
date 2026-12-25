import type { CamouflageLayer, Platform, Project, SkinLayer } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { folderName } from '../src/app/download/skin-files';
import { freeName, isAutomatic, LONGEST, nameAfter } from '../src/app/projects/names';
import { fullProject } from '../src/app/projects/new-project';
import { wearSkin } from '../src/app/projects/worn-edits';

const toy: Platform = { ...toyPlatform, name: 'Su-25', zones: { Nose: ['side', 3, 0, 0.6, 0.5, 0.5] }, variants: [{ ...toyPlatform.variants[0], name: 'Su-25' }] };
const named = (project: Project, name: string): Project => ({ ...project, name });
const camouflage = (project: Project, change: Partial<CamouflageLayer>): Project => ({ ...project, layers: project.layers.map((layer) => (layer.kind === 'camouflage' ? { ...layer, ...change } : layer)) });
const fresh = fullProject(toy);
const born = named(fresh, freeName(fresh, toy, []));

describe('AC-020-2 the name by itself', () => {
  it('says the aircraft and what it wears', () => {
    expect(born.name).toBe('Su-25 Tactical');
    const after = (change: Partial<CamouflageLayer>) => nameAfter(born, camouflage(born, change), toy, []).name;
    expect(after({ scheme: 'Digital grey', pattern: 'Digital' })).toBe('Su-25 Digital grey');
    expect(after({ pattern: 'Tiger' })).toBe('Su-25 Tiger');
    expect(after({ size: 2 })).toBe('Su-25 Tactical');
    expect(after({ hidden: true })).toBe('Su-25');
    /* What a bare skin was called before is still not a name of the user. */
    const bare = camouflage(born, { hidden: true });
    expect(isAutomatic(named(bare, 'Su-25 plain 2'), toy)).toBe(true);
    expect(nameAfter(named(bare, 'Su-25 plain'), born, toy, []).name).toBe(born.name);
    const worn = wearSkin('Red Star', 'p')(born);
    expect(nameAfter(born, camouflage(worn, { hidden: true }), toy, []).name).toBe('Su-25 Red Star');
    expect((worn.layers.at(-2) as SkinLayer).name).toBe('Red Star');
  });

  it('says the aircraft that was chosen, or what several have in common', () => {
    const two: Platform = { ...toy, name: 'F-16', variants: ['F-16A', 'F-16C'].map((name) => ({ ...toy.variants[0], id: name, name })) };
    expect(freeName({ ...fresh, variants: ['F-16C'] }, two, [])).toBe('F-16C Tactical');
    expect(freeName({ ...fresh, variants: ['F-16A', 'F-16C'] }, two, [])).toBe('F-16 Tactical');
  });

  it('never touches one that the user wrote', () => {
    for (const name of ['Shark', 'Su-25 Tactical grey', 'su-25 tactical']) {
      const mine = named(born, name);
      expect(isAutomatic(mine, toy)).toBe(false);
      expect(nameAfter(mine, camouflage(mine, { pattern: 'Tiger' }), toy, []).name).toBe(name);
    }
    /* Nor while it is being written. */
    expect(nameAfter(born, named(born, 'S'), toy, []).name).toBe('S');
    expect(nameAfter(born, named(born, ''), toy, []).name).toBe('');
  });

  it('gives one to a skin of before, with its first change', () => {
    expect(nameAfter(fresh, camouflage(fresh, { size: 2 }), toy, []).name).toBe('Su-25 Tactical');
  });
});

describe('AC-020-3 no two are the same', () => {
  it('counts, whatever the capitals, and goes on being automatic', () => {
    expect(freeName(fresh, toy, ['SU-25 tactical'])).toBe('Su-25 Tactical 2');
    expect(freeName(fresh, toy, ['Su-25 Tactical', 'Su-25 Tactical 2'])).toBe('Su-25 Tactical 3');
    const second = named(born, 'Su-25 Tactical 2');
    expect(isAutomatic(second, toy)).toBe(true);
    expect(nameAfter(second, camouflage(second, { size: 2 }), toy, ['Su-25 Tactical']).name).toBe('Su-25 Tactical 2');
    expect(nameAfter(second, camouflage(second, { pattern: 'Tiger' }), toy, ['Su-25 Tactical']).name).toBe('Su-25 Tiger');
  });

  it('fits, and leaves a folder that the game can use', () => {
    const long: Platform = { ...toy, variants: [{ ...toy.variants[0], name: 'An aircraft with a very long name indeed' }] };
    const names: string[] = [];
    for (let i = 0; i < 12; i++) {
      const name = freeName(fresh, long, names);
      expect(name.length).toBeLessThanOrEqual(LONGEST);
      expect(isAutomatic(named(fresh, name), long)).toBe(true);
      names.push(name);
    }
    expect(new Set(names.map((name) => folderName(name))).size).toBe(12);
    expect(folderName('AV-8B (NA) Digital grey 2')).toBe('AV-8B_NA_Digital_grey_2');
  });
});
