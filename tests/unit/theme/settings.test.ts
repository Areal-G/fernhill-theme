import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const root = path.resolve(import.meta.dirname, '../../..');

const settingSchema = z.object({ type: z.string(), id: z.string().optional(), default: z.unknown().optional() });
const schemaFile = z.array(z.object({ name: z.string(), settings: z.array(settingSchema).optional() }).loose());
const dataFile = z.object({
  current: z.string(),
  presets: z.record(z.string(), z.record(z.string(), z.unknown())),
});

const schema = schemaFile.parse(JSON.parse(readFileSync(path.join(root, 'config/settings_schema.json'), 'utf8')));
const data = dataFile.parse(JSON.parse(readFileSync(path.join(root, 'config/settings_data.json'), 'utf8')));
const settings = schema.flatMap((group) => group.settings ?? []).filter((setting) => setting.id !== undefined);

describe('theme settings', () => {
  it('starts with theme_info', () => {
    expect(schema[0]?.name).toBe('theme_info');
  });

  it('uses unique setting ids', () => {
    const ids = settings.map((setting) => setting.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has a preset for the current settings', () => {
    expect(Object.keys(data.presets)).toContain(data.current);
  });

  it('keeps the default preset equal to the schema defaults', () => {
    const defaults = Object.fromEntries(
      settings.map((setting): [string, unknown] => [setting.id ?? '', setting.default ?? '']),
    );
    expect(data.presets[data.current]).toEqual(defaults);
  });

  it('defaults the staff tag to the one the Staff Store app uses', () => {
    expect(settings.find((setting) => setting.id === 'staff_tag')?.default).toBe('staff-store');
  });
});
