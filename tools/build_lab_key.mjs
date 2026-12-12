/**
 * Encrypts the shift-log app's internal Supabase sign-in with the "Desarrollo" password, so the app only
 * asks for that password. Input: a git-ignored JSON file {email, password}. Output: public/data/lab.enc.json
 * (salt, IV and AES-256-GCM ciphertext; PBKDF2-SHA-256 key derivation, same scheme as desarrollo.enc.json).
 * Usage: ESSMOR_DEV_KEY='…' node tools/build_lab_key.mjs path/to/credentials.json
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {webcrypto as crypto} from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const password = process.env.ESSMOR_DEV_KEY, source = process.argv[2];
if (!password || !source) { console.error('Usage: ESSMOR_DEV_KEY=… node tools/build_lab_key.mjs credentials.json'); process.exit(1); }
const {email, password: secret} = JSON.parse(fs.readFileSync(source, 'utf8'));
if (!email || !secret) { console.error('credentials.json needs email and password.'); process.exit(1); }

const ITERATIONS = 600000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS}, material, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(JSON.stringify({email, password: secret}))));
const b64 = bytes => Buffer.from(bytes).toString('base64');
const out = path.join(root, 'public', 'data', 'lab.enc.json');
fs.writeFileSync(out, JSON.stringify({v: 1, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, cipher: 'AES-256-GCM', salt: b64(salt), iv: b64(iv), ct: b64(ct)}) + '\n');
console.log('ESSMOR · ' + path.relative(root, out));
