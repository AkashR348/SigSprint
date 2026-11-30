import { sigCodes } from './sigCodes';
import { starterQuestions } from './starterQuestions';

test('there are 16 codes, each with its own id, code and meaning', () => {
  expect(sigCodes).toHaveLength(16);
  for (const key of ['id', 'code', 'meaning'] as const) expect(new Set(sigCodes.map((s) => s[key])).size).toBe(16);
});

test.each(sigCodes.map((s) => [s.code, s] as const))('%s means what a question citing the same source says it means', (_, sig) => {
  const host = new URL(sig.source.url).hostname;
  expect(['medlineplus.gov', 'online.ecri.org']).toContain(host);
  // The meaning as quoted from that source, a plural "units" read as ISMP's "unit(s)".
  const meaning = sig.meaning.replace(/s$/, '');
  const quoted = starterQuestions.filter(
    (q) => q.source.url === sig.source.url && new RegExp(`\\b${sig.code}\\b`).test(q.explanation) && q.explanation.toLowerCase().includes(meaning),
  );
  expect(quoted.length).toBeGreaterThan(0);
});

test('a code with no close neighbour is never stated falsely, and every group has at least two codes', () => {
  const groups = new Map<string, number>();
  for (const s of sigCodes) if (s.group !== null) groups.set(s.group, (groups.get(s.group) ?? 0) + 1);
  expect([...groups.values()].every((n) => n >= 2)).toBe(true);
  expect(sigCodes.filter((s) => s.group === null).map((s) => s.code)).toEqual(['U']);
});

test("only ISMP codes carry advice, and each piece is in ISMP's own words", () => {
  for (const s of sigCodes) expect(s.advice !== undefined).toBe(new URL(s.source.url).hostname === 'online.ecri.org');
  expect(Object.fromEntries(sigCodes.filter((s) => s.advice).map((s) => [s.code, s.advice]))).toEqual({
    QD: 'Use daily',
    QOD: 'Use every other day',
    QHS: 'Use QHS or qhs for bedtime',
    OD: 'Use right eye, left eye, or each eye',
    OS: 'Use right eye, left eye, or each eye',
    OU: 'Use right eye, left eye, or each eye',
    AD: 'Use right ear, left ear, or each ear',
    AS: 'Use right ear, left ear, or each ear',
    AU: 'Use right ear, left ear, or each ear',
    SC: 'Use SUBQ (all UPPERCASE letters, without spaces or periods between letters), or subcutaneous(ly)',
    U: 'Use unit(s)',
  });
});
