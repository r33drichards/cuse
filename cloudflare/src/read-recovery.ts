/** Only typed adapters whose contract cannot dispatch a user action. */
export function isReadOnlyRemoteTool(target:string,name:string):boolean {
  return target==='irc' && ['weechat_buffers','weechat_managed_script_status','weechat_managed_script_read'].includes(name);
}
