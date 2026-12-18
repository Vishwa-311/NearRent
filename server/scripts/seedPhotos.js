// Photos for the demo listings, shared by seed.js and attach-seed-photos.js.
// The files in seed-images/ are openly licensed photos from Wikimedia Commons,
// already resized to WebP the way uploads are; see seed-images/CREDITS.md.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { Image } from '../src/models/Image.js';

// Listing title (as in seed.js) -> photo file
export const SEED_PHOTOS = {
  'Canon EOS 200D DSLR with 18-55mm lens': 'canon.webp',
  'GoPro Hero 11 action camera': 'gopro.webp',
  '4-person dome tent (Quechua)': 'tent.webp',
  'Trekking backpack 60L with rain cover': 'backpack.webp',
  'Yamaha acoustic guitar F310': 'guitar.webp',
  'Bosch cordless drill + bit set': 'drill.webp',
  'Pressure washer (Karcher K2)': 'pressure-washer.webp',
  'PlayStation 5 with two controllers': 'ps5.webp',
  'Party speaker JBL PartyBox 110': 'speaker.webp',
  'Hero Sprint 21-speed mountain bike': 'bike.webp',
  'Badminton set with net and 4 rackets': 'badminton.webp',
  'Projector 1080p with 100-inch screen': 'projector.webp',
};

// Stores a listing's photo as an Image owned by `ownerId`, the same shape an
// upload produces. Returns the image ids to put in item.images ([] if none).
export async function storeSeedPhoto(title, ownerId) {
  const file = SEED_PHOTOS[title];
  if (!file) return [];
  const data = await readFile(new URL(`./seed-images/${file}`, import.meta.url));
  const { width, height } = await sharp(data).metadata();
  const image = await Image.create({ owner: ownerId, data, contentType: 'image/webp', size: data.length, width, height });
  return [image._id];
}
