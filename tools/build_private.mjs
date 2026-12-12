/**
 * Encrypts the private "Desarrollo" section so the static site can publish it without exposing it.
 * Source: private/desarrollo.html (git-ignored). Output: public/data/desarrollo.enc.json, which holds
 * only the salt, IV and AES-256-GCM ciphertext. The key is derived in the browser from the password
 * with PBKDF2-SHA-256; the password itself is never written to the repository or the site.
 * Usage: ESSMOR_DEV_KEY='…' node tools/build_private.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {webcrypto as crypto} from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const password = process.env.ESSMOR_DEV_KEY;
if (!password) { console.error('Set ESSMOR_DEV_KEY to the access password.'); process.exit(1); }
const source = path.join(root, 'private', 'desarrollo.html');
const html = fs.readFileSync(source, 'utf8');

const ITERATIONS = 600000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS}, material, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(html)));
const b64 = bytes => Buffer.from(bytes).toString('base64');
const out = path.join(root, 'public', 'data', 'desarrollo.enc.json');
fs.writeFileSync(out, JSON.stringify({v: 1, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, cipher: 'AES-256-GCM', salt: b64(salt), iv: b64(iv), ct: b64(ct)}) + '\n');
console.log('ESSMOR · ' + path.relative(root, out) + ` (${ct.length} bytes)`);
