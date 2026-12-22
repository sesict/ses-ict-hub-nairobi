import part1 from '../data/emergency-catalog/part-1.json';
import part2 from '../data/emergency-catalog/part-2.json';
import part3 from '../data/emergency-catalog/part-3.json';
import part4 from '../data/emergency-catalog/part-4.json';
import part5 from '../data/emergency-catalog/part-5.json';
import part6 from '../data/emergency-catalog/part-6.json';

// An authorized read-only export of active public product fields. No user,
// order, credentials, supplier cost or other private records.
export const emergencyCatalogRows = [...part1, ...part2, ...part3, ...part4, ...part5, ...part6] as Array<Record<string, unknown>>;
