'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const {
  VIEWPORTS,
  launchBrowser,
  createFreshContext,
  clearBrowserStorageSafely,
} = require('./lib/browser');
const { startStaticServer } = require('./lib/static-server');
const {
  attachPageAuditor,
  runFullAudit,
  captureScreenshot,
} = require('./lib/auditor');
const { createTempAssets } = require('./lib/temp-assets');
const { formatIsoRunId, writeReports } = require('./lib/reporter');

const { getTier1Cases } = require('./tiers/tier1-features');
const { getTier2Cases } = require('./tiers/tier2-boundaries');
const { getTier3Cases } = require('./tiers/tier3-pairwise');
const { getTier4Cases } = require('./tiers/tier4-scenarios');
const { runSelfTest } = require('./self-test');

const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');
const WEB_DEMO_ROOT = path.join(WORKSPACE_ROOT, '前端演示');
const PROTOTYPES_ROOT = path.join(WORKSPACE_ROOT, 'prototypes');

const STYLE_TARGETS = {
  portal: {
    key: 'portal',
    scope: 'portal',
    rootDir: PROTOTYPES_ROOT,
    relPath: 'index.html',
    absPath: path.join(PROTOTYPES_ROOT, 'index.html'),
  },
  style1: {
    key: 'style1',
    scope: 'style',
    rootDir: PROTOTYPES_ROOT,
    relPath: 'style1-minimal-card/index.html',
    absPath: path.join(PROTOTYPES_ROOT, 'style1-minimal-card', 'index.html'),
  },
  style2: {
    key: 'style2',
    scope: 'style',
    rootDir: WEB_DEMO_ROOT,
    relPath: 'app/index.html',
    absPath: path.join(WEB_DEMO_ROOT, 'app', 'index.html'),
  },
  style3: {
    key: 'style3',
    scope: 'style',
    rootDir: PROTOTYPES_ROOT,
    relPath: 'style3-bento-modular/index.html',
    absPath: path.join(PROTOTYPES_ROOT, 'style3-bento-modular', 'index.html'),
  },
};

function parseArgs(argv) {
  const opts = {
    tier: 'all',
    style: '2',
    mode: 'both',
    viewport: 'both',
    browser: 'auto',
    selfTest: false,
    listCases: false,
    reportDir: null,
    screenshotsDir: null,
  };

  for (const arg of argv) {
    if (arg === '--self-test') {
      opts.selfTest = true;
    } else if (arg === '--list-cases') {
      opts.listCases = true;
    } else if (arg.startsWith('--tier=')) {
      opts.tier = arg.slice('--tier='.length).trim().toLowerCase();
    } else if (arg.startsWith('--style=')) {
      opts.style = arg.slice('--style='.length).trim().toLowerCase();
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice('--mode='.length).trim().toLowerCase();
    } else if (arg.startsWith('--viewport=')) {
      opts.viewport = arg.slice('--viewport='.length).trim().toLowerCase();
    } else if (arg.startsWith('--browser=')) {
      opts.browser = arg.slice('--browser='.length).trim().toLowerCase();
    } else if (arg.startsWith('--report-dir=')) {
      opts.reportDir = path.resolve(arg.slice('--report-dir='.length));
    } else if (arg.startsWith('--screenshots-dir=')) {
      opts.screenshotsDir = path.resolve(arg.slice('--screenshots-dir='.length));
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  if (!['1', '2', '3', '4', 'all'].includes(opts.tier)) {
    throw new Error(`Invalid --tier=${opts.tier} (expected 1|2|3|4|all)`);
  }
  if (!['1', '2', '3', 'style1', 'style2', 'style3', 'portal', 'all'].includes(opts.style)) {
    throw new Error(`Invalid --style=${opts.style} (expected 1|2|3|portal|all)`);
  }
  if (!['file', 'http', 'both'].includes(opts.mode)) {
    throw new Error(`Invalid --mode=${opts.mode} (expected file|http|both)`);
  }
  if (!['desktop', 'mobile', 'both'].includes(opts.viewport)) {
    throw new Error(`Invalid --viewport=${opts.viewport} (expected desktop|mobile|both)`);
  }

  return opts;
}

function printUsage() {
  console.log(
    [
      'CampusCircle (校园圈) E2E Test Suite',
      'Usage: node tests/e2e/run-e2e.js [options]',
      '',
      'Options:',
      '  --tier=1|2|3|4|all           Filter test tier (default: all)',
      '  --style=1|2|3|portal|all     Filter web/prototype target (default: 2)',
      '  --mode=file|http|both        Delivery mode (default: both)',
      '  --viewport=desktop|mobile|both  Viewport mode (default: both)',
      '  --browser=auto|headless-shell|chromium|msedge',
      '  --report-dir=<dir>              Report output dir (default: tests/e2e/reports)',
      '  --screenshots-dir=<dir>         Screenshots dir (default: tests/e2e/screenshots)',
      '  --list-cases                    List all 200 registered test IDs & counts',
      '  --self-test                     Run isolated positive + 7 negative probes in OS temp dir',
    ].join('\n')
  );
}

function getAllRegisteredCases() {
  return [
    ...getTier1Cases(),
    ...getTier2Cases(),
    ...getTier3Cases(),
    ...getTier4Cases(),
  ];
}

function resolveSelectedStyles(styleFlag) {
  if (styleFlag === 'all') return ['portal', 'style1', 'style2', 'style3'];
  if (styleFlag === 'portal') return ['portal'];
  if (styleFlag === '1' || styleFlag === 'style1') return ['style1'];
  if (styleFlag === '2' || styleFlag === 'style2') return ['style2'];
  if (styleFlag === '3' || styleFlag === 'style3') return ['style3'];
  return [];
}

function resolveSelectedModes(modeFlag) {
  return modeFlag === 'both' ? ['file', 'http'] : [modeFlag];
}

function resolveSelectedViewports(vpFlag) {
  return vpFlag === 'both' ? [VIEWPORTS.desktop, VIEWPORTS.mobile] : [VIEWPORTS[vpFlag]];
}

function filterCasesByTier(allCases, tierFlag) {
  if (tierFlag === 'all') return allCases;
  const t = parseInt(tierFlag, 10);
  return allCases.filter((c) => c.tier === t);
}

function printCaseRegistry(allCases) {
  const byTier = { 1: [], 2: [], 3: [], 4: [] };
  for (const c of allCases) {
    byTier[c.tier].push(c);
  }
  console.log(`Total registered E2E test cases: ${allCases.length}`);
  console.log(`  Tier 1 (Features):   ${byTier[1].length}`);
  console.log(`  Tier 2 (Boundaries): ${byTier[2].length}`);
  console.log(`  Tier 3 (Pairwise):   ${byTier[3].length}`);
  console.log(`  Tier 4 (Scenarios):  ${byTier[4].length}`);
  console.log('');
  for (const tierNum of [1, 2, 3, 4]) {
    console.log(`=== Tier ${tierNum} (${byTier[tierNum].length}) ===`);
    for (const c of byTier[tierNum]) {
      console.log(`  ${c.id} [${c.scope}/${c.feature}] ${c.title}`);
    }
  }
}

async function runNormalSuite(opts, allCases) {
  const startAll = Date.now();
  const requestedStyles = resolveSelectedStyles(opts.style);
  const selectedModes = resolveSelectedModes(opts.mode);
  const selectedViewports = resolveSelectedViewports(opts.viewport);
  const selectedCases = filterCasesByTier(allCases, opts.tier);

  let selectedStyles = requestedStyles;
  if (opts.style === 'all') {
    const existing = [];
    const skipped = [];
    for (const sKey of requestedStyles) {
      const t = STYLE_TARGETS[sKey];
      if (fs.existsSync(t.absPath)) {
        existing.push(sKey);
      } else {
        skipped.push(`${sKey} (${t.absPath})`);
      }
    }
    if (skipped.length > 0) {
      console.log(`[run-e2e] Skipping removed/absent legacy target(s): ${skipped.join(', ')}`);
    }
    selectedStyles = existing;
    if (selectedStyles.length === 0) {
      console.error(
        `ERROR: No target entry files found on disk (checked: ${requestedStyles
          .map((s) => STYLE_TARGETS[s].absPath)
          .join(', ')}).`
      );
      process.exitCode = 1;
      return;
    }
  } else {
    // Verify explicitly requested target entry files exist before launching browser
    const missingEntries = [];
    for (const sKey of selectedStyles) {
      const t = STYLE_TARGETS[sKey];
      if (!fs.existsSync(t.absPath)) {
        missingEntries.push(t.absPath);
      }
    }
    if (missingEntries.length > 0) {
      console.error(
        `ERROR: Missing required target entry file(s):\n  - ${missingEntries.join('\n  - ')}\n` +
          `Expected style2 at ${STYLE_TARGETS.style2.absPath} or run with --self-test to verify the E2E harness.`
      );
      process.exitCode = 1;
      return;
    }
  }

  const distinctRoots = Array.from(new Set(selectedStyles.map((s) => STYLE_TARGETS[s].rootDir)));
  const serverRoot = distinctRoots.length === 1 ? distinctRoots[0] : WORKSPACE_ROOT;

  const reportDir = opts.reportDir || path.join(__dirname, 'reports');
  const screenshotsDir = opts.screenshotsDir || path.join(__dirname, 'screenshots');

  let server = null;
  let browserBundle = null;
  const assets = createTempAssets();

  try {
    if (selectedModes.includes('http')) {
      server = await startStaticServer(serverRoot);
    }
    browserBundle = await launchBrowser(opts.browser);
    const { browser, meta: browserMeta } = browserBundle;

    const checks = [];

    for (const sKey of selectedStyles) {
      const target = STYLE_TARGETS[sKey];
      const matchingCases = selectedCases.filter((c) => c.scope === target.scope);
      if (matchingCases.length === 0) continue;

      const httpRelUrlPath = path
        .relative(serverRoot, target.absPath)
        .split(path.sep)
        .map(encodeURIComponent)
        .join('/');

      for (const deliveryMode of selectedModes) {
        const targetUrl =
          deliveryMode === 'http'
            ? `${server.origin}/${httpRelUrlPath}`
            : pathToFileURL(target.absPath).href;
        const httpOrigin = deliveryMode === 'http' ? server.origin : null;

        for (const vp of selectedViewports) {
          const vpCases = matchingCases.filter(
            (c) => !c.viewportPreference || c.viewportPreference === vp.key
          );
          if (vpCases.length === 0) continue;

          // Fresh BrowserContext per (style, deliveryMode, viewport) prevents file:// localStorage bleed
          const { context } = await createFreshContext(browser, vp.key);
          const page = await context.newPage();
          const auditor = attachPageAuditor(page, { httpOrigin });
          let capturedBaselineShot = false;

          try {
            const resetToCleanHome = async () => {
              auditor.reset();
              await page.goto(targetUrl, { waitUntil: 'load' });
              await clearBrowserStorageSafely(page);
              auditor.reset();
              await page.reload({ waitUntil: 'load' });
              await page
                .locator('article, [role="article"], main, h1')
                .first()
                .waitFor({ state: 'visible', timeout: 5000 })
                .catch(() => {});
            };

            // Initial baseline screenshot
            await resetToCleanHome();
            const baselineShot = path.join(
              screenshotsDir,
              `${sKey}-${deliveryMode}-${vp.key}.png`
            );
            await captureScreenshot(page, baselineShot);
            capturedBaselineShot = true;

            for (const tc of vpCases) {
              const checkId = `${tc.id}.${sKey}.${deliveryMode}.${vp.key}`;
              const t0 = Date.now();
              const errors = [];
              let auditSummary = null;

              try {
                await tc.run({
                  browser,
                  page,
                  url: targetUrl,
                  targetRoot: target.rootDir,
                  style: sKey,
                  deliveryMode,
                  viewport: vp,
                  auditor,
                  assets,
                  httpOrigin,
                  screenshotsDir,
                  resetToCleanHome,
                });

                const postAudit = await runFullAudit(page, auditor, {
                  expectedViewportWidth: vp.viewport.width,
                });
                auditSummary = postAudit.summary;
                if (!postAudit.passed) {
                  errors.push(...postAudit.failures);
                }
              } catch (err) {
                errors.push(err && err.stack ? err.message : String(err));
                try {
                  const snap = await runFullAudit(page, auditor, {
                    expectedViewportWidth: vp.viewport.width,
                  });
                  auditSummary = snap.summary;
                } catch {
                  // Ignore secondary audit failure
                }
              }

              checks.push({
                id: checkId,
                caseId: tc.id,
                tier: tc.tier,
                style: sKey,
                deliveryMode,
                viewport: vp.name,
                status: errors.length === 0 ? 'passed' : 'failed',
                durationMs: Date.now() - t0,
                audit: auditSummary,
                errors,
                screenshotPath: capturedBaselineShot ? baselineShot : null,
              });
            }
          } finally {
            auditor.detach();
            await context.close();
          }
        }
      }
    }

    const passed = checks.filter((c) => c.status === 'passed').length;
    const failed = checks.length - passed;
    const report = {
      runId: formatIsoRunId(),
      mode: 'e2e',
      browser: browserMeta,
      filters: {
        tier: opts.tier,
        style: opts.style,
        mode: opts.mode,
        viewport: opts.viewport,
      },
      summary: {
        total: checks.length,
        passed,
        failed,
        durationMs: Date.now() - startAll,
      },
      checks,
    };

    const written = writeReports(reportDir, report);
    console.log(
      `E2E Run Complete: ${passed}/${checks.length} passed, ${failed} failed (${report.summary.durationMs} ms)`
    );
    console.log(`Reports: ${written.jsonPath} | ${written.mdPath}`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    assets.cleanup();
    if (browserBundle && browserBundle.browser) {
      await browserBundle.browser.close().catch(() => {});
    }
    if (server) {
      await server.close().catch(() => {});
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const allCases = getAllRegisteredCases();

  if (opts.listCases) {
    printCaseRegistry(allCases);
    return;
  }

  if (opts.selfTest) {
    const res = await runSelfTest({
      browserMode: opts.browser,
      allCases,
      reportDir: opts.reportDir,
      screenshotsDir: opts.screenshotsDir,
    });
    const s = res.report.summary;
    console.log(
      `Self-Test Complete: positive ${s.passed}/${s.total} passed, negative probes ${s.negativeDetected}/${s.negativeTotal} detected, registry=${allCases.length} cases (${s.durationMs} ms)`
    );
    if (res.reportPaths) {
      console.log(`Reports: ${res.reportPaths.jsonPath} | ${res.reportPaths.mdPath}`);
    }
    if (!res.ok) {
      console.error('Self-Test FAILED:', JSON.stringify(res.report, null, 2));
      process.exitCode = 1;
    }
    return;
  }

  await runNormalSuite(opts, allCases);
}

main().catch((err) => {
  console.error('Fatal E2E Runner Error:', err);
  process.exitCode = 1;
});
