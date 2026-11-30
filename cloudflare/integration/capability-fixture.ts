// Synthetic fixtures only. This module is not a production entrypoint.
import {ModelAuthority,ChannelRegistry,type Env} from '../src/worker.ts';
import {configuredModels} from '../src/models.ts';import type {CredentialVault} from '../src/credentials.ts';
export class TestModelAuthority extends ModelAuthority {
 protected createModels(vault:CredentialVault){
  return configuredModels({}, {},vault,undefined,async(_input,init)=>{
   this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS test_refresh(n INTEGER)');this.ctx.storage.sql.exec('INSERT INTO test_refresh VALUES (1)');
   if(new URLSearchParams(String(init?.body)).get('refresh_token')!=='synthetic-refresh')throw Error('fixture_refresh_input');
   const token='h.'+btoa(JSON.stringify({'https://api.openai.com/auth':{chatgpt_account_id:'synthetic-account'}}))+'.s';
   return Response.json({access_token:token,refresh_token:'synthetic-rotated',expires_in:3600});
  });
 }
 async receiptStats(){const rows=this.ctx.storage.sql.exec('SELECT state,revision,cipher FROM cuse_credentials').toArray();return {receipts:this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM cuse_auth_receipts').one().n,states:rows.map(r=>({state:r.state,revision:r.revision})),encrypted:!JSON.stringify(rows).includes('synthetic-access'),hasAuth:!!(await this.resolve('openai-codex'))?.auth.apiKey};}
 async verify(){const results=await Promise.all([this.resolve('openai-codex'),this.resolve('openai-codex')]);const count=this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM test_refresh').one().n;const rows=this.ctx.storage.sql.exec('SELECT cipher FROM cuse_credentials').toArray();return {same:results[0]?.auth.apiKey===results[1]?.auth.apiKey,hasAuth:!!results[0]?.auth.apiKey,refreshes:count,encrypted:!JSON.stringify(rows).includes('synthetic-rotated')};}
}
export class TestChannelRegistry extends ChannelRegistry {
 protected channelIO():import('../src/channels.ts').ChannelIO{
  const base=super.channelIO();return {...base,join:async()=>{},verify:async()=>{},subscribe:async()=>({id:'synthetic-dynamic',refreshBefore:new Date(Date.now()+3600000).toISOString(),cursor:null,truncated:false})};
 }
}
