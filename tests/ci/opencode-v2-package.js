'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Evaluate from the install prefix so the checkout cannot satisfy the import.
const probe = `
  import assert from 'node:assert/strict';
  import { mkdirSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
  import { resolve, sep } from 'node:path';
  import { fileURLToPath } from 'node:url';

  const root = resolve('node_modules/ecc-universal');
  assert.equal(realpathSync(root), root);
  const entry = fileURLToPath(import.meta.resolve('ecc-universal'));
  assert.ok(realpathSync(entry).startsWith(root + sep));
  const { default: definition } = await import('ecc-universal');
  const location = { directory: resolve('../project'), workspaceID: 'fixture' };
  mkdirSync(location.directory);
  const manifest = resolve(location.directory, 'package.json');
  writeFileSync(manifest, JSON.stringify({ dependencies: { fixture: '1.0.0' } }));

  async function exercise(tools, hooks, reads, emit) {
    const call = { sessionID: 'A', agent: 'build', messageID: 'msg', id: 'call', signal: new AbortController().signal };
    const report = JSON.parse((await tools.get('dependency-analyzer').execute({}, call)).content);
    assert.equal(report.success, true);
    assert.deepEqual(report.dependencies.map(dep => dep.name), ['fixture']);
    assert.deepEqual(reads, [['read', [manifest]]]);
    const changes = async sessionID => JSON.parse((await tools.get('changed-files')
      .execute({ format: 'json' }, { ...call, sessionID })).content);

    const write = { tool: 'write', id: 'write', sessionID: 'A', input: { path: 'sample.txt' } };
    await hooks.get('execute.before')(write);
    const after = hooks.get('execute.after');
    await after({ ...write, status: 'completed' });
    await after({ ...write, tool: 'edit', id: 'failed', input: { path: 'failed.txt' }, status: 'error' });
    await after({ tool: 'patch', id: 'patch', sessionID: 'A', input: {}, status: 'completed',
      result: { metadata: { files: [
        { file: 'sample.txt', status: 'modified' }, { file: 'second.txt', status: 'added' }
      ] } } });
    assert.equal((await changes('B')).changed, false);
    await emit('B');
    assert.deepEqual((await changes('A')).files, [
      { path: 'sample.txt', changeType: 'added' }, { path: 'second.txt', changeType: 'added' }
    ]);
    await emit('A');
    assert.equal((await changes('A')).changed, false);
  }

  async function check(plugin) {
    assert.equal(typeof plugin, 'object');
    assert.equal(plugin.id, 'ecc-hooks');
    assert.equal(typeof plugin.setup, 'function');
    const tools = new Map();
    const hooks = new Map();
    const reads = [];
    let emit, subscription;
    const cleanup = await plugin.setup({
      location,
      permission: { async assert({ action, resources }) { reads.push([action, resources]); } },
      event: {
        async *subscribe({ signal }) {
          subscription = signal;
          while (!signal.aborted) {
            const { sessionID, done } = await new Promise(send => {
              emit = sessionID => new Promise(done => send({ sessionID, done }));
            });
            yield { type: 'session.deleted', location, data: { sessionID } };
            done();
          }
        }
      },
      tool: {
        async hook(kind, fn) {
          assert.ok(!hooks.has(kind));
          hooks.set(kind, fn);
          return { dispose: () => hooks.delete(kind) };
        },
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
      await exercise(tools, hooks, reads, sessionID => emit(sessionID));
    } finally {
      await cleanup();
    }
    assert.equal(subscription.aborted, true);
    assert.equal(hooks.size, 0);
  }

  await assert.rejects(check({ ...definition, id: 'ecc-hooks-entry' }), { code: 'ERR_ASSERTION' });
  const broken = new Error('executor failed');
  await assert.rejects(check({
    id: 'ecc-hooks',
    async setup(ctx) {
      await ctx.tool.transform(editor => {
        for (const name of ['changed-files', 'dependency-analyzer']) {
          editor.add({ name, execute() { throw broken; } });
        }
      });
      return () => {};
    }
  }), error => error === broken);
  await check(definition);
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
      ECC_HOOK_PROFILE: 'minimal',
      npm_config_prefer_offline: String(process.env.npm_config_prefer_offline === 'true'),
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
