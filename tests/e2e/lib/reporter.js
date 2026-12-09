'use strict';

const fs = require('fs');
const path = require('path');

function formatIsoRunId(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-').replace(/Z$/, 'Z');
}

function buildMarkdownReport(report) {
  const lines = [];
  lines.push(`# CampusCircle E2E Verification Report`);
  lines.push('');
  lines.push(`- **Run ID**: \`${report.runId}\``);
  lines.push(`- **Mode**: \`${report.mode}\``);
  lines.push(
    `- **Browser**: \`${report.browser.id}\` (${report.browser.version}) — \`${report.browser.executablePath}\``
  );
  lines.push(
    `- **Filters**: tier=\`${report.filters.tier}\`, style=\`${report.filters.style}\`, mode=\`${report.filters.mode}\`, viewport=\`${report.filters.viewport || 'both'}\``
  );
  lines.push(
    `- **Summary**: **${report.summary.passed}/${report.summary.total} passed**, **${report.summary.failed} failed** (${report.summary.durationMs} ms)`
  );
  lines.push('');

  if (Array.isArray(report.negativeProbes) && report.negativeProbes.length > 0) {
    lines.push('## Negative Probe Verification (`--self-test`)');
    lines.push('');
    lines.push('| Probe ID | Expected Signal | Detected | Status | Details |');
    lines.push('|---|---|---|---|---|');
    for (const p of report.negativeProbes) {
      lines.push(
        `| \`${p.id}\` | ${p.expectedSignal} | ${p.detected ? 'Yes' : 'No'} | **${p.status.toUpperCase()}** | ${String(p.details || '').replace(/\|/g, '\\|')} |`
      );
    }
    lines.push('');
  }

  lines.push('## Check Results Matrix');
  lines.push('');
  lines.push('| ID | Tier | Style | Delivery | Viewport | Status | Duration (ms) | Console/Page Err | BrokenImg/ZeroMedia | Overflow | Overlaps |');
  lines.push('|---|---|---|---|---|---|---:|---:|---:|:---:|---:|');
  for (const c of report.checks) {
    const a = c.audit || {};
    const errCount = (a.consoleErrorCount || 0) + (a.pageErrorCount || 0) + (a.localRequestFailCount || 0) + (a.localBadResponseCount || 0);
    const mediaCount = (a.brokenImageCount || 0) + (a.zeroMediaCount || 0);
    const ov = a.overflow && a.overflow.hasOverflow ? 'YES' : 'NO';
    lines.push(
      `| \`${c.id}\` | ${c.tier} | ${c.style} | ${c.deliveryMode} | ${c.viewport} | **${c.status.toUpperCase()}** | ${c.durationMs} | ${errCount} | ${mediaCount} | ${ov} | ${a.overlapCount || 0} |`
    );
  }
  lines.push('');

  const failures = report.checks.filter((c) => c.status !== 'passed');
  if (failures.length > 0) {
    lines.push('## Failure Diagnostics');
    lines.push('');
    for (const f of failures) {
      lines.push(`### \`${f.id}\` (${f.style} / ${f.deliveryMode} / ${f.viewport})`);
      for (const e of f.errors || []) {
        lines.push(`- ${e}`);
      }
      lines.push('');
    }
  }

  const screenshots = report.checks
    .filter((c) => c.screenshotPath)
    .map((c) => `- \`${c.id}\`: \`${c.screenshotPath}\``);
  if (screenshots.length > 0) {
    lines.push('## Screenshots Index');
    lines.push('');
    lines.push(...screenshots);
    lines.push('');
  }

  return lines.join('\n');
}

function writeReports(reportDir, report) {
  fs.mkdirSync(reportDir, { recursive: true });
  const jsonPath = path.join(reportDir, 'e2e-report.json');
  const mdPath = path.join(reportDir, 'e2e-report.md');

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(mdPath, buildMarkdownReport(report), 'utf8');

  return { jsonPath, mdPath };
}

module.exports = {
  formatIsoRunId,
  buildMarkdownReport,
  writeReports,
};
