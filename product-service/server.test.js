import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('product API provides catalogue and item lookup routes',async()=>{const s=await readFile(new URL('./server.js',import.meta.url),'utf8');assert.match(s,/app\.get\('\/products'/);assert.match(s,/app\.get\('\/products\/:id'/);assert.match(s,/Arc Ceramic Vase/)});
