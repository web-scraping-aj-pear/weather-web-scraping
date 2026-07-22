import { Browser, BrowserContext } from 'playwright';
import UserAgent from 'user-agents';

/**
 * Default fallback list of modern desktop User-Agent strings.
 */
const FALLBACK_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0'
];

/**
 * Returns a randomized modern desktop User-Agent string.
 */
export function getRandomUserAgent(): string {
  try {
    const userAgent = new UserAgent({ deviceCategory: 'desktop' });
    return userAgent.toString();
  } catch (error) {
    const randomIndex = Math.floor(Math.random() * FALLBACK_USER_AGENTS.length);
    return FALLBACK_USER_AGENTS[randomIndex];
  }
}

/**
 * Generates a random integer delay between minMs and maxMs.
 * @param minMs Minimum delay in milliseconds (default 2000)
 * @param maxMs Maximum delay in milliseconds (default 5000)
 */
export function getRandomDelayMs(minMs: number = 2000, maxMs: number = 5000): number {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

/**
 * Promisified sleep function that resolves after a random duration between minMs and maxMs.
 */
export async function delayRandom(minMs: number = 2000, maxMs: number = 5000): Promise<number> {
  const ms = getRandomDelayMs(minMs, maxMs);
  await new Promise((resolve) => setTimeout(resolve, ms));
  return ms;
}

/**
 * Creates an enhanced Playwright BrowserContext with anti-detection evasions:
 * - Randomized Desktop User-Agent
 * - Randomized Viewport Dimensions
 * - Thailand / English Locales & Bangkok Timezone
 * - Overridden navigator.webdriver flag
 */
export async function createStealthContext(browser: Browser): Promise<BrowserContext> {
  const userAgent = getRandomUserAgent();
  
  // Randomize viewport size slightly to avoid static fingerprinting
  const width = 1366 + Math.floor(Math.random() * 200);
  const height = 768 + Math.floor(Math.random() * 200);

  const context = await browser.newContext({
    userAgent,
    viewport: { width, height },
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    extraHTTPHeaders: {
      'Accept-Language': 'en-US,en;q=0.9,th;q=0.8',
      'Referer': 'https://www.google.com/',
      'Upgrade-Insecure-Requests': '1'
    }
  });

  // Inject anti-bot script to hide navigator.webdriver
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });
  });

  return context;
}
