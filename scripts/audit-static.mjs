import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const distDir = resolve(root, 'dist');

const errors = [];

const manifestRaw = await readFile(resolve(distDir, 'manifest.json'), 'utf8');
const manifest = JSON.parse(manifestRaw);

if (manifest.manifest_version !== 3) {
  errors.push(`Expected manifest_version 3, got ${String(manifest.manifest_version)}`);
}

const allowedPermissions = new Set(['storage']);
const permissions = Array.isArray(manifest.permissions) ? manifest.permissions : [];
for (const perm of permissions) {
  if (!allowedPermissions.has(perm)) {
    errors.push(`Disallowed permission in manifest.json: ${perm}`);
  }
}

if (manifest.host_permissions && manifest.host_permissions.length > 0) {
  errors.push(`Unexpected host_permissions in manifest.json: ${JSON.stringify(manifest.host_permissions)}`);
}

const contentScripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
if (contentScripts.length === 0) {
  errors.push('manifest.json must declare content_scripts');
}
for (const cs of contentScripts) {
  const matches = Array.isArray(cs.matches) ? cs.matches : [];
  if (matches.length !== 1 || matches[0] !== 'https://www.youtube.com/*') {
    errors.push(`Unexpected content_scripts matches: ${JSON.stringify(matches)}`);
  }
}

const alwaysForbiddenPatterns = [
  { name: 'XMLHttpRequest', regex: /\bXMLHttpRequest\b/ },
  { name: 'WebSocket', regex: /\bWebSocket\b/ },
  { name: 'EventSource', regex: /\bEventSource\b/ },
  { name: 'sendBeacon', regex: /\bsendBeacon\b/ },
  { name: 'innerHTML', regex: /\binnerHTML\b/ },
  { name: 'outerHTML', regex: /\bouterHTML\b/ },
  { name: 'insertAdjacentHTML', regex: /\binsertAdjacentHTML\b/ },
  { name: 'document.write', regex: /\bdocument\.write\b/ },
  { name: 'eval(', regex: /\beval\s*\(/ },
  { name: 'new Function', regex: /\bnew\s+Function\b/ },
  { name: '/youtubei/', regex: /\/youtubei\// },
];

const allowedUrlPrefixesByBundle = {
  'main-bridge.js': ['https://www.youtube.com'],
  'controller.js': [
    'https://www.youtube.com',
    'https://i.ytimg.com',
    'https://yt3.ggpht.com',
    'https://yt3.googleusercontent.com',
  ],
};

for (const bundleName of ['main-bridge.js', 'controller.js']) {
  const content = await readFile(resolve(distDir, bundleName), 'utf8');
  for (const { name, regex } of alwaysForbiddenPatterns) {
    if (regex.test(content)) {
      errors.push(`Forbidden pattern "${name}" found in dist/${bundleName}`);
    }
  }

  const allowedPrefixes = allowedUrlPrefixesByBundle[bundleName];
  const urls = content.match(/https?:\/\/[^\s"'`<>\\]+/g) ?? [];
  for (const url of urls) {
    if (!allowedPrefixes.some((prefix) => url.startsWith(prefix))) {
      errors.push(`Disallowed external URL "${url}" found in dist/${bundleName}`);
    }
  }

  if (bundleName === 'main-bridge.js' && /\bfetch\s*\(/.test(content)) {
    errors.push('MAIN-world bundle dist/main-bridge.js must not call fetch()');
  }

  if (bundleName === 'controller.js') {
    const fetchMatches = content.match(/\bfetch\s*\(/g) ?? [];
    if (fetchMatches.length > 2) {
      errors.push(`Expected at most 2 fetch() call sites in dist/controller.js, found ${fetchMatches.length}`);
    }
    const omitMatches = content.match(/credentials:\s*"omit"/g) ?? [];
    if (omitMatches.length < fetchMatches.length) {
      errors.push('Every fetch() site in dist/controller.js must use credentials: "omit"');
    }
  }
}

if (errors.length > 0) {
  console.error('Static audit failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  'Static audit passed: minimal manifest permissions, YouTube-only origins, and credentials-omitted same-origin lookups only.',
);
