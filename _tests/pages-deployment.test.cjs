const { test } = require('node:test');
const assert = require('node:assert/strict');
const { published } = require('./pages-deployment.cjs');
const sha = 'a'.repeat(40);
const deployment = { sha, ref: 'main', environment: 'github-pages', id: 123,
  performed_via_github_app: { slug: 'github-pages' } };
const success = { state: 'success', environment_url: 'https://brightwell.studio/' };
function check(record, status) {
  return published(sha, async url => url.endsWith('/123/statuses?per_page=1') ? status : record);
}
test('matches the latest Pages deployment and production destination', async () => {
  assert.equal(await check(deployment, success), true);
});
test('does not accept missing, stale or unfinished releases', async () => {
  assert.equal(await check(undefined, success), false);
  assert.equal(await check({ ...deployment, sha: 'b'.repeat(40) }, success), false);
  assert.equal(await check(deployment, { state: 'in_progress' }), false);
});
test('rejects an unexpected branch, publisher, destination or unsuccessful deployment', async () => {
  await assert.rejects(check({ ...deployment, ref: 'preview' }, success), /Unexpected/);
  await assert.rejects(check({ ...deployment, performed_via_github_app: null }, success), /Unexpected/);
  await assert.rejects(check(deployment, { ...success, environment_url: 'https://example.org/' }), /destination/);
  await assert.rejects(check(deployment, { state: 'failure' }), /did not succeed/);
});
test('propagates API access errors', async () => {
  await assert.rejects(published(sha, async () => { throw new Error('HTTP 403'); }), /403/);
});

test('requires the build verifier to succeed for the deployed commit', async () => {
  const read = async url => url.includes('/statuses?') ? success : deployment;
  await assert.rejects(published(sha, read, (record, commit) => {
    assert.equal(record, success);
    assert.equal(commit, sha);
    throw new Error('Pages build differs');
  }), /build differs/);
});
