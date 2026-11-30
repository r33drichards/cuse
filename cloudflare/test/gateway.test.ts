import test from 'node:test';
import assert from 'node:assert/strict';
import {gateway,runtimeToolSpecs} from '../src/gateway.ts';
import {route} from './helpers.ts';
import type {Snapshot} from '../src/migration.ts';

test('Worker gateway refuses retired tools from historical snapshots',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected network request');});
 const tools:Snapshot['tools']=[
  {name:'run_js',description:'Historical desktop script',inputSchema:{type:'object'},target:'desktop'},
  {name:'desktop_control',description:'Historical desktop control',inputSchema:{type:'object'},target:'host'},
  {name:'weechat_buffers',description:'Inspect IRC',inputSchema:{type:'object'},target:'irc'},
 ];
 const snapshot={route,tools,policy:{timeoutMs:3000}} as Snapshot;
 const access={mcp:{endpoint:'https://example.invalid/mcp',bearer:'synthetic'},fullControl:false};
 assert.deepEqual(runtimeToolSpecs(tools).map(t=>t.name),['weechat_buffers']);
 const g=gateway(snapshot,access);
 await assert.rejects(g.call('desktop' as 'irc','run_js',{code:'console.log(42)'}),/tool_not_configured/);
 await assert.rejects(g.call('irc','run_js',{}),/tool_not_configured/);
 await assert.rejects(g.call('irc','desktop_control',{}),/tool_not_configured/);
 assert.equal(fetch.mock.callCount(),0);
});
