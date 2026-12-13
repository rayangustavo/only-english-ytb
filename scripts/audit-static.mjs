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

if (manifest.action?.default_popup !== 'popup.html') {
  errors.push(
    `Expected manifest.action.default_popup to be "popup.html", got ${JSON.stringify(manifest.action?.default_popup)}`,
  );
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const REQUIRED_ICON_SIZES = ['16', '32', '48', '128'];
const referencedIcons = new Set();

for (const [label, iconMap] of [
  ['manifest.icons', manifest.icons],
  ['manifest.action.default_icon', manifest.action?.default_icon],
]) {
  if (!iconMap || typeof iconMap !== 'object' || Array.isArray(iconMap)) {
    errors.push(`Missing required icon map ${label} in manifest.json`);
    continue;
  }
  for (const size of REQUIRED_ICON_SIZES) {
    const relPath = iconMap[size];
    if (typeof relPath !== 'string' || relPath.trim().length === 0) {
      errors.push(`Missing size "${size}" in ${label}`);
    } else {
      referencedIcons.add(relPath);
    }
  }
}

for (const iconRelPath of referencedIcons) {
  try {
    const iconBytes = await readFile(resolve(distDir, iconRelPath));
    if (iconBytes.length < PNG_SIGNATURE.length || !iconBytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
      errors.push(`Icon dist/${iconRelPath} does not have a valid PNG signature`);
    }
  } catch {
    errors.push(`Missing required icon asset dist/${iconRelPath}`);
  }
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
  // LocalStore bundles YouTube avatar prefix allowlist constants for topic cache sanitization.
  'popup.js': ['https://yt3.ggpht.com/', 'https://yt3.googleusercontent.com/'],
};

for (const bundleName of ['main-bridge.js', 'controller.js', 'popup.js']) {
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

  if (bundleName === 'popup.js' && /\bfetch\s*\(/.test(content)) {
    errors.push('Popup bundle dist/popup.js must not call fetch()');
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

for (const assetName of ['popup.html', 'popup.css']) {
  let assetContent = '';
  try {
    assetContent = await readFile(resolve(distDir, assetName), 'utf8');
  } catch {
    errors.push(`Missing required popup asset dist/${assetName}`);
    continue;
  }

  const assetUrls = assetContent.match(/https?:\/\/[^\s"'`<>\\)]+/g) ?? [];
  for (const url of assetUrls) {
    errors.push(`Disallowed external URL "${url}" found in dist/${assetName}`);
  }

  if (assetName === 'popup.html') {
    const scriptTags = assetContent.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
    for (const tag of scriptTags) {
      const openEnd = tag.indexOf('>');
      const closeStart = tag.lastIndexOf('</');
      const body = tag.slice(openEnd + 1, closeStart).trim();
      if (body.length > 0) {
        errors.push('Inline <script> body is forbidden in dist/popup.html');
      }
    }
    if (/<style\b/i.test(assetContent)) {
      errors.push('Inline <style> tag is forbidden in dist/popup.html');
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
