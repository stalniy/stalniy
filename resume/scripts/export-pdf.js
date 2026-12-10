import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const env = { ...process.env };

if (!env.PUPPETEER_EXECUTABLE_PATH && process.platform === 'darwin') {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(chrome)) env.PUPPETEER_EXECUTABLE_PATH = chrome;
}

const result = spawnSync('resume', [
  'export', 'resume.pdf', '--resume', 'resume.json', '--theme', './jsonresume-theme'
], { env, stdio: 'inherit' });

if (result.error) {
  console.error(result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
