import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { Item } from '../src/models/Item.js';
import { Image } from '../src/models/Image.js';
import { api, authHeader, createUser } from './helpers.js';

const validItem = (overrides = {}) => ({
  title: 'Canon EOS 200D DSLR',
  description: 'Entry-level DSLR with 18-55mm kit lens, two batteries and a bag.',
  category: 'cameras',
  condition: 'like-new',
  pricePerDay: 600,
  city: 'Pune',
  ...overrides,
});

// A real 2000x1500 PNG generated in memory, to prove resizing works.
const makePng = () =>
  sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#0f766e' } }).png().toBuffer();

async function createItem(token, overrides) {
  const res = await api().post('/api/items').set(authHeader(token)).send(validItem(overrides));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.item;
}

describe('Image uploads', () => {
  it('resizes, converts to WebP and serves the image publicly', async () => {
    const { token } = await createUser();
    const res = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', await makePng(), { filename: 'photo.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    const [img] = res.body.data.images;
    expect(img.width).toBe(1200); // longest side capped at 1200px
    expect(img.height).toBe(900);

    const served = await api().get(`/api/images/${img._id}`);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(served.headers['cache-control']).toContain('immutable');
  });

  it('rejects files that are not really images, even with an image mimetype', async () => {
    const { token } = await createUser();
    const res = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', Buffer.from('definitely not a png'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(await Image.countDocuments()).toBe(0);
  });

  it('rejects disallowed types and anonymous uploads', async () => {
    const { token } = await createUser();
    const pdf = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', Buffer.from('%PDF'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(pdf.status).toBe(400);

    const anon = await api()
      .post('/api/images')
      .attach('images', await makePng(), { filename: 'a.png', contentType: 'image/png' });
    expect(anon.status).toBe(401);
  });
});

describe('Items CRUD', () => {
  it('creates an item for the logged-in owner and validates input', async () => {
    const { user, token } = await createUser();
    const item = await createItem(token);
    expect(item.owner).toBe(user._id);
    expect(item.isActive).toBe(true);

    const bad = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ title: 'x', category: 'spaceships', pricePerDay: -5 });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.body.details)).toEqual(
      expect.arrayContaining(['title', 'description', 'category', 'pricePerDay', 'city'])
    );
  });

  it("refuses to attach another user's images", async () => {
    const alice = await createUser();
    const bob = await createUser();
    const upload = await api()
      .post('/api/images')
      .set(authHeader(alice.token))
      .attach('images', await makePng(), { filename: 'a.png', contentType: 'image/png' });
    const aliceImageId = upload.body.data.images[0]._id;

    const res = await api()
      .post('/api/items')
      .set(authHeader(bob.token))
      .send(validItem({ images: [aliceImageId] }));
    expect(res.status).toBe(400);
  });

  it('only the owner can update or delete', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const item = await createItem(owner.token);

    const hijack = await api()
      .patch(`/api/items/${item._id}`)
      .set(authHeader(stranger.token))
      .send({ pricePerDay: 1 });
    expect(hijack.status).toBe(403);

    const del = await api().delete(`/api/items/${item._id}`).set(authHeader(stranger.token));
    expect(del.status).toBe(403);

    const ok = await api()
      .patch(`/api/items/${item._id}`)
      .set(authHeader(owner.token))
      .send({ pricePerDay: 750, owner: stranger.user._id, ratingAverage: 5 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.item.pricePerDay).toBe(750);
    expect(ok.body.data.item.owner).toBe(owner.user._id); // owner can't be reassigned
    expect(ok.body.data.item.ratingAverage).toBe(0); // ratings can't be self-set
  });

  it('PATCH keeps unspecified fields (no defaults reapplied)', async () => {
    const { token } = await createUser();
    const item = await createItem(token, { condition: 'fair' });
    const res = await api().patch(`/api/items/${item._id}`).set(authHeader(token)).send({ title: 'New title here' });
    expect(res.body.data.item.condition).toBe('fair');
  });

  it('deleting an item, or removing an image from it, deletes the stored image', async () => {
    const { token } = await createUser();
    const upload = await api()
      .post('/api/images')
      .set(authHeader(token))
      .attach('images', await makePng(), { filename: 'a.png', contentType: 'image/png' })
      .attach('images', await makePng(), { filename: 'b.png', contentType: 'image/png' });
    const [first, second] = upload.body.data.images.map((i) => i._id);
    const item = await createItem(token, { images: [first, second] });

    await api().patch(`/api/items/${item._id}`).set(authHeader(token)).send({ images: [second] });
    expect(await Image.exists({ _id: first })).toBeNull();
    expect(await Image.exists({ _id: second })).not.toBeNull();

    const del = await api().delete(`/api/items/${item._id}`).set(authHeader(token));
    expect(del.status).toBe(200);
    expect(await Item.countDocuments()).toBe(0);
    expect(await Image.countDocuments()).toBe(0);
  });

  it('paused items are hidden from others but visible to the owner', async () => {
    const owner = await createUser();
    const other = await createUser();
    const item = await createItem(owner.token);
    await api().patch(`/api/items/${item._id}`).set(authHeader(owner.token)).send({ isActive: false });

    expect((await api().get(`/api/items/${item._id}`)).status).toBe(404);
    expect((await api().get(`/api/items/${item._id}`).set(authHeader(other.token))).status).toBe(404);
    expect((await api().get(`/api/items/${item._id}`).set(authHeader(owner.token))).status).toBe(200);

    const browse = await api().get('/api/items');
    expect(browse.body.data.items).toHaveLength(0);

    const mine = await api().get('/api/items/mine').set(authHeader(owner.token));
    expect(mine.body.data.items).toHaveLength(1);
  });

  it('item details include public owner info only', async () => {
    const { token } = await createUser();
    const item = await createItem(token);
    const res = await api().get(`/api/items/${item._id}`);
    expect(res.body.data.item.owner.name).toBeDefined();
    expect(res.body.data.item.owner.email).toBeUndefined();
  });
});

describe('Browsing: search, filters, sort, pagination', () => {
  async function seed() {
    const { token } = await createUser();
    await createItem(token, { title: 'Canon DSLR camera', category: 'cameras', pricePerDay: 600, city: 'Pune' });
    await createItem(token, { title: 'GoPro Hero action camera', category: 'cameras', pricePerDay: 400, city: 'Mumbai' });
    await createItem(token, { title: 'Bosch power drill', category: 'tools', pricePerDay: 150, city: 'Pune' });
    await createItem(token, { title: 'Four-person camping tent', category: 'outdoor', pricePerDay: 300, city: 'Pune' });
  }
  const titles = (res) => res.body.data.items.map((i) => i.title);

  it('searches title/description case-insensitively and partially', async () => {
    await seed();
    const res = await api().get('/api/items?q=CAMER');
    expect(titles(res)).toHaveLength(2);
  });

  it('treats regex symbols in search as plain text', async () => {
    await seed();
    const res = await api().get('/api/items?q=.*');
    expect(res.status).toBe(200);
    expect(titles(res)).toHaveLength(0);
  });

  it('combines category, city and price filters', async () => {
    await seed();
    const res = await api().get('/api/items?category=cameras&city=pune&minPrice=500&maxPrice=700');
    expect(titles(res)).toEqual(['Canon DSLR camera']);
  });

  it('sorts by price', async () => {
    await seed();
    const asc = await api().get('/api/items?sort=price_asc');
    expect(asc.body.data.items.map((i) => i.pricePerDay)).toEqual([150, 300, 400, 600]);
    const desc = await api().get('/api/items?sort=price_desc');
    expect(desc.body.data.items.map((i) => i.pricePerDay)).toEqual([600, 400, 300, 150]);
  });

  it('paginates', async () => {
    await seed();
    const res = await api().get('/api/items?limit=3&page=2');
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.pagination).toEqual({ page: 2, limit: 3, total: 4, pages: 2 });
  });

  it('ignores empty filters and rejects invalid ones', async () => {
    await seed();
    const empty = await api().get('/api/items?category=&city=&minPrice=');
    expect(titles(empty)).toHaveLength(4);

    const bad = await api().get('/api/items?category=spaceships&minPrice=900&maxPrice=100&sort=random');
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.body.details)).toEqual(expect.arrayContaining(['category', 'sort']));
  });

  it('lists categories', async () => {
    const res = await api().get('/api/items/categories');
    expect(res.body.data.categories.length).toBeGreaterThan(5);
  });
});
