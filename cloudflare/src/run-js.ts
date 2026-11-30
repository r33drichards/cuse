import {JSException,QuickJS} from 'quickjs-wasi';
import {maxRunJsSourceBytes} from './run-js-tool.ts';

const maxOutputChars=4096;
const maxInterruptChecks=128;
const memoryBytes=4*1024*1024;

// Keep formatting and output in the guest. Only the bounded text crosses
// into the Worker, and the closure holds the original string operations.
const captureConsole=`(() => {
 const stringify = JSON.stringify;
 const toString = String;
 const slice = Function.call.bind(String.prototype.slice);
 let output = '';
 let truncated = false;

 function append(text) {
  const remaining = ${maxOutputChars} - output.length;
  truncated ||= text.length > remaining;
  output += slice(text, 0, remaining);
 }

 function log(...values) {
  for (let i = 0; i < values.length; i++) {
   if (output.length === ${maxOutputChars}) {
    truncated = true;
    return;
   }
   if (i > 0) append(' ');
   const value = values[i];
   let json;
   if (value !== null && typeof value === 'object') {
    try { json = stringify(value); } catch { json = '[Object]'; }
   }
   append(json ?? toString(value));
  }
  append('\\n');
 }

 globalThis.console = Object.freeze({log, info: log, warn: log, error: log});
 return () => output + (truncated ? '\\n[Output truncated.]' : '');
})()`;

export async function runJs(wasm:WebAssembly.Module,code:string,signal?:AbortSignal):Promise<string>{
 signal?.throwIfAborted();
 if(!code.length || code.length>maxRunJsSourceBytes || new TextEncoder().encode(code).byteLength>maxRunJsSourceBytes)
  throw Error('JavaScript source must be between 1 byte and 16 KiB.');

 let checks=0;
 try{
  using vm=await QuickJS.create({
   wasm,
   memoryLimit:memoryBytes,
   maxStackSize:256*1024,
   // Worker clocks can stop advancing during synchronous computation.
   interruptHandler:()=>++checks>maxInterruptChecks || signal?.aborted===true,
   wasi:()=>({fd_write:()=>8}),
  });
  signal?.throwIfAborted();
  using readOutput=vm.evalCode(captureConsole);
  vm.evalCode(code,'run_js').dispose();
  using output=vm.callFunction(readOutput,vm.undefined);
  return output.toString() || 'JavaScript completed without console output.';
 }catch(error){
  signal?.throwIfAborted();
  if(checks>maxInterruptChecks)throw Error('JavaScript execution limit reached.');
  if(error instanceof JSException){
   const message=error.message.slice(0,256).replace(/[\x00-\x1f\x7f]/g,' ');
   error.dispose();
   throw Error('JavaScript failed with '+message);
  }
  if(error instanceof WebAssembly.RuntimeError)throw Error('JavaScript runtime limit reached.');
  throw Error('JavaScript sandbox unavailable.');
 }
}
