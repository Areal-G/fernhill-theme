// Runs Shopify Theme Check over the theme folders and fails on any offense, warnings included:
// the theme ships with zero offenses, so a new warning is a regression.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { themeCheckRun } from '@shopify/theme-check-node';

const root = path.resolve(import.meta.dirname, '..');
const { offenses } = await themeCheckRun(root, path.join(root, '.theme-check.yml'));

for (const offense of offenses) {
  const file = path.relative(root, fileURLToPath(offense.uri));
  process.stdout.write(`${file}:${offense.start.line + 1}  ${offense.check}  ${offense.message}\n`);
}
process.stdout.write(`Theme Check: ${offenses.length} offense${offenses.length === 1 ? '' : 's'}\n`);
process.exitCode = offenses.length === 0 ? 0 : 1;
