import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const services = [
  { name: 'api', args: ['run', 'dev:api'] },
  { name: 'web', args: ['run', 'dev:web'] },
];

const children = services.map(({ name, args }) => {
  const child = spawn(npmCmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWindows,
  });

  const prefix = (chunk, stream) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.length > 0) {
        stream.write(`[${name}] ${line}\n`);
      }
    }
  };

  child.stdout?.on('data', (chunk) => prefix(chunk, process.stdout));
  child.stderr?.on('data', (chunk) => prefix(chunk, process.stderr));
  child.on('exit', (code) => {
    if (code !== null && code !== 0 && !shuttingDown) {
      process.stderr.write(`[${name}] exited with code ${code}\n`);
      shutdown(code);
    }
  });

  return child;
});

let shuttingDown = false;
function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed && child.pid) {
      if (isWindows) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('Starting FirstGear API (http://localhost:4000) and Web (http://localhost:5173)...');
console.log('Press Ctrl+C to stop both servers.');
