import {managedRuntimeTools,isManagedJsTool,validateManagedJsArgs,managedJsResult} from './managed-js.ts';
import {restrictedRuntimeTools} from './restricted-irc.ts';
import {withMcp,readChannel,readIrcBuffer,dispatchReply,type McpAccess} from './mcp.ts';
import type {Snapshot} from './migration.ts';
import type {ToolGateway} from './active.ts';
export interface Access {mcp:McpAccess;fullControl:boolean;enabledHash?:string;authProfile?:string;exclusiveProfile?:boolean;}
type RuntimeTool = Snapshot['tools'][number] & {target:'irc'|'host'};

export function isRetiredDesktopTool(tool:Snapshot['tools'][number]):boolean {
 return tool.target==='desktop' || (tool.target==='host' && tool.name==='desktop_control');
}

export function runtimeToolSpecs(tools:Snapshot['tools'],restrictedIrc=false,managedJs=false):RuntimeTool[]{
 if(managedJs && !restrictedIrc)throw Error('managed_js_requires_restricted_irc');
 const scoped=managedJs?managedRuntimeTools(tools,true):restrictedIrc?restrictedRuntimeTools(tools):tools;
 return scoped.filter((tool):tool is RuntimeTool=>!isRetiredDesktopTool(tool));
}

export function gateway(snapshot:Snapshot,access:Access,restrictedIrc=false,managedJs=false):ToolGateway{
 const runtimeTools=runtimeToolSpecs(snapshot.tools,restrictedIrc,managedJs);
 if(restrictedIrc)access={...access,fullControl:false,exclusiveProfile:false};
 if(!(access.fullControl && access.exclusiveProfile) && runtimeTools.some(t=>t.target==='irc' && !['weechat_buffers','weechat_msg'].includes(t.name) && !(managedJs && isManagedJsTool(t.name))))throw Error('irc_tool_adapter_required');
 return {async call(target,name,args,signal){
  if(target!=='irc' || (isManagedJsTool(name) && !managedJs))throw Error('tool_not_configured');
  const configured=runtimeTools.find(t=>t.name===name && t.target===target);if(!configured)throw Error('tool_not_configured');
  if(managedJs && isManagedJsTool(name))validateManagedJsArgs(name,args);
  if(restrictedIrc && args.buffer!==undefined && args.buffer!==snapshot.route.buffer)throw Error('cross_identity_buffer');
  return withMcp(access.mcp,async client=>{
    if(managedJs && isManagedJsTool(name)){
      const identity=await readChannel(client,snapshot.route,1) as {buffer?:{full_name?:string;localvar_nick?:string;localvar_channel?:string;localvar_type?:string}};
      const b=identity?.buffer;if(b?.full_name!==snapshot.route.buffer || b.localvar_nick!==snapshot.route.nick || b.localvar_channel!==snapshot.route.channel || b.localvar_type!=='channel')throw Error('identity_mapping_changed');
      const result=await client.callTool({name,arguments:args},{signal,timeout:snapshot.policy.timeoutMs});
      return managedJsResult(result);
    }
    if(name==='weechat_buffers'){
      const data=await readIrcBuffer(client,snapshot.route,args,!!(access.fullControl && access.exclusiveProfile));
      return {content:[{type:'text',text:JSON.stringify(data)}]};
    }
    if(args.buffer!==undefined && args.buffer!==snapshot.route.buffer)throw Error('cross_identity_buffer');
    if(name!=='weechat_msg'){if(!access.fullControl || !access.exclusiveProfile)throw Error('irc_tool_adapter_required');const identity=await readChannel(client,snapshot.route,1) as {buffer?:{localvar_nick?:string}};if(identity.buffer?.localvar_nick!==snapshot.route.nick)throw Error('identity_mapping_changed');const r=await client.callTool({name,arguments:args},{signal,timeout:snapshot.policy.timeoutMs});return {content:r.content??[],isError:r.isError,structuredContent:r.structuredContent};}
    if(typeof args.arguments!=='string')throw Error('irc_tool_adapter_required');
    await dispatchReply(client,snapshot.route,args.arguments,access.fullControl);
    return {content:[{type:'text',text:'Dispatched to configured buffer; delivery is not confirmed.'}]};
  });
 }};
}
