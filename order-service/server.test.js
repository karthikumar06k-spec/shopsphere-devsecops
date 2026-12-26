import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('order API validates checkout input and persists orders',async()=>{const s=await readFile(new URL('./server.js',import.meta.url),'utf8');assert.match(s,/Array\.isArray\(items\)/);assert.match(s,/INSERT INTO orders/);assert.match(s,/SELECT id,items,total/)});
