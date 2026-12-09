'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_PW_CORE_PATH =
  'C:/Users/emm/AppData/Roaming/npm/node_modules/@playwright/mcp/node_modules/playwright-core';

const MOBILE_VIEWPORT = {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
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
    const edgePaths = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    for (const edgePath of edgePaths) {
      if (fs.existsSync(edgePath)) {
        candidates.push({
          id: 'msedge',
          options: { executablePath: edgePath, headless: true },
        });
      }
    }
    candidates.push({
      id: 'msedge-channel',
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

async function launchBrowser(browserMode = 'auto', launchOptions = {}) {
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
      const mergedArgs = [
        ...(Array.isArray(candidate.options.args) ? candidate.options.args : []),
        ...(Array.isArray(launchOptions.args) ? launchOptions.args : []),
      ];
      const opts = {
        ...candidate.options,
        ...launchOptions,
        headless: launchOptions.headless !== undefined ? launchOptions.headless : true,
      };
      if (mergedArgs.length > 0) {
        opts.args = mergedArgs;
      }
      const browser = await chromium.launch(opts);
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

async function createMobileContext(browser, overrides = {}) {
  const options = {
    viewport: {
      width: MOBILE_VIEWPORT.width,
      height: MOBILE_VIEWPORT.height,
      ...(overrides.viewport || {}),
    },
    deviceScaleFactor:
      overrides.deviceScaleFactor !== undefined
        ? overrides.deviceScaleFactor
        : MOBILE_VIEWPORT.deviceScaleFactor,
    isMobile: overrides.isMobile !== undefined ? overrides.isMobile : MOBILE_VIEWPORT.isMobile,
    hasTouch: overrides.hasTouch !== undefined ? overrides.hasTouch : MOBILE_VIEWPORT.hasTouch,
    locale: overrides.locale || MOBILE_VIEWPORT.locale,
    ...overrides,
  };
  if (overrides.viewport) {
    options.viewport = {
      width: MOBILE_VIEWPORT.width,
      height: MOBILE_VIEWPORT.height,
      ...overrides.viewport,
    };
  }
  return browser.newContext(options);
}

function shouldIgnoreUrl(url, ignoreUrlPrefix) {
  if (!Array.isArray(ignoreUrlPrefix) || ignoreUrlPrefix.length === 0) return false;
  return ignoreUrlPrefix.some((prefix) => prefix && url.startsWith(prefix));
}

async function openVisualPage(browser, { contextOptions = {}, ignoreUrlPrefix = [] } = {}) {
  const context = await createMobileContext(browser, contextOptions);
  const page = await context.newPage();

  const logs = {
    consoleErrors: [],
    consoleWarnings: [],
    pageErrors: [],
    requestFailed: [],
    badResponses: [],
  };

  const onConsole = (msg) => {
    const t = msg.type();
    if (t === 'error') {
      logs.consoleErrors.push(msg.text());
    } else if (t === 'warning') {
      logs.consoleWarnings.push(msg.text());
    }
  };

  const onPageError = (err) => {
    logs.pageErrors.push(err && err.message ? err.message : String(err));
  };

  const onRequestFailed = (req) => {
    const url = req.url();
    if (shouldIgnoreUrl(url, ignoreUrlPrefix)) return;
    const failure = req.failure();
    logs.requestFailed.push({
      url,
      resourceType: req.resourceType(),
      errorText: failure ? failure.errorText : 'unknown',
    });
  };

  const onResponse = (res) => {
    const url = res.url();
    if (shouldIgnoreUrl(url, ignoreUrlPrefix)) return;
    if (res.status() >= 400) {
      logs.badResponses.push({
        url,
        status: res.status(),
        statusText: res.statusText(),
      });
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  return {
    context,
    page,
    getLogs() {
      return {
        consoleErrors: [...logs.consoleErrors],
        consoleWarnings: [...logs.consoleWarnings],
        pageErrors: [...logs.pageErrors],
        requestFailed: [...logs.requestFailed],
        badResponses: [...logs.badResponses],
      };
    },
    resetLogs() {
      logs.consoleErrors.length = 0;
      logs.consoleWarnings.length = 0;
      logs.pageErrors.length = 0;
      logs.requestFailed.length = 0;
      logs.badResponses.length = 0;
    },
    async captureScreenshot(outPath, { fullPage = false } = {}) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      await page.screenshot({ path: outPath, fullPage });
      return outPath;
    },
    async close() {
      try {
        page.off('console', onConsole);
        page.off('pageerror', onPageError);
        page.off('requestfailed', onRequestFailed);
        page.off('response', onResponse);
      } finally {
        await page.close().catch(() => {});
        await context.close().catch(() => {});
      }
    },
  };
}

async function withBrowser(fn, { browserMode = 'auto', launchOptions = {} } = {}) {
  const { browser, meta } = await launchBrowser(browserMode, launchOptions);
  try {
    return await fn(browser, meta);
  } finally {
    await browser.close().catch(() => {});
  }
}

module.exports = {
  DEFAULT_PW_CORE_PATH,
  MOBILE_VIEWPORT,
  loadPlaywrightCore,
  getMsPlaywrightRoot,
  getBrowserCandidates,
  launchBrowser,
  createMobileContext,
  openVisualPage,
  withBrowser,
};
