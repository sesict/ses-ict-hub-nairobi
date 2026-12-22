import part1 from '../data/emergency-catalog/part-1.json';
import part2 from '../data/emergency-catalog/part-2.json';
import part3 from '../data/emergency-catalog/part-3.json';
import part4 from '../data/emergency-catalog/part-4.json';
import part5 from '../data/emergency-catalog/part-5.json';
import part6 from '../data/emergency-catalog/part-6.json';

// An authorized read-only export of active public product fields. No user,
// order, credentials, supplier cost or other private records.
// The original public bucket contains the snapshot's product photos.
// Keep the live database, auth and non-product URLs on their configured project.
const snapshotBucket = 'https://qpopsroxrljpcryawmpb.supabase.co/storage/v1/object/public/product-images/';
const photoBucket = 'https://jddjdebcuruzwxiwaqfq.supabase.co/storage/v1/object/public/product-images/';
const photoUrl = (url: string) => url.startsWith(snapshotBucket)
  ? photoBucket + url.slice(snapshotBucket.length)
  : url;

export const emergencyCatalogRows = [...part1, ...part2, ...part3, ...part4, ...part5, ...part6].map(row => ({
  ...row,
  images: row.images.map(photoUrl),
  image_overrides: row.image_overrides.map(photoUrl)
}));
