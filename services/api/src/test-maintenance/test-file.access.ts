import { readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';

export const TEST_FILE_ACCESS = Symbol('TEST_FILE_ACCESS');

export class FixConflictError extends Error {}

export interface TestFileAccess {
  readLine(file: string, line: number): Promise<string | undefined>;
  /** Throws FixConflictError when the line no longer equals `before`. */
  replaceLine(file: string, line: number, before: string, after: string): Promise<void>;
}

const ALLOWED_DIRS = ['services/api/test/e2e', 'services/api/src', 'apps/web/e2e'];

/** The only code that reads or changes a test file; confined to spec files under the allowed folders. */
export class FileSystemTestFileAccess implements TestFileAccess {
  constructor(private readonly root: string) {}

  /** Resolves `file` under the root, refusing anything but a `*.spec.ts` inside an allowed folder. */
  private async resolveSpec(file: string): Promise<string> {
    const root = await realpath(this.root);
    if (isAbsolute(file) || !file.endsWith('.spec.ts')) throw new Error(`Not a test file: ${file}`);
    let real: string;
    try {
      real = await realpath(resolve(root, file));
    } catch {
      throw new Error(`Not a test file: ${file}`);
    }
    // realpath above follows symlinks, so a link leaving the folders fails this check too.
    const allowed = ALLOWED_DIRS.some((d) => real.startsWith(resolve(root, d) + sep));
    if (!allowed || !real.endsWith('.spec.ts')) throw new Error(`Not a test file: ${file}`);
    return real;
  }

  async readLine(file: string, line: number): Promise<string | undefined> {
    const lines = (await readFile(await this.resolveSpec(file), 'utf8')).split('\n');
    return lines[line - 1]?.replace(/\r$/, '');
  }

  async replaceLine(file: string, line: number, before: string, after: string): Promise<void> {
    const path = await this.resolveSpec(file);
    const lines = (await readFile(path, 'utf8')).split('\n');
    const current = lines[line - 1];
    if (current === undefined || current.replace(/\r$/, '') !== before) {
      throw new FixConflictError(`Line ${line} of ${file} changed since the fix was proposed.`);
    }
    lines[line - 1] = current.endsWith('\r') ? `${after}\r` : after;
    await writeFile(path, lines.join('\n'));
  }
}
