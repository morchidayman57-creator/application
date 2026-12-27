/*
 * Construit l'appli comme pour la mise en ligne, puis vérifie que tout ce dont elle a besoin
 * est gardé sur l'iPhone à la première ouverture.
 */
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

let folder: string;
let files: string[];
const read = (name: string) => readFile(join(folder, name), 'utf8');

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  folder = await mkdtemp(join(tmpdir(), 'mes-revisions-'));
  await build({ logLevel: 'silent', build: { outDir: folder, emptyOutDir: true } });
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1).replaceAll('\\', '/'));
}, 60_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
});

describe('mode hors ligne', () => {
  it('garde tous les fichiers de l’appli, polices des formules comprises', async () => {
    const worker = await read('sw.js');
    const kept = [...worker.matchAll(/"?url"?:\s*"([^"]+)"/g)].map((match) => match[1]!);
    const needed = files.filter((name) => !/^(sw\.js|workbox-[^/]+\.js|licences\.md)$/.test(name));
    expect(kept.sort()).toEqual(needed.sort());
    expect(kept.filter((name) => name.includes('KaTeX_')).length).toBeGreaterThan(15);
  });

  it('ne charge rien depuis un autre site', async () => {
    const page = (await read('index.html')).replaceAll('&#39;', "'");
    expect(page).toContain("default-src 'self'");
    expect(page).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    for (const name of files.filter((file) => file.endsWith('.css'))) {
      expect(await read(name)).not.toMatch(/url\(["']?(?:https?:)?\/\//);
    }
  });

  it('utilise des adresses relatives, pour fonctionner dans un dossier de GitHub Pages', async () => {
    expect(await read('index.html')).not.toMatch(/(?:src|href)="\//);
    const manifest = JSON.parse(await read('manifest.webmanifest'));
    expect(manifest).toMatchObject({ start_url: './', scope: './', display: 'standalone' });
    for (const { src } of manifest.icons) expect(files).toContain(src);
  });
});
