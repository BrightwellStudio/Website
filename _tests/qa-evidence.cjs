'use strict';
// Use GitHub's own run/job records. Never download PR files, artifacts or caches into main.
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const repo='BrightwellStudio/Website';
const workflow='.github/workflows/website-browser-qa.yml';
const main='refs/heads/main';
const sha=value=>typeof value==='string' && /^[a-f0-9]{40}$/.test(value);
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const rev=ref=>git('rev-parse','--verify',ref);
function prIdentity(env,resolve=rev){
  // actions/checkout tests the GitHub merge, not necessarily the branch tip.
  const {GITHUB_SHA:merge,PR_HEAD:head,PR_BASE:base}=env;
  return [merge,head,base].every(sha) && resolve('HEAD')===merge &&
    resolve('HEAD^1')===base && resolve('HEAD^2')===head &&
    resolve('HEAD^{tree}')===resolve('HEAD^2^{tree}');
}
function context(env){
  const commit=rev('HEAD');
  if(env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!==main||
     env.GITHUB_RUN_ATTEMPT!=='1'||commit!==env.GITHUB_SHA||!sha(env.BEFORE)||
     rev('HEAD^1')!==env.BEFORE || rev('HEAD:'+workflow)!==rev('HEAD^1:'+workflow))return null;
  return {commit,base:env.BEFORE,tree:rev('HEAD^{tree}')};
}
async function request(path){
  const response=await fetch('https://api.github.com/repos/'+repo+path,{
    redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+process.env.GH_TOKEN}
  });
  if(!response.ok)throw Error('GitHub HTTP '+response.status);
  return response.json();
}
async function evidence(ctx,read=request,now=Date.now()){
  if(!ctx||![ctx.commit,ctx.base,ctx.tree].every(sha))return null;
  const prs=await read('/commits/'+ctx.commit+'/pulls');
  if(!Array.isArray(prs)||prs.length!==1)return null;
  const [pr]=prs,head=pr.head?.sha;
  if(!sha(head)||!Number.isSafeInteger(pr.number)||pr.merge_commit_sha!==ctx.commit||
    pr.base?.ref!=='main'||pr.base.sha!==ctx.base||pr.base.repo?.full_name!==repo||
    pr.head.repo?.full_name!==repo||pr.state!=='closed'||!pr.merged_at)return null;
  const source=await read('/git/commits/'+head);
  if(source.sha!==head||source.tree?.sha!==ctx.tree)return null;
  const list=await read('/actions/workflows/website-browser-qa.yml/runs?event=pull_request&head_sha='+head+'&per_page=5');
  const run=list.workflow_runs?.[0];
  if(!Number.isSafeInteger(run?.id)||run.path!==workflow||run.event!=='pull_request'||
    run.repository?.full_name!==repo||run.head_repository?.full_name!==repo||
    run.head_sha!==head||run.status!=='completed'||run.conclusion!=='success'||run.run_attempt!==1||
    run.display_title!=='Website QA · pull_request · '+pr.number+' · '+ctx.base)return null;
  const start=Date.parse(run.created_at),finish=Date.parse(run.updated_at),merged=Date.parse(pr.merged_at);
  if(!(start>=now-24*3600000 && start<=finish && finish<=merged && merged<=now))return null;
  const jobs=await read('/actions/runs/'+run.id+'/attempts/1/jobs');
  if(jobs.total_count!==1||jobs.jobs?.length!==1)return null;
  const [job]=jobs.jobs;
  if(job.run_id!==run.id||job.head_sha!==head||job.status!=='completed'||job.conclusion!=='success'||
     job.name!=='Mock signup and responsive website checks')return null;
  for(const name of ['Check out repository','Confirm PR tree identity','Run full parallel QA']){
    const steps=job.steps.filter(s=>s.name===name);
    if(steps.length!==1||steps[0].status!=='completed'||steps[0].conclusion!=='success')return null;
  }
  return run.id;
}
async function decide(ctx,read,now){
  try{return await evidence(ctx,read,now)}catch{return null}
}
async function mainTask(){
  const env=process.env;
  let run=null,match=false;
  try{
    if(env.GITHUB_EVENT_NAME==='pull_request')match=prIdentity(env);
    else run=await decide(context(env));
  }catch{ /* A missing parent or shallow history always requires full QA. */ }
  const message=run?'Reusing the verified browser run https://github.com/'+repo+'/actions/runs/'+run:
    'Full browser QA required. No reusable evidence for this checkout.';
  console.log(message);
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY,message+'\n');
  fs.appendFileSync(env.GITHUB_OUTPUT,'reuse='+Boolean(run)+'\nmatch='+match+'\n');
}
if(require.main===module)mainTask().catch(()=>{console.error('Cannot record QA decision');process.exitCode=1});
module.exports={prIdentity,decide,context};
