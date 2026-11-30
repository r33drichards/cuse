import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runJs} from '../src/run-js.ts';

const binary=await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm')));
const wasm=await WebAssembly.compile(Uint8Array.from(binary));

test('run_js captures console output in an isolated VM per call',async()=>{
 assert.equal(await runJs(wasm,`
  globalThis.counter = 42;
  console.log({ answer: counter });
  console.log(typeof fetch, typeof process, typeof require, typeof mcp);
 `),'{"answer":42}\nundefined undefined undefined undefined\n');
 assert.equal(await runJs(wasm,'console.log(typeof counter)'), 'undefined\n');
});

test('run_js bounds source and keeps console output within its limit',async()=>{
 await assert.rejects(runJs(wasm,'é'.repeat(9000)),/between 1 byte and 16 KiB/);
 const output=await runJs(wasm,`
  String.prototype.slice = function () { return this; };
  console.log("x".repeat(8000));
 `);
 assert.equal(output,'x'.repeat(4096)+'\n[Output truncated.]');
});

test('run_js reports bounded script failures and recovers for the next call',async()=>{
 await assert.rejects(runJs(wasm,'while (true) {}'),/execution limit reached/);
 await assert.rejects(runJs(wasm,'new ArrayBuffer(8 * 1024 * 1024)'),/out of memory/);
 await assert.rejects(runJs(wasm,'throw Error("synthetic failure")'),/synthetic failure/);
 await assert.rejects(runJs(wasm,'console.log(1)',AbortSignal.abort()),{name:'AbortError'});
 assert.equal(await runJs(wasm,'console.log(7)'), '7\n');
});
