// Dynamic layer over app.json. Adds a build id (git commit + build date) so bug reports
// can tell builds apart: every build is versionName 1.0.0 / versionCode 1 until 7.5.
// Evaluated when the app is built (expo run / prebuild / EAS), not on the phone.
const { execSync } = require('node:child_process');

function git(args) {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

function buildId() {
  const hash = git('rev-parse --short HEAD');
  if (!hash) return 'unknown';
  // Uncommitted changes mean the hash alone doesn't describe what was built.
  const dirty = git('status --porcelain --untracked-files=no') ? '+dirty' : '';
  const date = new Date().toISOString().slice(0, 10);
  return `${hash}${dirty} ${date}`;
}

module.exports = ({ config }) => ({
  ...config,
  extra: { ...config.extra, buildId: buildId() },
});
