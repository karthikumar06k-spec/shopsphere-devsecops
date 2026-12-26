import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('gateway exposes health and routes both microservices',async()=>{const s=await readFile(new URL('./server.js',import.meta.url),'utf8');assert.match(s,/app\.get\('\/health'/);assert.match(s,/app\.use\('\/products'/);assert.match(s,/app\.use\('\/orders'/)});
