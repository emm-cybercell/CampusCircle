'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function formatAssertionMessage(customMessage, fallbackMessage) {
  return customMessage ? `${customMessage}: ${fallbackMessage}` : fallbackMessage;
}

function fail(message = 'Assertion failed') {
  throw new assert.AssertionError({
    message: String(message),
    operator: 'fail',
  });
}

function assertTrue(condition, message = 'Expected condition to be truthy') {
  if (!condition) {
    throw new assert.AssertionError({
      message: String(message),
      actual: condition,
      expected: true,
      operator: '==',
    });
  }
}

const assertOk = assertTrue;

function assertFalse(condition, message = 'Expected condition to be falsy') {
  if (condition) {
    throw new assert.AssertionError({
      message: String(message),
      actual: condition,
      expected: false,
      operator: '==',
    });
  }
}

function assertEqual(actual, expected, message) {
  assert.strictEqual(
    actual,
    expected,
    formatAssertionMessage(message, `Expected ${JSON.stringify(actual)} === ${JSON.stringify(expected)}`)
  );
}

function assertNotEqual(actual, unexpected, message) {
  assert.notStrictEqual(
    actual,
    unexpected,
    formatAssertionMessage(message, `Expected ${JSON.stringify(actual)} !== ${JSON.stringify(unexpected)}`)
  );
}

function assertDeepEqual(actual, expected, message) {
  assert.deepStrictEqual(actual, expected, message);
}

function assertMatch(value, regex, message) {
  if (typeof value !== 'string') {
    throw new assert.AssertionError({
      message: formatAssertionMessage(message, `Expected string for regex match, got ${typeof value}`),
      actual: value,
      expected: String(regex),
      operator: 'match',
    });
  }
  if (!(regex instanceof RegExp)) {
    throw new TypeError('assertMatch requires a RegExp instance');
  }
  if (!regex.test(value)) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(message, `Expected "${value}" to match ${regex}`),
      actual: value,
      expected: String(regex),
      operator: 'match',
    });
  }
}

function assertNotMatch(value, regex, message) {
  if (typeof value !== 'string') {
    throw new assert.AssertionError({
      message: formatAssertionMessage(message, `Expected string for regex non-match, got ${typeof value}`),
      actual: value,
      expected: `not ${String(regex)}`,
      operator: 'notMatch',
    });
  }
  if (!(regex instanceof RegExp)) {
    throw new TypeError('assertNotMatch requires a RegExp instance');
  }
  if (regex.test(value)) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(message, `Expected "${value}" NOT to match ${regex}`),
      actual: value,
      expected: `not ${String(regex)}`,
      operator: 'notMatch',
    });
  }
}

function assertIncludes(haystack, needle, message) {
  if (Array.isArray(haystack)) {
    if (!haystack.includes(needle)) {
      throw new assert.AssertionError({
        message: formatAssertionMessage(message, `Expected array to include ${JSON.stringify(needle)}`),
        actual: haystack,
        expected: needle,
        operator: 'includes',
      });
    }
    return;
  }
  if (typeof haystack === 'string') {
    const strNeedle = String(needle);
    if (!haystack.includes(strNeedle)) {
      throw new assert.AssertionError({
        message: formatAssertionMessage(message, `Expected "${haystack}" to include "${strNeedle}"`),
        actual: haystack,
        expected: strNeedle,
        operator: 'includes',
      });
    }
    return;
  }
  throw new assert.AssertionError({
    message: formatAssertionMessage(message, `Expected Array or string for assertIncludes, got ${typeof haystack}`),
    actual: haystack,
    expected: needle,
    operator: 'includes',
  });
}

function assertInRange(value, min, max, message) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(message, `Expected ${value} to be in range [${min}, ${max}]`),
      actual: value,
      expected: `[${min}, ${max}]`,
      operator: 'inRange',
    });
  }
}

function matchesErrorExpectation(err, matcher) {
  if (matcher === undefined || matcher === null) return true;
  const errMsg = err && typeof err.message === 'string' ? err.message : String(err);
  if (matcher instanceof RegExp) {
    return matcher.test(errMsg);
  }
  if (typeof matcher === 'string') {
    return errMsg.includes(matcher);
  }
  if (typeof matcher === 'function') {
    if (err instanceof matcher) return true;
    if (matcher.prototype && Error.prototype.isPrototypeOf(matcher.prototype)) {
      return false;
    }
    return Boolean(matcher(err));
  }
  return false;
}

function assertThrows(fn, matcherOrMessage, message) {
  if (typeof fn !== 'function') {
    throw new TypeError('assertThrows requires a function');
  }
  let matcher = matcherOrMessage;
  let customMsg = message;
  if (typeof matcherOrMessage === 'string' && message === undefined) {
    // Allow assertThrows(fn, 'expected substr') or assertThrows(fn, regex, 'msg')
    matcher = matcherOrMessage;
  }

  let threw = false;
  let caughtErr = null;
  try {
    fn();
  } catch (err) {
    threw = true;
    caughtErr = err;
  }

  if (!threw) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(customMsg, 'Expected function to throw, but it did not throw'),
      operator: 'throws',
    });
  }
  if (!matchesErrorExpectation(caughtErr, matcher)) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(
        customMsg,
        `Thrown error "${caughtErr && caughtErr.message ? caughtErr.message : String(caughtErr)}" did not match ${String(matcher)}`
      ),
      actual: caughtErr,
      expected: matcher,
      operator: 'throws',
    });
  }
  return caughtErr;
}

async function assertRejects(asyncFnOrPromise, matcherOrMessage, message) {
  let matcher = matcherOrMessage;
  let customMsg = message;

  let threw = false;
  let caughtErr = null;
  try {
    const promise = typeof asyncFnOrPromise === 'function' ? asyncFnOrPromise() : asyncFnOrPromise;
    await promise;
  } catch (err) {
    threw = true;
    caughtErr = err;
  }

  if (!threw) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(customMsg, 'Expected promise/async function to reject, but it resolved'),
      operator: 'rejects',
    });
  }
  if (!matchesErrorExpectation(caughtErr, matcher)) {
    throw new assert.AssertionError({
      message: formatAssertionMessage(
        customMsg,
        `Rejected error "${caughtErr && caughtErr.message ? caughtErr.message : String(caughtErr)}" did not match ${String(matcher)}`
      ),
      actual: caughtErr,
      expected: matcher,
      operator: 'rejects',
    });
  }
  return caughtErr;
}

function formatRunId(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    'T',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    'Z',
  ].join('');
}

function roundMs(ms) {
  return Math.round(ms * 100) / 100;
}

function trimStack(err) {
  if (!err || typeof err.stack !== 'string') return '';
  return err.stack.split('\n').slice(0, 8).join('\n');
}

function createRunner({
  suiteName = 'miniprogram-suite',
  reportDir = path.resolve(__dirname, '..', 'reports'),
} = {}) {
  const suitesMap = new Map();
  const orderedSuiteNames = [];
  const registeredTests = [];
  let suiteStack = ['default'];
  let autoSeq = 0;

  function ensureSuite(name) {
    if (!suitesMap.has(name)) {
      suitesMap.set(name, {
        name,
        beforeEachHooks: [],
        afterEachHooks: [],
      });
      orderedSuiteNames.push(name);
    }
    return suitesMap.get(name);
  }

  function currentSuiteName() {
    return suiteStack[suiteStack.length - 1] || 'default';
  }

  function describe(name, fn) {
    const label = suiteStack.length > 1 && currentSuiteName() !== 'default'
      ? `${currentSuiteName()} > ${name}`
      : String(name);
    ensureSuite(label);
    suiteStack.push(label);
    try {
      fn();
    } finally {
      suiteStack.pop();
    }
  }

  const suite = describe;

  function beforeEach(fn) {
    if (typeof fn !== 'function') throw new TypeError('beforeEach requires a function');
    ensureSuite(currentSuiteName()).beforeEachHooks.push(fn);
  }

  function afterEach(fn) {
    if (typeof fn !== 'function') throw new TypeError('afterEach requires a function');
    ensureSuite(currentSuiteName()).afterEachHooks.push(fn);
  }

  function test(name, fn, meta = {}) {
    if (typeof fn !== 'function') throw new TypeError('test requires a function');
    const sName = currentSuiteName();
    ensureSuite(sName);
    autoSeq += 1;
    registeredTests.push({
      id: meta.id || `T${String(autoSeq).padStart(4, '0')}`,
      suite: sName,
      name: String(name),
      fn,
      meta: { ...meta },
      skip: Boolean(meta.skip),
    });
  }

  const it = test;

  function reset() {
    suitesMap.clear();
    orderedSuiteNames.length = 0;
    registeredTests.length = 0;
    suiteStack = ['default'];
    autoSeq = 0;
  }

  async function run({ filter } = {}) {
    const startedDate = new Date();
    const runId = formatRunId(startedDate);
    const suiteStartHr = process.hrtime.bigint();
    const results = [];
    const suiteStatsMap = new Map();

    const getSuiteStat = (name) => {
      if (!suiteStatsMap.has(name)) {
        suiteStatsMap.set(name, {
          name,
          total: 0,
          passed: 0,
          failed: 0,
          skipped: 0,
          durationMs: 0,
        });
      }
      return suiteStatsMap.get(name);
    };

    const filterFn =
      typeof filter === 'function'
        ? filter
        : filter instanceof RegExp
          ? (t) => filter.test(`${t.suite} ${t.name} ${t.id}`)
          : typeof filter === 'string' && filter.trim()
            ? (t) => `${t.suite} ${t.name} ${t.id}`.toLowerCase().includes(filter.trim().toLowerCase())
            : null;

    for (const item of registeredTests) {
      if (filterFn && !filterFn(item)) {
        continue;
      }
      const stat = getSuiteStat(item.suite);
      stat.total += 1;

      if (item.skip) {
        stat.skipped += 1;
        results.push({
          id: item.id,
          suite: item.suite,
          name: item.name,
          meta: item.meta,
          status: 'skipped',
          durationMs: 0,
          error: null,
        });
        continue;
      }

      const suiteObj = suitesMap.get(item.suite);
      const t0 = process.hrtime.bigint();
      let status = 'passed';
      let errorObj = null;

      try {
        for (const hook of suiteObj.beforeEachHooks) {
          await hook(item);
        }
        await item.fn();
      } catch (err) {
        status = 'failed';
        errorObj = {
          message: err && err.message ? err.message : String(err),
          stack: trimStack(err),
        };
      } finally {
        for (const hook of [...suiteObj.afterEachHooks].reverse()) {
          try {
            await hook(item);
          } catch (hookErr) {
            if (status === 'passed') {
              status = 'failed';
              errorObj = {
                message: `afterEach failed: ${hookErr && hookErr.message ? hookErr.message : String(hookErr)}`,
                stack: trimStack(hookErr),
              };
            }
          }
        }
      }

      const durationMs = roundMs(Number(process.hrtime.bigint() - t0) / 1e6);
      stat.durationMs = roundMs(stat.durationMs + durationMs);
      if (status === 'passed') {
        stat.passed += 1;
      } else {
        stat.failed += 1;
      }

      results.push({
        id: item.id,
        suite: item.suite,
        name: item.name,
        meta: item.meta,
        status,
        durationMs,
        error: errorObj,
      });
    }

    const finishedDate = new Date();
    const totalDurationMs = roundMs(Number(process.hrtime.bigint() - suiteStartHr) / 1e6);
    const suites = orderedSuiteNames
      .filter((name) => suiteStatsMap.has(name))
      .map((name) => suiteStatsMap.get(name));

    const summary = results.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.status === 'passed') acc.passed += 1;
        else if (r.status === 'failed') acc.failed += 1;
        else if (r.status === 'skipped') acc.skipped += 1;
        return acc;
      },
      { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: totalDurationMs }
    );

    return {
      runId,
      suiteName,
      reportDir,
      startedAt: startedDate.toISOString(),
      finishedAt: finishedDate.toISOString(),
      summary,
      suites,
      results,
    };
  }

  return {
    describe,
    suite,
    test,
    it,
    beforeEach,
    afterEach,
    run,
    reset,
  };
}

function formatSummary(report, maxFailures = 20) {
  const { suiteName, summary, results = [] } = report;
  const lines = [
    `[${suiteName}] total=${summary.total} passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped} durationMs=${summary.durationMs}`,
  ];
  const failures = results.filter((r) => r.status === 'failed');
  if (failures.length > 0) {
    lines.push(`Failures (${failures.length}):`);
    for (const f of failures.slice(0, maxFailures)) {
      lines.push(`  - [${f.id}] ${f.suite} > ${f.name}: ${f.error ? f.error.message : 'unknown error'}`);
    }
    if (failures.length > maxFailures) {
      lines.push(`  ... and ${failures.length - maxFailures} more failure(s)`);
    }
  }
  return lines.join('\n');
}

function writeJsonReport(report, targetPathOrDir) {
  const baseTarget =
    targetPathOrDir ||
    (report && report.reportDir) ||
    path.resolve(__dirname, '..', 'reports');
  const resolved = path.resolve(baseTarget);
  const outPath = resolved.toLowerCase().endsWith('.json')
    ? resolved
    : path.join(resolved, `${(report && report.suiteName) || 'miniprogram'}-report.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  return outPath;
}

const defaultRunner = createRunner({ suiteName: 'miniprogram-default' });

module.exports = {
  AssertionError: assert.AssertionError,
  fail,
  assertTrue,
  assertOk,
  assertFalse,
  assertEqual,
  assertNotEqual,
  assertDeepEqual,
  assertMatch,
  assertNotMatch,
  assertIncludes,
  assertInRange,
  assertThrows,
  assertRejects,
  createRunner,
  formatSummary,
  writeJsonReport,
  describe: (...args) => defaultRunner.describe(...args),
  suite: (...args) => defaultRunner.suite(...args),
  test: (...args) => defaultRunner.test(...args),
  it: (...args) => defaultRunner.it(...args),
  beforeEach: (...args) => defaultRunner.beforeEach(...args),
  afterEach: (...args) => defaultRunner.afterEach(...args),
  runAll: (...args) => defaultRunner.run(...args),
  resetRegistry: () => defaultRunner.reset(),
};
