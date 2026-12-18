import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const html = new URL('../resume.html', import.meta.url);
const pdf = fileURLToPath(new URL('../resume.pdf', import.meta.url));
await access(html);

const browser = await puppeteer.launch({
  ...(process.env.PUPPETEER_EXECUTABLE_PATH
    ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH }
    : { channel: 'chrome' }),
  args: process.env.RESUME_PUPPETEER_NO_SANDBOX ? ['--no-sandbox'] : []
});

try {
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(false);
  await page.emulateMediaType('print');
  await page.goto(html.href, { waitUntil: 'load' });
  await page.pdf({ path: pdf, format: 'A4', preferCSSPageSize: true, printBackground: true });
  console.log(`PDF written to ${pdf}`);
} finally {
  await browser.close();
}
