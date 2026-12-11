import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const binary = path => fileURLToPath(new URL(`../node_modules/${path}`, import.meta.url));
const run = (script, args, cwd) => spawn(process.execPath, [script, ...args], { cwd, stdio: 'inherit' });
const compiler = binary('typescript/bin/tsc');
const [status] = await once(run(compiler, ['-b', 'shared', 'backend', 'frontend']), 'exit');
if (status !== 0) process.exit(status ?? 1);
const children = [
  run(compiler, ['-b', 'shared', 'backend', '--watch', '--preserveWatchOutput']),
  spawn(process.execPath, ['--watch', '--env-file-if-exists=.env', 'dist/index.js'], { cwd: 'backend', stdio: 'inherit' }),
  run(binary('vite/bin/vite.js'), [], 'frontend'),
];
function stop(code) {
  for (const child of children) child.kill();
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
for (const child of children) child.once('exit', (code) => stop(code ?? 1));
