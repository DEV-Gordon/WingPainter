import { beforeEach, describe, expect, it } from 'vitest';
import { ES } from '../src/app/language/es';
import { say, speak } from '../src/app/language/language';
import { browserOf, issueOf, reportOf } from '../src/app/report/report-text';
import { Reports, withoutNames } from '../src/app/report/reports';

describe('AC-027-3 a report never holds a path, the name of a file or the name of a skin', () => {
  beforeEach(() => speak(null));

  it.each([
    'ENOENT: C:\\Users\\Somebody\\My Tiger\\secret.tga is gone',
    'Cannot read /home/somebody/My Tiger/secret.tga',
    'secret.wingpainter was not opened.',
    'My Tiger secret was not read.',
    'Unexpected token, "My Tiger secret somebody" is not valid JSON',
    "The folder 'My Tiger' has no 'secret'",
    'Failed to load blob:https://dev-gordon.github.io/secret',
  ])('%s', (text) => {
    expect(withoutNames(text)).not.toMatch(/tiger|secret|somebody/i);
  });

  it.each([null, ES])('what the app says goes as it is written, without its values', (texts) => {
    speak(texts);
    const key = '{} is a folder inside the game. Go up and choose the one called War Thunder.';
    expect(withoutNames(say(key, 'My Tiger'))).toBe(key);
  });

  it('keeps what helps: the kind of error, what it says and where', () => {
    const reports = new Reports();
    const error = new TypeError('Failed to fetch dynamically imported module: https://dev-gordon.github.io/WingPainter/chunk-AB12.js');
    error.stack = 'TypeError\n at x (https://dev-gordon.github.io/WingPainter/main-XY.js:1:234)';
    reports.note(['No catalogue.', error]);
    expect(reports.errors()).toEqual(['No catalogue. TypeError: Failed to fetch dynamically imported module: chunk-AB12.js (main-XY.js:1:234)']);
    for (let n = 0; n < 5; n++) reports.note([`Again ${n}`]);
    expect(reports.errors()).toEqual(['Again 4', 'Again 3', 'Again 2']);
  });
});

it('AC-027-1 it has the version, the browser, the aircraft and the last errors', () => {
  const brands = [{ brand: 'Not_A Brand', version: '9' }, { brand: 'Chromium', version: '143' }, { brand: 'Google Chrome', version: '143' }];
  const browser = browserOf({ userAgent: 'Mozilla', userAgentData: { brands, platform: 'Windows' } });
  expect(browser).toBe('Google Chrome 143, Windows');
  expect(browserOf({ userAgent: 'Mozilla/5.0 Firefox/150.0' })).toBe('Mozilla/5.0 Firefox/150.0');
  const text = reportOf({ version: '0.1.1', browser, aircraft: 'Su-25 (su-25)', errors: ['No picture.'] }, (english) => english);
  for (const part of ['WingPainter 0.1.1', browser, 'Su-25 (su-25)', '- No picture.']) expect(text).toContain(part);
});

it('AC-027-4 a long report still opens, cut with a notice', () => {
  expect(issueOf('Short', 'Title', 'cut')).toMatchObject({ whole: true });
  for (const long of ['a'.repeat(20_000), '🛩️ñ'.repeat(5000)]) {
    const { href, whole } = issueOf(long, 'Title', '(cut)');
    expect(whole).toBe(false);
    expect(href.length).toBeLessThanOrEqual(7000);
    expect(href.length).toBeGreaterThan(6900);
    const body = new URL(href).searchParams.get('body')!;
    expect(body).toMatch(/\(cut\)$/);
    expect(body).not.toContain('\uFFFD');
  }
});
