import type {Snapshot} from './migration.ts';

export const maxRunJsSourceBytes=16*1024;

export const runJsTool={
 name:'run_js',
 target:'host',
 description:'Run short synchronous JavaScript calculations and data transformations in a fresh sandbox with JavaScript built-ins. Print results with console.log.',
 inputSchema:{
  type:'object',
  properties:{code:{type:'string',minLength:1,maxLength:maxRunJsSourceBytes}},
  required:['code'],
  additionalProperties:false,
 },
} satisfies Snapshot['tools'][number];

export function isRunJsTool(tool:Snapshot['tools'][number]):boolean{
 return tool.name===runJsTool.name && (tool.target==='desktop' || tool.target==='host');
}
