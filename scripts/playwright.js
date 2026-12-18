// Load Playwright through CommonJS resolution so a globally installed copy
// (NODE_PATH) works as well as a local `npm install`.
import { createRequire } from 'node:module';

export const { chromium } = createRequire(import.meta.url)('playwright');
