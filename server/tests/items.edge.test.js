import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { Item } from '../src/models/Item.js';
import { Image } from '../src/models/Image.js';
import { api, authHeader, createUser } from './helpers.js';

const makePng = () =>
  sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#0f766e' } }).png().toBuffer();

const validItem = (overrides = {}) => ({
  title: 'Canon EOS 200D DSLR',
  description: 'Entry-level DSLR with 18-55mm kit lens, two batteries and a bag.',
  category: 'cameras',
  condition: 'like-new',
  pricePerDay: 600,
  city: 'Pune',
  ...overrides,
});

async function createItem(token, overrides) {
  const res = await api().post('/api/items').set(authHeader(token)).send(validItem(overrides));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.item;
}

describe('Edge cases for items API', () => {
  // ---- Upload limits (Area 1: upload limits) ----

  it('rejects files larger than 5MB per file', async () => {
    const { token } = await createUser();
    const largeFile = Buffer.from('x'.repeat(5 * 1024 * 1024 + 1)); // 5MB + 1 byte

    const res = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', largeFile, { filename: 'large.png', contentType: 'image/png' });

    expect(res.status).toBe(400);
    expect(await Image.countDocuments()).toBe(0);
  });

  it('rejects more than 5 images in a single upload request', async () => {
    const { token } = await createUser();

    const res = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', await makePng(), { filename: 'a.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'b.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'c.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'd.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'e.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'f.png', contentType: 'image/png' });

    expect(res.status).toBe(400);
    expect(await Image.countDocuments()).toBe(0);
  });

  // ---- Image upload without files ----

  it('POST /api/images with no files returns 400', async () => {
    const { token } = await createUser();

    const res = await api()
      .post('/api/images')
      .set(authHeader(token));

    expect(res.status).toBe(400);
    expect(await Image.countDocuments()).toBe(0);
  });

  // ---- Image ownership on PATCH (Area: image ownership on PATCH) ----

  it('prevents attaching another user\'s images via PATCH /items/:id', async () => {
    const alice = await createUser();
    const bob = await createUser();

    // Alice uploads an image.
    const upload = await api()
      .post('/api/images')
      .set(authHeader(alice.token))
      .attach('images', await makePng(), { filename: 'a.png', contentType: 'image/png' });
    const aliceImageId = upload.body.data.images[0]._id;

    // Bob creates an item and tries to attach Alice's image id via PATCH.
    const item = await createItem(bob.token);

    const res = await api()
      .patch(`/api/items/${item._id}`)
      .set(authHeader(bob.token))
      .send({ images: [aliceImageId] });

    expect(res.status).toBe(400);
    // Item's images must be unchanged.
    const itemAfter = await Item
      .findById(item._id)
      .select('images');
    expect(itemAfter.images.map(String)).toEqual([]);
  });

  // ---- PATCH validation ----

  it('PATCH with empty body returns 400', async () => {
    const { token } = await createUser();
    const item = await createItem(token);

    const res = await api()
      .patch(`/api/items/${item._id}`)
      .set(authHeader(token))
      .send({});

    expect(res.status).toBe(400);
  });

  // ---- Invalid / non-existent ObjectId ----

  it('rejects invalid ObjectId in :id param', async () => {
    const { token } = await createUser();

    const res = await api()
      .get('/api/items/notanobjectid')
      .set(authHeader(token));

    expect(res.status).toBe(400);
  });

  it('GET of a valid but non-existent id returns 404', async () => {
    const { token } = await createUser();
    const missingId = '0'.repeat(24); // valid hex, no such item

    const res = await api()
      .get(`/api/items/${missingId}`)
      .set(authHeader(token));

    expect(res.status).toBe(404);
  });

  it('DELETE of a valid but non-existent id returns 404', async () => {
    const { token } = await createUser();
    const missingId = '0'.repeat(24);

    const res = await api()
      .delete(`/api/items/${missingId}`)
      .set(authHeader(token));

    expect(res.status).toBe(404);
  });

  // ---- Price min/max edges ----

  it('rejects price of 0', async () => {
    const { token } = await createUser();

    const res = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...validItem(), pricePerDay: 0 });

    expect(res.status).toBe(400);
  });

  it('rejects price above 100000', async () => {
    const { token } = await createUser();

    const res = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...validItem(), pricePerDay: 100001 });

    expect(res.status).toBe(400);
  });

  it('accepts minimum price of 1 and maximum price of 100000', async () => {
    const { token } = await createUser();

    const min = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...validItem(), pricePerDay: 1 });
    expect(min.status).toBe(201);

    const max = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...validItem(), pricePerDay: 100000 });
    expect(max.status).toBe(201);
  });

  // ---- Pagination edges ----

  it('rejects invalid page numbers (0 or negative)', async () => {
    const { token } = await createUser();
    await createItem(token);

    const res = await api()
      .get('/api/items')
      .set(authHeader(token))
      .query({ page: 0, limit: 10 });

    expect(res.status).toBe(400);
  });

  it('page beyond the last page returns 200 with empty items', async () => {
    const { token } = await createUser();
    await createItem(token);

    const res = await api()
      .get('/api/items')
      .set(authHeader(token))
      .query({ page: 5, limit: 10 }); // total = 1, pages = 1

    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.pagination).toMatchObject({ page: 5, limit: 10, total: 1, pages: 1 });
  });

  it('rejects limit values outside 1-50', async () => {
    const { token } = await createUser();
    await createItem(token);

    const tooSmall = await api()
      .get('/api/items')
      .set(authHeader(token))
      .query({ limit: 0 });
    const tooLarge = await api()
      .get('/api/items')
      .set(authHeader(token))
      .query({ limit: 101 });

    expect(tooSmall.status).toBe(400);
    expect(tooLarge.status).toBe(400);
  });

  // ---- Price filter cross-validation ----

  it('rejects minPrice greater than maxPrice', async () => {
    const { token } = await createUser();
    await createItem(token);

    const res = await api()
      .get('/api/items')
      .set(authHeader(token))
      .query({ minPrice: 900, maxPrice: 100 });

    expect(res.status).toBe(400);
    expect(res.body.details?.minPrice).toBeDefined();
  });
});