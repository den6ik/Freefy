const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

// В tar-архиве npm исходники с LF, а Git на Windows может выдать патч с CRLF.
const input = readFileSync('patches/expo-audio-58.0.12.patch', 'utf8').replaceAll('\r\n', '\n');
const apply = (...args) => spawnSync('git', ['apply', ...args, '-'], { input, encoding: 'utf8' });
if (apply('--reverse', '--check').status !== 0) {
  const result = apply();
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr);
}
