'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_PW_CORE_PATH =
  'C:/Users/emm/AppData/Roaming/npm/node_modules/@playwright/mcp/node_modules/playwright-core';

const VIEWPORTS = {
  desktop: {
    key: 'desktop',
    name: 'desktop-1440x900',
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
  },
  mobile: {
    key: 'mobile',
    name: 'mobile-390x844',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
};

function loadPlaywrightCore() {
  const candidatePaths = [
    process.env.PLAYWRIGHT_CORE_PATH,
    DEFAULT_PW_CORE_PATH,
  ].filter(Boolean);

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return require(p);
    }
  }

  try {
    return require('playwright-core');
  } catch (err) {
    throw new Error(
      `Unable to load playwright-core from ${DEFAULT_PW_CORE_PATH}: ${err.message}`
    );
  }
}

function getMsPlaywrightRoot() {
  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'ms-playwright');
}

function findVersionedExecutables(prefix, relativeExePath) {
  const results = [];
  const root = getMsPlaywrightRoot();
  if (!fs.existsSync(root)) return results;

  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return results;
  }

  const matched = entries
    .filter((d) => d.isDirectory() && d.name.startsWith(prefix))
    .map((d) => {
      const revMatch = d.name.slice(prefix.length).match(/^(\d+)/);
      const rev = revMatch ? parseInt(revMatch[1], 10) : 0;
      return { name: d.name, rev };
    })
    .sort((a, b) => b.rev - a.rev);

  for (const item of matched) {
    const exe = path.join(root, item.name, relativeExePath);
    if (fs.existsSync(exe)) {
      results.push({ dirName: item.name, executablePath: exe });
    }
  }
  return results;
}

function getBrowserCandidates(browserMode = 'auto') {
  const mode = String(browserMode || 'auto').toLowerCase();
  const candidates = [];

  const addHeadlessShell = () => {
    const exact1248 = path.join(
      getMsPlaywrightRoot(),
      'chromium_headless_shell-1248',
      'chrome-headless-shell-win64',
      'chrome-headless-shell.exe'
    );
    if (fs.existsSync(exact1248)) {
      candidates.push({
        id: 'headless-shell',
        options: { executablePath: exact1248, headless: true },
      });
    }
    for (const found of findVersionedExecutables(
      'chromium_headless_shell-',
      path.join('chrome-headless-shell-win64', 'chrome-headless-shell.exe')
    )) {
      if (found.executablePath !== exact1248) {
        candidates.push({
          id: 'headless-shell',
          options: { executablePath: found.executablePath, headless: true },
        });
      }
    }
  };

  const addChromium = () => {
    const exact1248 = path.join(
      getMsPlaywrightRoot(),
      'chromium-1248',
      'chrome-win64',
      'chrome.exe'
    );
    if (fs.existsSync(exact1248)) {
      candidates.push({
        id: 'chromium',
        options: { executablePath: exact1248, headless: true },
      });
    }
    for (const found of findVersionedExecutables(
      'chromium-',
      path.join('chrome-win64', 'chrome.exe')
    )) {
      if (found.executablePath !== exact1248) {
        candidates.push({
          id: 'chromium',
          options: { executablePath: found.executablePath, headless: true },
        });
      }
    }
  };

  const addMsEdge = () => {
    candidates.push({
      id: 'msedge',
      options: { channel: 'msedge', headless: true },
    });
  };

  if (mode === 'headless-shell') {
    addHeadlessShell();
  } else if (mode === 'chromium') {
    addChromium();
  } else if (mode === 'msedge') {
    addMsEdge();
  } else if (mode === 'auto') {
    addHeadlessShell();
    addChromium();
    addMsEdge();
  } else {
    throw new Error(
      `Unsupported --browser value "${browserMode}". Expected auto|headless-shell|chromium|msedge.`
    );
  }

  return candidates;
}

async function launchBrowser(browserMode = 'auto') {
  const { chromium } = loadPlaywrightCore();
  const candidates = getBrowserCandidates(browserMode);
  if (candidates.length === 0) {
    throw new Error(
      `No browser candidates found for mode "${browserMode}" under ${getMsPlaywrightRoot()}`
    );
  }

  const errors = [];
  for (const candidate of candidates) {
    try {
      const browser = await chromium.launch(candidate.options);
      const version = browser.version();
      return {
        browser,
        meta: {
          id: candidate.id,
          version,
          executablePath:
            candidate.options.executablePath || `channel:${candidate.options.channel}`,
        },
      };
    } catch (err) {
      errors.push(`${candidate.id}: ${err.message}`);
    }
  }

  throw new Error(
    `Failed to launch any browser (${browserMode}):\n- ${errors.join('\n- ')}`
  );
}

async function createFreshContext(browser, viewportKey = 'desktop', extraOptions = {}) {
  const vp = VIEWPORTS[viewportKey];
  if (!vp) {
    throw new Error(`Unknown viewport key "${viewportKey}"`);
  }
  const context = await browser.newContext({
    viewport: { ...vp.viewport },
    isMobile: vp.isMobile,
    hasTouch: vp.hasTouch,
    locale: 'zh-CN',
    ...extraOptions,
  });
  return { context, viewportMeta: vp };
}

async function clearBrowserStorageSafely(page) {
  await page.evaluate(() => {
    try {
      window.localStorage && window.localStorage.clear();
    } catch {
      // Ignore SecurityError when storage is restricted
    }
    try {
      window.sessionStorage && window.sessionStorage.clear();
    } catch {
      // Ignore SecurityError
    }
  });
}

module.exports = {
  DEFAULT_PW_CORE_PATH,
  VIEWPORTS,
  loadPlaywrightCore,
  getBrowserCandidates,
  launchBrowser,
  createFreshContext,
  clearBrowserStorageSafely,
};
