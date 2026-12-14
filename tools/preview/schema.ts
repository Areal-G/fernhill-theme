// Reads the {% schema %} of a section file, which drives its settings, blocks and wrapper.
import { z } from 'zod';

export const settingDefinition = z
  .object({
    type: z.string(),
    id: z.string().optional(),
    default: z.unknown().optional(),
    options: z.array(z.object({ value: z.string() }).loose()).optional(),
  })
  .loose();

export type SettingDefinition = z.infer<typeof settingDefinition>;

const blockDefinition = z
  .object({
    type: z.string(),
    name: z.string().optional(),
    limit: z.number().int().positive().optional(),
    settings: z.array(settingDefinition).default([]),
  })
  .loose();

export const sectionSchema = z
  .object({
    name: z.string(),
    tag: z.enum(['article', 'aside', 'div', 'footer', 'header', 'section']).optional(),
    class: z.string().optional(),
    limit: z.number().int().positive().optional(),
    max_blocks: z.number().int().positive().optional(),
    settings: z.array(settingDefinition).default([]),
    blocks: z.array(blockDefinition).default([]),
  })
  .loose();

export type SectionSchema = z.infer<typeof sectionSchema>;

const SCHEMA_TAG = /\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/g;

export function readSchema(source: string, file: string): SectionSchema {
  const matches = [...source.matchAll(SCHEMA_TAG)];
  if (matches.length === 0) throw new Error(`${file} has no {% schema %}`);
  if (matches.length > 1) throw new Error(`${file} has more than one {% schema %}`);
  let json: unknown;
  try {
    json = JSON.parse(matches[0]?.[1] ?? '');
  } catch (error) {
    throw new Error(
      `${file}: the schema is not valid JSON (${error instanceof Error ? error.message : 'parse error'})`,
      { cause: error },
    );
  }
  const result = sectionSchema.safeParse(json);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${file}: schema ${issue ? `${issue.path.join('.')}: ${issue.message}` : 'is invalid'}`);
  }
  return result.data;
}

/** Shopify JSON templates and section groups may start with a generated comment. */
export function parseThemeJson(source: string, file: string): unknown {
  try {
    return JSON.parse(source.replace(/^\s*\/\*[\s\S]*?\*\//, ''));
  } catch (error) {
    throw new Error(`${file} is not valid JSON (${error instanceof Error ? error.message : 'parse error'})`, {
      cause: error,
    });
  }
}
