import type { Platform, Project } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform, toyStrokes } from '../../../packages/engine/test/support/toy';
import { looseSkin, skinIn } from '../src/app/editor/found-skins';
import { toAnother } from '../src/app/projects/another-aircraft';
import { dropLayer, moveLayer } from '../src/app/projects/edits';
import { fullProject } from '../src/app/projects/new-project';
import { addPaint } from '../src/app/projects/paint-edits';
import { projectFrom } from '../src/app/projects/project-file';
import { wornBy } from '../src/app/projects/project-store';
import { packProject, unpackProject } from '../src/app/projects/project-zip';
import { editWorn, wearSkin, wornIn } from '../src/app/projects/worn-edits';

const [variant] = toyPlatform.variants;
const platform: Platform = {
  ...toyPlatform,
  name: 'Su-25',
  zones: { Nose: ['side', 3, 0, 0.6, 0.4, 0.5] },
  variants: [{ ...variant, file: 'su_25', textures: [{ map: 'sheet', from: 'su_25_c*' }, { map: 'sheet-2', from: 'su_25_wing_c*' }] }, { ...variant, id: 'k', file: 'su_25k', textures: [{ map: 'sheet', from: 'su_25k_c*' }, { map: 'sheet-2', from: 'su_25k_wing_c*' }] }],
};
const file = (name: string, text = '') => new File([text], name);
const blk = (...pairs: readonly (readonly [string, string])[]) => file('any.blk', `name:t="user"\n${pairs.map(([from, to]) => `replace_tex{\n  from:t="${from}"\n  to:t="${to}"\n}\n`).join('')}`);
const names = async (name: string, files: readonly File[]) => {
  const search = await skinIn(name, files, platform);
  return 'skin' in search ? search.skin.sheets.map((sheet) => sheet?.name ?? null) : search;
};
const kinds = (project: Project) => project.layers.map(({ kind }) => kind);

describe('AC-017-4 which skins are for the open aircraft', () => {
  it('the .blk decides, whatever the folder is called', async () => {
    expect(await names('template_f_16a', [blk(['tank_c*', 'tank.tga'], ['su_25_c*', 'PAINT.tga']), file('paint.tga'), file('tank.tga')])).toEqual(['paint.tga', null]);
    expect(await names('template_su_25', [blk(['f_16a_c*', 'su_25.tga']), file('su_25.tga')])).toEqual({ not: 'this aircraft' });
    expect(await names('variant', [blk(['su_25k_wing_c', 'wing.tga'], ['SU_25K_C*', 'body.dds']), file('wing.tga'), file('body.dds')])).toEqual(['body.dds', 'wing.tga']);
  });
  it('AC-017-5 says what a folder lacks', async () => {
    expect(await names('a', [blk(['su_25_c*', '../elsewhere/paint.tga'])])).toEqual({ lost: 'paint.tga' });
    expect(await names('a', [file('su_25.tga')])).toEqual({ not: 'a skin' });
    expect(await names('a', [file('a.blk', 'nothing here')])).toEqual({ not: 'a skin' });
  });
  it('a file on its own goes by its name, if it says something', () => {
    const others = new Set(['su_25', 'f_16a']);
    const loose = (name: string) => {
      const found = looseSkin(file(name), platform, others);
      return typeof found === 'string' ? found : found.sheets.map((sheet) => sheet !== null);
    };
    expect(loose('su_25.tga')).toEqual([true, false]);
    expect(loose('su_25k_wing_c (1).tga')).toEqual([false, true]);
    expect(loose('My shark.dds')).toEqual([true, false]);
    expect(loose('su_25_n.tga')).toBe('relief');
    expect(loose('F_16A.tga')).toBe('another aircraft');
    expect(loose('f_16a_c.tga')).toBe('another aircraft');
  });
});

describe('the layer of a skin', () => {
  const fresh = fullProject(platform);
  const worn = wearSkin('template_su_25', 'one')(fresh);

  it('goes right above the base, there is only one, and another one keeps its settings', () => {
    expect(kinds(worn).slice(-2)).toEqual(['skin', 'base']);
    const again = wearSkin('other', 'two')(editWorn({ contrast: 20, hidden: true })(worn));
    expect(kinds(again).filter((kind) => kind === 'skin')).toHaveLength(1);
    expect(wornIn(again)).toMatchObject({ name: 'other', picture: 'two', contrast: 20, hidden: false });
    expect(wornBy(again)).toEqual(['two']);
    expect(kinds(dropLayer('skin')(worn))).toEqual(kinds(fresh));
  });
  it('does not move, and nothing goes below it', () => {
    const at = worn.layers.length - 2;
    expect(moveLayer('skin', 0)(worn)).toBe(worn);
    expect(moveLayer('camouflage', at)(worn)).toBe(worn);
    expect(kinds(moveLayer('weathering', at - 1)(worn)).slice(-3)).toEqual(['weathering', 'skin', 'base']);
    const only = { ...worn, layers: worn.layers.slice(-2) };
    expect(kinds(addPaint('p', '')(only))).toEqual(['paint', 'skin', 'base']);
  });
  it('AC-017-6 a project file says which one it was, and holds nothing of it', () => {
    const project = { ...editWorn({ opacity: 80, tint: { color: '#112233', amount: 30 } })(worn), name: 'Mine' };
    const { json, images } = unpackProject(packProject(project, new Map()));
    expect(images.size).toBe(0);
    expect(projectFrom(json, platform)).toEqual(project);
    const wrong = (change: object) => () => projectFrom({ ...project, layers: project.layers.map((l) => (l.kind === 'skin' ? { ...l, ...change } : l)) }, platform);
    for (const change of [{ contrast: 101 }, { picture: '../x' }, { picture: undefined }, { tint: { color: 'red', amount: 3 } }, { name: 'x'.repeat(81) }]) expect(wrong(change)).toThrow('damaged');
    expect(() => projectFrom({ ...project, layers: [wornIn(project), ...project.layers] }, platform)).toThrow('damaged');
  });
  it('a file with it out of place, or with a paint layer that has its id, is put in order', () => {
    const layer = wornIn(worn)!;
    const odd = { ...worn, layers: [layer, { kind: 'paint', id: 'skin', name: 'Paint 1', strokes: [] }, ...fresh.layers.filter(({ kind }) => kind !== 'camouflage')] };
    const project = projectFrom(odd, platform);
    expect(kinds(project).slice(-3)).toEqual(['numbers', 'skin', 'base']);
    expect(new Set(project.layers.map(({ id }) => id)).size).toBe(project.layers.length);
    expect(wornIn(project)?.id).toBe('skin');
  });
  it('stays behind when the skin goes to another aircraft, and it says so', () => {
    const painted = { ...worn, layers: [{ kind: 'paint' as const, id: 'p', name: 'Paint 1', strokes: toyStrokes }, ...worn.layers] };
    const to: Platform = { ...platform, id: 'other', name: 'F-16A' };
    const { project, looks } = toAnother(painted, { from: platform, to, was: null, is: null }, ({ at }) => at);
    expect(wornIn(project)).toBeNull();
    expect(looks[0]).toBe('The skin “template_su_25” stayed behind, because it is a flat picture made for the Su-25.');
  });
});
