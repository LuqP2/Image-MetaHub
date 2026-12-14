import fs from 'node:fs/promises';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import { CACHE_SCHEMA_VERSION } from '../utils/cacheSchemaVersion.js';
import { PARSER_VERSION } from '../utils/parserVersion.js';

function pngText(key, value) {
  const data = Buffer.from(`${key}\0${JSON.stringify(value)}`);
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  chunk.write('tEXt', 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

/** Uses a hidden renderer, synthetic files and the actual preload/cache IPC. */
export async function runMetadataMigrationPackagedSmoke({ app, BrowserWindow, root, registerHandlers }) {
  if (!root || !path.basename(root).startsWith('imh-metadata-migration-smoke-')
    || path.resolve(app.getPath('userData')) !== path.resolve(root, 'profile')) {
    throw new Error('Metadata migration smoke requires a synthetic profile.');
  }
  const folder = path.join(root, 'library');
  const profile = app.getPath('userData');
  const cacheId = `${folder}-recursive`.replace(/[^a-zA-Z0-9-_]/g, '_');
  const cacheDir = path.join(profile, 'json_cache');
  await fs.mkdir(folder, { recursive: true });
  await fs.mkdir(cacheDir, { recursive: true });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const prompt = {
    '1': { class_type: 'CLIPTextEncode', inputs: { text: 'Recovered synthetic prompt' } },
    '2': { class_type: 'KSampler', inputs: { positive: ['1', 0], steps: 20, seed: 42 } },
  };
  const metadata = { generator: 'ComfyUI', prompt: 'Recovered synthetic prompt', prompt_api: prompt, generation_type: 'txt2img', loras: [] };
  await fs.writeFile(path.join(folder, 'affected.png'), Buffer.concat([
    png.subarray(0, -12), pngText('imagemetahub_data', metadata), png.subarray(-12),
  ]));
  await fs.writeFile(path.join(folder, 'ordinary.png'), png);
  const names = ['affected.png', 'ordinary.png'];
  for (const [index, name] of names.entries()) {
    const { mtimeMs, size } = await fs.stat(path.join(folder, name));
    await fs.writeFile(path.join(cacheDir, `${cacheId}_${index}.json`), JSON.stringify([{
      id: `${folder}::${name}`, name, lastModified: mtimeMs, contentModifiedMs: mtimeMs, fileType: 'image/png',
      fileSize: size, metadata: {}, metadataString: '', models: [], loras: [], scheduler: '',
      enrichmentState: 'enriched', prompt: 'Existing cached prompt', workflowNodes: index === 0 ? ['TextGenerateV2'] : [],
    }]));
  }
  const ordinaryPath = path.join(cacheDir, `${cacheId}_1.json`);
  const ordinaryBefore = await fs.readFile(ordinaryPath, 'utf8');
  const manifest = path.join(profile, `${cacheId}.json`);
  await fs.writeFile(manifest, JSON.stringify({
    id: `${folder}-recursive`, directoryPath: folder, directoryName: 'library',
    lastScan: Date.now(), imageCount: 2, chunkCount: 2, parserVersion: 17,
  }));
  const appPath = app.getAppPath();
  const window = new BrowserWindow({ show: false, webPreferences: {
    preload: path.join(appPath, 'preload.js'), contextIsolation: true, backgroundThrottling: false,
  } });
  try {
    registerHandlers(window);
    const index = path.join(appPath, 'dist', 'index.html');
    await window.loadFile(index);
    await window.webContents.executeJavaScript(`localStorage.setItem('image-metahub-directories', ${JSON.stringify(JSON.stringify([folder]))})`);
    await window.loadFile(index);
    const deadline = Date.now() + 35_000;
    while (Date.now() < deadline) {
      const [affected] = JSON.parse(await fs.readFile(path.join(cacheDir, `${cacheId}_0.json`), 'utf8'));
      const summary = JSON.parse(await fs.readFile(manifest, 'utf8'));
      if (affected.metadataParserRevision === PARSER_VERSION && summary.cacheSchemaVersion === CACHE_SCHEMA_VERSION) {
        if (affected.prompt !== 'Recovered synthetic prompt') throw new Error('The candidate prompt was not recovered.');
        if (await fs.readFile(ordinaryPath, 'utf8') !== ordinaryBefore) throw new Error('The unrelated chunk was rewritten.');
        console.log('[packaged-metadata-migration-smoke] updated only the selected chunk');
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Timed out waiting for the packaged metadata migration.');
  } finally {
    window.destroy();
  }
}
