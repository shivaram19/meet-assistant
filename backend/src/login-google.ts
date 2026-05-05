/**
 * One-time manual login script for the bot's Google account.
 *
 * Usage:
 *   npx tsx src/login-google.ts
 *
 * This opens a visible browser. You log into Google manually,
 * then press ENTER in the terminal to save the session.
 *
 * The saved session is reused by the bot on future runs.
 */

import { chromium } from 'playwright';
import { createInterface } from 'readline';
import { mkdirSync } from 'fs';

const AUTH_STATE_PATH = process.env.AUTH_STATE_PATH || './auth/google-bot-state.json';

async function main() {
  console.log('==============================================');
  console.log('Google Meet Bot — Manual Login');
  console.log('==============================================');
  console.log('');
  console.log('A browser window will open.');
  console.log('1. Go to https://accounts.google.com and sign in with the bot account.');
  console.log('2. After you are fully signed in, return here and press ENTER.');
  console.log('');

  const browser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });

  const context = await browser.newContext({
    permissions: ['microphone', 'camera'],
  });

  const page = await context.newPage();
  await page.goto('https://accounts.google.com/ServiceLogin?hl=en');

  console.log('Browser opened. Please sign in now...');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  await new Promise<void>((resolve) => {
    rl.question('Press ENTER after you have signed in...', () => {
      resolve();
    });
  });
  rl.close();

  // Verify we are logged in by checking the page URL/title
  const url = page.url();
  const title = await page.title();
  console.log('Current page:', url, '-', title);

  if (url.includes('myaccount.google.com') || url.includes('google.com')) {
    // Save auth state
    mkdirSync(AUTH_STATE_PATH.replace('/google-bot-state.json', ''), { recursive: true });
    await context.storageState({ path: AUTH_STATE_PATH });
    console.log('');
    console.log('✅ Auth state saved to:', AUTH_STATE_PATH);
    console.log('The bot will use this session on future runs.');
  } else {
    console.log('');
    console.log('⚠️  You may not be fully signed in. Please try again.');
  }

  await browser.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
