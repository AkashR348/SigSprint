import { drugCards } from '../../../src/content/drugCards';
import {
  docsFor,
  ecfrSections,
  labelPage,
  labels,
  labelXml,
  loadPassages,
  plain,
  ruleXml,
  splSections,
  TITLES_URL,
  windows,
} from './sources';

const filler = (words: string) => Array.from({ length: 12 }, () => words).join(' ');

// The shape of a DailyMed SPL file: sections in components, subsections nested inside.
const spl = `<?xml version="1.0" encoding="UTF-8"?>
<document xmlns="urn:hl7-org:v3"><component><structuredBody>
<component><section ID="s0"><id root="a"/><code code="48780-1" codeSystem="2.16.840.1.113883.6.1" displayName="SPL product data elements section"/></section></component>
<component><section ID="s1"><id root="b"/><code code="34067-9" codeSystem="2.16.840.1.113883.6.1" displayName="INDICATIONS &amp; USAGE SECTION"/>
<title>1 INDICATIONS AND USAGE</title><text><paragraph>LIPITOR is indicated to reduce the risk of myocardial infarction &amp; stroke. ${filler('It is an adjunct to diet.')}</paragraph></text>
<component><section ID="s1.1"><id root="c"/><code code="42229-5" codeSystem="2.16.840.1.113883.6.1"/><title>1.1 Limits</title><text><paragraph>Not studied in Fredrickson Types I and V dyslipidemias.</paragraph></text></section></component>
</section></component>
<component><section ID="s2"><id root="d"/><code code="34068-7" codeSystem="2.16.840.1.113883.6.1" displayName="DOSAGE &amp; ADMINISTRATION SECTION"/>
<title>2 DOSAGE AND ADMINISTRATION</title><text><paragraph>The recommended starting dosage is 10&#160;mg to 20 mg once daily. ${filler('Take at any time of day.')}</paragraph></text></section></component>
</structuredBody></component></document>`;

// The shape of the eCFR's XML for one part.
const ecfr = `<?xml version="1.0"?><DIV5 N="1306" TYPE="PART"><HEAD>PART 1306—PRESCRIPTIONS</HEAD>
<DIV8 N="1306.12" TYPE="SECTION"><HEAD>§ 1306.12 Refilling prescriptions; issuance of multiple prescriptions.</HEAD>
<P>(a) The refilling of a prescription for a controlled substance listed in Schedule II is prohibited. ${filler('Each separate prescription is issued for a legitimate medical purpose.')}</P></DIV8>
<DIV8 N="1306.16" TYPE="SECTION"><HEAD>§ 1306.16 [Reserved]</HEAD></DIV8></DIV5>`;

const titles = JSON.stringify({ titles: [{ number: 20, up_to_date_as_of: '2026-11-01' }, { number: 21, up_to_date_as_of: '2026-11-27' }] });

function serving(pages: Record<string, string>) {
  return jest.fn(async (input: RequestInfo | URL) => {
    const body = pages[String(input)];
    return body === undefined ? new Response('gone', { status: 404 }) : new Response(body);
  });
}

test('markup reads as the plain text a person sees, with a hard space as a space', () => {
  expect(plain('<P>5&#160;mg &amp; 10 mg&#x2014;<I>daily</I></P>')).toBe('5 mg & 10 mg— daily');
});

test('a label gives its top-level sections, each with its subsections', () => {
  const sections = splSections(spl);
  expect(sections.map((s) => [s.code, s.heading])).toEqual([
    ['34067-9', '1 INDICATIONS AND USAGE'],
    ['34068-7', '2 DOSAGE AND ADMINISTRATION'],
  ]);
  expect(sections[0].text).toContain('myocardial infarction & stroke');
  expect(sections[0].text).toContain('Not studied in Fredrickson Types I and V');
  expect(sections[0].text).not.toContain('starting dosage');
});

test('a part of the eCFR gives each section with its heading', () => {
  const sections = ecfrSections(ecfr);
  expect(sections.map((s) => s.code)).toEqual(['1306.12', '1306.16']);
  expect(sections[0].heading).toBe('§ 1306.12 Refilling prescriptions; issuance of multiple prescriptions.');
  expect(sections[0].text).toContain('listed in Schedule II is prohibited');
});

test('a long text is cut at sentences and loses nothing', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} ends here.`).join(' ');
  const parts = windows(text, 200);
  expect(parts.length).toBeGreaterThan(1);
  for (const part of parts) {
    expect(part.length).toBeLessThanOrEqual(200);
    expect(part.endsWith('.')).toBe(true);
  }
  expect(parts.join(' ')).toBe(text);
});

test('every source is a primary site, and every label is a drug card’s own label', () => {
  const cardUrls = drugCards.map((c) => c.source.url);
  for (const label of labels) expect(cardUrls).toContain(labelPage(label.setid));
  const hosts = (['medications', 'federal', 'safety', 'orderEntry'] as const).flatMap((d) => docsFor(d).map((doc) => new URL(doc.sourceUrl).host));
  expect(new Set(hosts)).toEqual(new Set(['dailymed.nlm.nih.gov', 'www.ecfr.gov']));
});

test('a label passage comes only from the sections its domain is written from', async () => {
  const fetcher = serving(Object.fromEntries(labels.map((l) => [labelXml(l.setid), spl])));
  const { passages, unavailable } = await loadPassages('orderEntry', 2, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages).toHaveLength(2);
  expect(new Set(passages.map((p) => p.sourceUrl)).size).toBe(2);
  for (const p of passages) {
    expect(p.domain).toBe('orderEntry');
    expect(p.heading).toBe('2 DOSAGE AND ADMINISTRATION');
    expect(p.text).toContain('10 mg to 20 mg once daily');
    expect(p.sourceTitle).toMatch(/ label, DailyMed$/);
  }
  expect(fetcher.mock.calls.map((c) => String(c[0])).sort()).toEqual(passages.map((p) => labelXml(p.sourceUrl.split('setid=')[1])).sort());
});

test('a federal passage is read at the date the eCFR says title 21 is current to', async () => {
  const fetcher = serving({ [TITLES_URL]: titles, [ruleXml('2026-11-27', '1304')]: ecfr });
  const { passages, unavailable } = await loadPassages('federal', 1, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages).toEqual([
    expect.objectContaining({
      domain: 'federal',
      sourceTitle: '21 CFR Part 1304, Records and Reports of Registrants (DEA)',
      sourceUrl: 'https://www.ecfr.gov/current/title-21/chapter-II/part-1304',
      heading: '§ 1306.12 Refilling prescriptions; issuance of multiple prescriptions.',
    }),
  ]);
  expect(fetcher.mock.calls.map((c) => String(c[0]))).toEqual([TITLES_URL, ruleXml('2026-11-27', '1304')]);
});

test('a source that cannot be read is counted and not replaced', async () => {
  const { passages, unavailable } = await loadPassages('medications', 3, serving({}), () => 0);
  expect(passages).toEqual([]);
  expect(unavailable).toBe(3);
});
