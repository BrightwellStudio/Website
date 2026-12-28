// Only the GitHub API gets the read-only Actions token. Never forward it to the site.
const { setTimeout: sleep } = require('node:timers/promises');
const api = 'https://api.github.com/repos/BrightwellStudio/Website/deployments';
const site = 'https://brightwell.studio/';

async function readLatest(url) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Deployment API returned HTTP ' + response.status);
  const records = await response.json();
  if (!Array.isArray(records)) throw new Error('Invalid deployment response');
  return records[0];
}

async function published(sha, read = readLatest, verifyBuild) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected a full commit SHA');
  const deployment = await read(api + '?environment=github-pages&per_page=1');
  if (!deployment || deployment.sha !== sha) return false;
  if (deployment.ref !== 'main' || deployment.environment !== 'github-pages' ||
      deployment.performed_via_github_app?.slug !== 'github-pages' ||
      !Number.isSafeInteger(deployment.id)) throw new Error('Unexpected Pages deployment');
  const status = await read(api + '/' + deployment.id + '/statuses?per_page=1');
  if (!status || ['waiting','pending','queued','in_progress'].includes(status.state)) return false;
  if (status.state !== 'success') throw new Error('Pages deployment did not succeed');
  if (status.environment_url !== site) throw new Error('Unexpected Pages destination');
  console.log('PASS: GitHub Pages published', sha, 'to', site, 'deployment', deployment.id);
  if (verifyBuild) verifyBuild(status, sha);
  return true;
}

async function waitForPages(sha) {
  const verifyBuild = process.argv.includes('--verify-build') ? require('./pages-artifact.cjs').verifyArtifact : null;
  const deadline = Date.now() + 180000;
  do {
    if (await published(sha, readLatest, verifyBuild)) return;
    await sleep(10000);
  } while (Date.now() < deadline);
  throw new Error('Pages did not confirm this commit within three minutes');
}

module.exports = { published };
if (require.main === module) waitForPages(process.env.GITHUB_SHA).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
