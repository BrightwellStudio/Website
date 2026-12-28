// Verify the exact Pages build without unpacking repository-controlled files to disk.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const limit = 64 * 1024 * 1024;

function verifyFiles(tar) {
  const files = execFileSync('git', ['ls-files', '-z', '*.html', 'assets/', 'images/', 'robots.txt', 'sitemap.xml'],
    {encoding:'utf8'}).split('\0').filter(Boolean);
  assert.ok(files.includes('index.html') && files.includes('sitemap.xml') && files.includes('robots.txt'));
  for (const file of files) {
    const actual = execFileSync('tar', ['-xOf', '-', './' + file], {input:tar, maxBuffer:limit});
    assert.ok(actual.equals(readFileSync(file)), 'Pages build differs from tested source for ' + file);
  }
  console.log('PASS: Pages build matches all', files.length, 'checked HTML, asset, image, robots and sitemap files');
}

function verifyArtifact(status, sha) {
  const match = /^https:\/\/github\.com\/BrightwellStudio\/Website\/actions\/runs\/(\d+)\/job\/\d+$/.exec(status.log_url);
  assert.ok(match, 'Expected a Pages build run for this repository');
  const api = path => execFileSync('gh', ['api', 'repos/BrightwellStudio/Website/actions/' + path],
    {maxBuffer:limit, timeout:45000});
  const { artifacts } = JSON.parse(api('runs/' + match[1] + '/artifacts?name=github-pages'));
  assert.equal(artifacts.length, 1, 'Expected one Pages build archive');
  const a = artifacts[0];
  assert.ok(a.name === 'github-pages' && a.expired === false && Number.isSafeInteger(a.id));
  assert.equal(String(a.workflow_run.id), match[1]);
  assert.equal(a.workflow_run.head_branch, 'main');
  assert.equal(a.workflow_run.head_sha, sha);
  const archive = api('artifacts/' + a.id + '/zip');
  assert.equal('sha256:' + createHash('sha256').update(archive).digest('hex'), a.digest, 'Pages archive digest');
  // unzip requires a seekable file. Only save the validated ZIP in the runner's temporary directory.
  const zip = require('node:path').join(process.env.RUNNER_TEMP, 'website-' + a.id + '.zip');
  require('node:fs').writeFileSync(zip, archive, {flag:'wx', mode:0o600});
  verifyFiles(execFileSync('unzip', ['-p', zip, 'artifact.tar'], {maxBuffer:limit}));
}

module.exports = { verifyFiles, verifyArtifact };
