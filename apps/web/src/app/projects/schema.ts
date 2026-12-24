/** The part of JSON Schema that `schemas/project.schema.json` uses. */
export interface Schema {
  readonly $ref?: string;
  readonly type?: string;
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly pattern?: string;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly items?: Schema;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly additionalProperties?: boolean | Schema;
  readonly allOf?: readonly Schema[];
  readonly oneOf?: readonly Schema[];
  readonly $defs?: Readonly<Record<string, Schema>>;
}

type Fields = Readonly<Record<string, unknown>>;

/** Deeper than any real project. It stops a file made to exhaust the browser. */
const DEEPEST = 120;

class Mismatch extends Error {}

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const has = (value: Fields, key: string) => Object.hasOwn(value, key);

const TYPES: Readonly<Record<string, (value: unknown) => boolean>> = {
  object: isFields,
  array: Array.isArray,
  string: (value) => typeof value === 'string',
  boolean: (value) => typeof value === 'boolean',
  number: Number.isFinite,
  integer: Number.isInteger,
};

/** A copy of a value with only the fields that its schema knows. Throws if anything is out of place. */
export const readAs = (root: Schema, value: unknown): unknown => {
  const read = (schema: Schema, value: unknown, path: string, depth: number): unknown => {
    const fail = (why: string): never => {
      throw new Mismatch(`${path || 'project'} ${why}`);
    };
    if (depth > DEEPEST) return fail('is too deep');
    if (schema.$ref) {
      const target = root.$defs?.[schema.$ref.replace('#/$defs/', '')];
      if (!target) throw new Error(`The schema has no ${schema.$ref}.`);
      return read(target, value, path, depth + 1);
    }
    if (schema.type && !TYPES[schema.type](value)) fail(`is not of type ${schema.type}`);
    if ('const' in schema && value !== schema.const) fail('has another value');
    if (schema.enum && !schema.enum.includes(value)) fail('is not one of the choices');
    if (typeof value === 'string') {
      if (value.length > (schema.maxLength ?? Infinity)) fail('is too long');
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail('is not written as it should');
    }
    if (typeof value === 'number' && !(value >= (schema.minimum ?? -Infinity) && value <= (schema.maximum ?? Infinity))) fail('is out of range');
    if (Array.isArray(value)) {
      if (value.length > (schema.maxItems ?? Infinity) || value.length < (schema.minItems ?? 0)) fail('has a wrong number of items');
      const { items } = schema;
      return items ? value.map((item: unknown, i) => read(items, item, `${path}[${i}]`, depth + 1)) : value;
    }

    const known: [string, unknown][] = [];
    const take = (result: unknown) => void (isFields(result) && known.push(...Object.entries(result)));
    if (isFields(value)) {
      for (const key of schema.required ?? []) if (!has(value, key)) fail(`has no ${key}`);
      const { properties = {}, additionalProperties: rest } = schema;
      for (const key of Object.keys(value)) {
        const field = has(properties as Fields, key) ? properties[key] : typeof rest === 'object' ? rest : null;
        if (field) known.push([key, read(field, value[key], `${path}.${key}`, depth + 1)]);
      }
    }
    for (const each of schema.allOf ?? []) take(read(each, value, path, depth + 1));
    if (schema.oneOf) {
      let first: Mismatch | undefined;
      const fits = schema.oneOf.flatMap((each) => {
        try {
          return [read(each, value, path, depth + 1)];
        } catch (error) {
          if (!(error instanceof Mismatch)) throw error;
          first ??= error;
          return [];
        }
      });
      if (fits.length !== 1) throw first ?? new Mismatch(`${path} is two things at once`);
      take(fits[0]);
    }
    return isFields(value) ? Object.fromEntries(known) : value;
  };
  return read(root, value, '', 0);
};
