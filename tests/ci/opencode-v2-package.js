'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Evaluate from the install prefix so the checkout cannot satisfy the import.
const probe = `
  import assert from 'node:assert/strict';
  import { realpathSync, writeSync } from 'node:fs';
  import { resolve, sep } from 'node:path';
  import { fileURLToPath } from 'node:url';

  const root = resolve('node_modules/ecc-universal');
  assert.equal(realpathSync(root), root);
  const entry = fileURLToPath(import.meta.resolve('ecc-universal'));
  assert.ok(realpathSync(entry).startsWith(root + sep));
  const { default: definition } = await import('ecc-universal');
  assert.equal(typeof definition, 'object');
  assert.equal(definition.id, 'ecc-hooks');
  assert.equal(typeof definition.setup, 'function');

  const tools = new Map();
  const cleanup = await definition.setup({
    location: { directory: process.cwd() },
    tool: {
      async transform(register) {
        await register({ add(tool) {
          assert.ok(!tools.has(tool.name));
          tools.set(tool.name, tool);
        } });
        return { dispose() {} };
      }
    }
  });
  try {
    assert.deepEqual([...tools.keys()].sort(), ['changed-files', 'dependency-analyzer']);
    for (const tool of tools.values()) assert.equal(typeof tool.execute, 'function');
  } finally {
    await cleanup();
  }
  writeSync(3, 'ok');
`;

function verify(archive) {
  if (!archive || !path.isAbsolute(archive) || !archive.endsWith('.tgz') || !fs.statSync(archive).isFile()) {
    throw new Error('Invalid archive');
  }
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-v2-'));
  try {
    const cwd = path.join(home, 'prefix');
    fs.mkdirSync(cwd);
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      TMPDIR: home,
      XDG_CONFIG_HOME: path.join(home, 'config'),
      XDG_CACHE_HOME: path.join(home, 'cache'),
      XDG_DATA_HOME: path.join(home, 'data'),
      XDG_STATE_HOME: path.join(home, 'state'),
      OPENCODE_CONFIG_DIR: path.join(home, 'opencode'),
      ECC_AGENT_DATA_HOME: path.join(home, 'ecc'),
    };
    const install = spawnSync('npm', ['install', '--prefix', cwd, '--ignore-scripts', '--omit=dev',
      '--no-audit', '--no-fund', archive], { cwd, env, stdio: 'ignore' });
    if (install.status !== 0) return 'install FAIL';

    // Keep npm and plugin logs private; require a completion signal after teardown.
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', probe], {
      cwd, env, encoding: 'utf8', stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
    });
    if (result.status !== 0 || result.output[3] !== 'ok') return 'probe FAIL';
    return 'PASS';
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

try {
  const status = verify(process.argv[2]);
  if (status === 'PASS') {
    console.log('ecc-hooks changed-files dependency-analyzer: PASS');
  } else {
    console.error(`ecc-hooks: ${status}`);
    process.exitCode = 1;
  }
} catch {
  console.error('ecc-hooks: FAIL');
  process.exitCode = 1;
}
