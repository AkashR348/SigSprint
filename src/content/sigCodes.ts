import type { Source } from './questions';

// MedlinePlus: a code's meaning only. ISMP: that, and how a dose is written. Never a drug or legal fact.
export const abbreviations: Source = { title: 'MedlinePlus, Appendix B: Some Common Abbreviations', url: 'https://medlineplus.gov/appendixb.html' };
export const errorProne: Source = {
  title: 'ISMP, List of Error-Prone Abbreviations, Symbols, and Dose Designations',
  url: 'https://online.ecri.org/hubfs/ISMP/Resources/ISMP_ErrorProneAbbreviation_List.pdf',
};

// Codes that are mistaken for one another share a group, so a game's wrong meaning is a near miss.
// `group` null: no close neighbour, so the code is matched but never stated falsely.
// `advice` is ISMP's best-practice column, quoted exactly, for a code ISMP lists as error-prone.
// `alike` marks codes ISMP gives a second reading for; two with the same mark never share a board.
export type SigGroup = 'when' | 'where' | 'route';
export type SigCode = { id: string; code: string; meaning: string; group: SigGroup | null; source: Source; advice?: string; alike?: string };

const eyes = 'Use right eye, left eye, or each eye';
const ears = 'Use right ear, left ear, or each ear';

// Each meaning is the one its source gives, as the Order Entry questions quote it.
// ISMP also lists OD as "once daily", so OD and QD ("every day") are kept off the same board.
export const sigCodes: readonly SigCode[] = [
  { id: 'sig-prn', code: 'PRN', meaning: 'as needed', group: 'when', source: abbreviations },
  { id: 'sig-bid', code: 'BID', meaning: 'twice a day', group: 'when', source: abbreviations },
  { id: 'sig-tid', code: 'TID', meaning: 'three times a day', group: 'when', source: abbreviations },
  { id: 'sig-qid', code: 'QID', meaning: 'four times a day', group: 'when', source: abbreviations },
  { id: 'sig-qd', code: 'QD', meaning: 'every day', group: 'when', source: errorProne, advice: 'Use daily', alike: 'od' },
  { id: 'sig-qod', code: 'QOD', meaning: 'every other day', group: 'when', source: errorProne, advice: 'Use every other day' },
  { id: 'sig-qhs', code: 'QHS', meaning: 'nightly at bedtime', group: 'when', source: errorProne, advice: 'Use QHS or qhs for bedtime' },
  { id: 'sig-od', code: 'OD', meaning: 'right eye', group: 'where', source: errorProne, advice: eyes, alike: 'od' },
  { id: 'sig-os', code: 'OS', meaning: 'left eye', group: 'where', source: errorProne, advice: eyes },
  { id: 'sig-ou', code: 'OU', meaning: 'each eye', group: 'where', source: errorProne, advice: eyes },
  { id: 'sig-ad', code: 'AD', meaning: 'right ear', group: 'where', source: errorProne, advice: ears },
  { id: 'sig-as', code: 'AS', meaning: 'left ear', group: 'where', source: errorProne, advice: ears },
  { id: 'sig-au', code: 'AU', meaning: 'each ear', group: 'where', source: errorProne, advice: ears },
  { id: 'sig-im', code: 'IM', meaning: 'intramuscular', group: 'route', source: abbreviations },
  {
    id: 'sig-sc',
    code: 'SC',
    meaning: 'subcutaneous',
    group: 'route',
    source: errorProne,
    advice: 'Use SUBQ (all UPPERCASE letters, without spaces or periods between letters), or subcutaneous(ly)',
  },
  { id: 'sig-u', code: 'U', meaning: 'units', group: null, source: errorProne, advice: 'Use unit(s)' },
];

/** ISMP's advice for a code it lists as error-prone, as a sentence for a result row. */
export function ismpAdvice(sig: SigCode): string | undefined {
  return sig.advice === undefined ? undefined : `ISMP: "${sig.advice}".`;
}
