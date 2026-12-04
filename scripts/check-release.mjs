#!/usr/bin/env node
/**
 * Pre-publish guard for an update release.
 *
 *   node scripts/check-release.mjs            # validates ./release (latest.yml + assets)
 *   node scripts/check-release.mjs --tag v1.6.0   # validates the GitHub release assets too
 *
 * Fails when the version does not match package.json, a file named in
 * latest.yml is missing, or a published sha512 does not match the bytes.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';

const args = process.argv.slice(2);
const tagIndex = args.indexOf('--tag');
const tag = tagIndex >= 0 ? args[tagIndex + 1] : null;
const dir = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : 'release';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
const version = pkg.version;
const problems = [];

function sha512(filePath) {
  return crypto.createHash('sha512').update(fs.readFileSync(filePath)).digest('base64');
}

/** Minimal latest.yml reader: we only care about url/sha512/size of files[] */
function readLatestYml(text) {
  const entries = [];
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const urlMatch = line.match(/^\s*-?\s*url:\s*(.+?)\s*$/);
    if (urlMatch) {
      current = { url: urlMatch[1].replace(/^['"]|['"]$/g, ''), sha512: null, size: 0 };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const hashMatch = line.match(/^\s*sha512:\s*(.+?)\s*$/);
    if (hashMatch) current.sha512 = hashMatch[1].replace(/^['"]|['"]$/g, '');
    const sizeMatch = line.match(/^\s*size:\s*(\d+)\s*$/);
    if (sizeMatch) current.size = Number(sizeMatch[1]);
  }
  return entries;
}

console.log(`check-release: ${pkg.name}@${version}, dist ${dir}${tag ? `, tag ${tag}` : ''}`);

const ymlPath = path.join(dir, 'latest.yml');
if (!fs.existsSync(ymlPath)) {
  problems.push(`${ymlPath} отсутствует — без него автообновление не видит версию`);
} else {
  const yml = fs.readFileSync(ymlPath, 'utf-8');
  const versionMatch = yml.match(/^version:\s*(.+?)\s*$/m);
  const ymlVersion = versionMatch ? versionMatch[1].replace(/^['"]|['"]$/g, '') : null;
  if (ymlVersion !== version) {
    problems.push(`latest.yml version ${ymlVersion} != package.json ${version}`);
  }
  const files = readLatestYml(yml);
  if (files.length === 0) problems.push('latest.yml не перечисляет файлы');
  for (const entry of files) {
    const filePath = path.join(dir, entry.url);
    if (!fs.existsSync(filePath)) {
      problems.push(`нет файла ${entry.url}, указанного в latest.yml`);
      continue;
    }
    const size = fs.statSync(filePath).size;
    if (entry.size && entry.size !== size) {
      problems.push(`${entry.url}: size ${size} != latest.yml ${entry.size}`);
    }
    if (entry.sha512) {
      const actual = sha512(filePath);
      if (actual !== entry.sha512) problems.push(`${entry.url}: sha512 не совпал с latest.yml`);
    } else {
      problems.push(`${entry.url}: в latest.yml нет sha512`);
    }
  }
}

// release/ keeps older builds around, so only this version's artifacts are checked
const assetDir = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
const current = assetDir.filter((f) => f.includes(version) && f.endsWith('.exe'));
const setup = current.find((f) => f.includes('setup'));
const portable = current.find((f) => f.includes('portable'));
if (!setup) problems.push(`нет установщика версии ${version} в ${dir}`);
if (!portable) problems.push(`нет portable-сборки версии ${version} в ${dir}`);
if (!assetDir.some((f) => f.endsWith('.exe.blockmap'))) {
  console.log('note: .blockmap отсутствует — дифференциальное обновление работать не будет');
}

if (tag) {
  const expectedTag = tag.startsWith('v') ? tag : `v${tag}`;
  if (expectedTag !== `v${version}`) problems.push(`тег ${expectedTag} != v${version}`);
  // gh carries the local login; plain unauthenticated fetch hits rate limits (403)
  const listed = await new Promise((resolve) => {
    const child = spawn('gh', ['api', `repos/AnDrey1902/dictori/releases/tags/${expectedTag}`, '--jq', '.assets[].name']);
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', () => resolve(null));
    child.on('close', (code) => resolve(code === 0 ? out.split(/\r?\n/).filter(Boolean) : null));
    if (err) console.warn(err.trim());
  });
  if (!listed) {
    problems.push(`не удалось прочитать релиз ${expectedTag} (gh не залогинен?)`);
  } else {
    const expectedFiles = [...current, 'latest.yml'];
    for (const file of expectedFiles) {
      if (!listed.includes(file)) problems.push(`${file} не загружен в релиз ${expectedTag}`);
    }
    if (setup && !listed.includes(`${setup}.blockmap`)) {
      problems.push(`${setup}.blockmap не загружен в релиз`);
    }
    console.log(`GitHub release ${expectedTag}: ${listed.length} assets`);
  }
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exitCode = 1;
}
console.log('ok: latest.yml, assets and hashes are consistent');
