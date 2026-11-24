import * as fs from 'fs';
import * as path from 'path';
import { fontFiles } from '@app/shared/tokens';
import { fontAssets } from './fonts';

const ROOT = path.resolve(__dirname, '../..');
/** Demo data holds can colors (data, not interface styling), so it's the one exception. */
const EXEMPT = [path.join('src', 'data', 'seed')];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
  });
}

const files = [...sourceFiles(path.join(ROOT, 'src')), ...sourceFiles(path.join(ROOT, 'app'))].filter(
  (f) => !EXEMPT.some((x) => path.relative(ROOT, f).startsWith(x)),
);

describe('design tokens are the only source of visual values', () => {
  it.each(files.map((f) => [path.relative(ROOT, f), f]))('%s has no hard-coded colors or type sizes', (_name, file) => {
    const src = fs.readFileSync(file, 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/\brgba?\(\s*\d/);
    expect(src).not.toMatch(/fontSize:\s*\d/);
    expect(src).not.toMatch(/fontWeight/);
    expect(src).not.toMatch(/(?:margin|padding)(?:Top|Bottom|Left|Right|Horizontal|Vertical)?:\s*\d/);
    expect(src).not.toMatch(/(?:borderRadius|gap):\s*\d/);
  });
});

describe('fonts', () => {
  it('registers exactly the families the tokens name, from the token file names', () => {
    expect(Object.keys(fontAssets).sort()).toEqual(Object.keys(fontFiles).sort());
    const fontsDir = path.join(ROOT, 'assets', 'fonts');
    for (const file of Object.values(fontFiles)) expect(fs.existsSync(path.join(fontsDir, file))).toBe(true);
    expect(fs.existsSync(path.join(fontsDir, 'OFL-Archivo.txt'))).toBe(true);
    expect(fs.existsSync(path.join(fontsDir, 'OFL-DMMono.txt'))).toBe(true);
  });
});
