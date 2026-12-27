/** Where the reports go. The user sends them, not the app. */
const ISSUES = 'https://github.com/DEV-Gordon/WingPainter/issues/new';
/** GitHub does not open an address much longer than this. */
const LONGEST = 7000;

export interface Known {
  readonly version: string;
  readonly browser: string;
  readonly aircraft: string;
  readonly errors: readonly string[];
}

interface Brands {
  readonly brands: readonly { readonly brand: string; readonly version: string }[];
  readonly platform: string;
}

/** "Chrome 143, Windows". Some browsers only say it in one long line. */
export const browserOf = ({ userAgent, userAgentData: data }: { readonly userAgent: string; readonly userAgentData?: Brands }): string => {
  const [one] = (data?.brands ?? []).filter(({ brand }) => !/not.?a.?brand/i.test(brand)).sort((a, b) => Number(a.brand === 'Chromium') - Number(b.brand === 'Chromium'));
  return one ? `${one.brand} ${one.version}, ${data!.platform || '?'}` : userAgent;
};

/** The report as it begins. `say` puts it in the language of the page. */
export const reportOf = ({ version, browser, aircraft, errors }: Known, say: (text: string) => string): string =>
  [
    say('What happened, and what were you doing?'),
    '',
    '',
    '',
    '---',
    `WingPainter ${version}`,
    `${say('Browser')}: ${browser}`,
    `${say('Aircraft in use')}: ${aircraft || say('none open')}`,
    `${say('Last errors')}: ${errors.length ? '' : say('none')}`,
    ...errors.map((error) => `- ${error}`),
  ].join('\n');

/** The address that opens the report in GitHub, already written, and whether all of it fits. */
export const issueOf = (text: string, title: string, cut: string): { readonly href: string; readonly whole: boolean } => {
  const address = (body: string) => `${ISSUES}?${new URLSearchParams({ title, body }).toString()}`;
  const href = address(text);
  if (href.length <= LONGEST) return { href, whole: true };
  /* By letters and not by units, so that none is broken in two. */
  const letters = [...text];
  let [fits, not] = [0, letters.length];
  while (not - fits > 1) {
    const half = (fits + not) >> 1;
    if (address(`${letters.slice(0, half).join('')}\n\n${cut}`).length <= LONGEST) fits = half;
    else not = half;
  }
  return { href: address(`${letters.slice(0, fits).join('')}\n\n${cut}`), whole: false };
};
