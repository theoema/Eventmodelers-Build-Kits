import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempKit } from './helpers.js';

// A credentials prompt whose stdin has already ended (a background job, `< /dev/null`, CI) must
// give up instead of asking again. The paste prompt used to treat end-of-input as a blank line and
// wait for the next one, which an ended stream answers at once, so the CLI spun at full CPU forever.

const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
const credentialEnv = Object.keys(process.env).filter((k) => k.startsWith('EVENTMODELERS_'));

function initConfig(t, input) {
  const root = tempKit(t);
  const home = tempKit(t); // no ~/.eventmodelers/config.json to fall back on
  const env = { ...process.env, HOME: home, FORCE_COLOR: '0' };
  for (const k of credentialEnv) delete env[k];
  const res = spawnSync(process.execPath, [cli, 'init-config'], {
    cwd: root, input, encoding: 'utf-8', env, timeout: 15_000, killSignal: 'SIGKILL',
  });
  return { res, configPath: join(root, '.eventmodelers', 'config.json') };
}

test('init-config with an empty stdin takes the default paste choice and exits instead of spinning', (t) => {
  const { res, configPath } = initConfig(t, '');
  assert.equal(res.signal, null, 'the CLI had to be killed — it never stopped waiting for a paste');
  assert.match(res.stdout, /paste them below/);
  assert.match(res.stdout, /Couldn't make sense of that paste/);
  assert.equal(existsSync(configPath), false);
});

test('init-config with stdin that ends right after the menu choice exits instead of spinning', (t) => {
  const { res, configPath } = initConfig(t, '1\n');
  assert.equal(res.signal, null, 'the CLI had to be killed — it never stopped waiting for a paste');
  assert.match(res.stdout, /Couldn't make sense of that paste/);
  assert.equal(existsSync(configPath), false);
});

test('a paste on piped stdin is still read in full', (t) => {
  const { res } = initConfig(t, '1\n{\n  "organizationId": "org-1",\n  "boardId": "board-1",\n  "token": "tok-1"\n}\n');
  assert.equal(res.signal, null);
  assert.doesNotMatch(res.stdout, /Couldn't make sense of that paste/);
});
