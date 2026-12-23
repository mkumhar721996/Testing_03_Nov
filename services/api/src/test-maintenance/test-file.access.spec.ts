import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixConflictError, FileSystemTestFileAccess } from './test-file.access';

const rel = 'services/api/test/e2e/health.spec.ts';
const content = "import x;\n\ntest('a', () => {\n  expect(body).toBe('ok');\n});\n";

describe('FileSystemTestFileAccess', () => {
  let root: string;
  let access: FileSystemTestFileAccess;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'tm-'));
    mkdirSync(join(root, 'services/api/test/e2e'), { recursive: true });
    writeFileSync(join(root, rel), content);
    writeFileSync(join(root, 'services/api/test/e2e/notes.txt'), 'x');
    access = new FileSystemTestFileAccess(root);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('reads one line', async () => {
    expect(await access.readLine(rel, 4)).toBe("  expect(body).toBe('ok');");
    expect(await access.readLine(rel, 99)).toBeUndefined();
  });

  it('replaceLine rewrites only that line', async () => {
    await access.replaceLine(rel, 4, "  expect(body).toBe('ok');", "  expect(body).toBe('healthy');");
    expect(readFileSync(join(root, rel), 'utf8')).toBe(content.replace("'ok'", "'healthy'"));
  });

  it('throws FixConflictError and writes nothing when the line changed', async () => {
    await expect(access.replaceLine(rel, 4, 'something else', 'x')).rejects.toBeInstanceOf(FixConflictError);
    expect(readFileSync(join(root, rel), 'utf8')).toBe(content);
  });

  it('refuses paths that escape the root, are outside the test folders, or are not spec files', async () => {
    await expect(access.readLine('../../etc/passwd', 1)).rejects.toThrow();
    await expect(access.readLine(`services/api/test/e2e/../../../../../../etc/passwd`, 1)).rejects.toThrow();
    await expect(access.readLine('services/api/test/e2e/notes.txt', 1)).rejects.toThrow();
    await expect(access.replaceLine('package.json', 1, 'a', 'b')).rejects.toThrow();
    await expect(access.readLine('/etc/passwd', 1)).rejects.toThrow();
  });

  it('refuses a symlink that leaves the allowed folders', async () => {
    writeFileSync(join(root, 'secret.ts'), 'x');
    symlinkSync(join(root, 'secret.ts'), join(root, 'services/api/test/e2e/link.spec.ts'));
    await expect(access.replaceLine('services/api/test/e2e/link.spec.ts', 1, 'x', 'y')).rejects.toThrow();
    expect(readFileSync(join(root, 'secret.ts'), 'utf8')).toBe('x');
  });
});
