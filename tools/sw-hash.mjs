// Generate the worker's shell fingerprint and the published update metadata.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const canonical = bytes => bytes.toString('utf8').replace(/\r\n/g, '\n');

export function updateArtifacts(source, readAsset = readFileSync) {
  const sw = source.replace(/\r\n/g, '\n');
  const files = [...sw.matchAll(/^ {2}'([^']+)',$/gm)].map(([, file]) => file);
  const shellHash = sha256(files.map(file => {
    const bytes = readAsset(file);
    const contents = /\.(?:css|html|js|json|txt)$/.test(file) ? canonical(bytes) : bytes;
    return file + '\0' + sha256(contents) + '\n';
  }).join(''));
  const hashLine = /^const SHELL_HASH = '[^']*';$/m;
  const buildLine = /^const BUILD = '[^']*';$/m;
  const version = /^const VERSION = '([^']+)';$/m.exec(sw)?.[1];
  const environment = /^const ENVIRONMENT = '([^']+)';$/m.exec(sw)?.[1];
  if (!files.length || !hashLine.test(sw) || !buildLine.test(sw) ||
      !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version) || !['production', 'preview'].includes(environment)) {
    throw new Error('Invalid service worker metadata or offline file list');
  }
  const template = sw.replace(hashLine, "const SHELL_HASH = '" + shellHash + "';");
  // Preview loads these WebPs on demand. Rotate its cache on an artwork-only
  // update without adding hundreds of images to the verified offline shell.
  let fingerprint = template.replace(buildLine, "const BUILD = '';");
  if (environment === 'preview') {
    const root = 'assets/guide/positions/';
    const paths = readdirSync(new URL('../' + root, import.meta.url), {recursive:true})
      .filter(path => path.endsWith('.webp'))
      .map(path => root + path.replaceAll('\\', '/')).sort();
    fingerprint += paths.map(path => path + '\0' + sha256(readAsset(path)) + '\n').join('');
  }
  const build = sha256(fingerprint).slice(0, 16);
  return {
    worker: template.replace(buildLine, "const BUILD = '" + build + "';"),
    manifest: JSON.stringify({ version, build, environment }) + '\n',
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const paths = ['sw.js', 'Version'];
  const [worker, manifest] = paths.map(path => canonical(readFileSync(path)));
  const updated = updateArtifacts(worker);
  if (process.argv.includes('--check')) {
    if (worker !== updated.worker || manifest !== updated.manifest) {
      console.error('sw.js or Version is out of date. Run npm run sw-hash.');
      process.exitCode = 1;
    }
  } else {
    writeFileSync(paths[0], updated.worker);
    writeFileSync(paths[1], updated.manifest);
    console.log('Update metadata generated', updated.manifest.trim());
  }
}
