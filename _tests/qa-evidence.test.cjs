'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {prIdentity,decide,context}=require('./qa-evidence.cjs');
const commit='a'.repeat(40),base='b'.repeat(40),head='c'.repeat(40),tree='d'.repeat(40);
const ctx={commit,base,tree},repo={full_name:'BrightwellStudio/Website'},now=Date.parse('2027-01-02T05:42:45Z');
function fixture(){
  const pr={number:31,state:'closed',merge_commit_sha:commit,merged_at:'2027-01-02T05:42:40Z',
    head:{sha:head,repo},base:{sha:base,ref:'main',repo}};
  const ok={status:'completed',conclusion:'success'};
  const run={...ok,id:70,run_attempt:1,path:'.github/workflows/website-browser-qa.yml',event:'pull_request',
    repository:repo,head_repository:repo,head_sha:head,created_at:'2027-01-02T05:31:48Z',
    updated_at:'2027-01-02T05:42:00Z',display_title:'Website QA · pull_request · 31 · '+base};
  const job={...ok,name:'Mock signup and responsive website checks',head_sha:head,run_id:70,
    steps:['Check out repository','Confirm PR tree identity','Run full parallel QA'].map(name=>({...ok,name}))};
  const state={prs:[pr],source:{sha:head,tree:{sha:tree}},runs:{workflow_runs:[run]},jobs:{total_count:1,jobs:[job]}};
  const read=async path=>({
    ['/commits/'+commit+'/pulls']:state.prs,
    ['/git/commits/'+head]:state.source,
    ['/actions/workflows/website-browser-qa.yml/runs?event=pull_request&head_sha='+head+'&per_page=5']:state.runs,
    '/actions/runs/70/attempts/1/jobs':state.jobs
  })[path];
  return {state,pr,run,job,read};
}
test('only the exact PR test checkout can earn evidence',()=>{
  const env={GITHUB_SHA:commit,PR_HEAD:head,PR_BASE:base};
  const refs={HEAD:commit,'HEAD^1':base,'HEAD^2':head,'HEAD^{tree}':tree,'HEAD^2^{tree}':tree};
  assert.ok(prIdentity(env,key=>refs[key]));
  for(const name in refs)assert.equal(prIdentity(env,key=>key===name?'0'.repeat(40):refs[key]),false);
});
test('manual runs, PRs and retries cannot reuse',()=>{
  for(const event of ['pull_request','workflow_dispatch','push'])
    assert.equal(context({GITHUB_EVENT_NAME:event,GITHUB_REPOSITORY:repo.full_name,GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'2'}),null);
});
test('one recent successful same-repository PR run on identical content qualifies',async()=>{
  assert.equal(await decide(ctx,fixture().read,now),70);
});
test('failed, ambiguous, stale or missing evidence forces full QA',async()=>{
  for(const change of [
    f=>f.state.prs.push(f.pr),f=>f.pr.head.repo=null,f=>f.pr.base.sha=commit,f=>f.pr.merge_commit_sha=head,
    f=>f.state.source.tree.sha=commit,f=>f.run.event='push',f=>f.run.display_title='spoof',
    f=>f.run.path='other.yml',f=>f.run.run_attempt=2,f=>f.run.head_repository=null,
    f=>f.run.head_sha=base,f=>f.run.created_at='2026-12-31T00:00:00Z',f=>f.run.updated_at='invalid',
    f=>f.run.conclusion='failure',f=>f.state.runs.workflow_runs=[],f=>f.job.conclusion='cancelled',
    f=>f.job.steps.pop(),f=>f.job.steps[1].conclusion='skipped',f=>f.job.steps[2].conclusion='failure',
    f=>f.job.steps.push(f.job.steps[0]),f=>f.state.jobs.total_count=2
  ]){
    const f=fixture();change(f);
    assert.equal(await decide(ctx,f.read,now),null,String(change));
  }
  assert.equal(await decide(ctx,async()=>{throw Error('API unavailable')},now),null);
});
