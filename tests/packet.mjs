/* The app loads the sheets of ONE packet (engine/main.js; the first packet, 2026-11-30-a, unless the link names
   another). A test that opens a sheet of another packet names that packet in the link:

     import { packetParam } from './packet.mjs';
     page.goto(base + '/index.html?sheet=' + id + packetParam(id) + ...)     '' or '&packet=2026-12-14-a' */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'content', 'packets');
export const FIRST_PACKET = '2026-11-30-a';
/* the packet a sheet is in ('' when it is in none) */
export function packetOf(id) {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if ((p.sheets || []).includes(id)) return p.id;
  }
  return '';
}
export const packetParam = id => { const p = packetOf(id); return p && p !== FIRST_PACKET ? '&packet=' + p : ''; };
