import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import {
  DEFAULT_LOCATION,
  SUPPORTED_SERVICE_AREAS,
  checkServiceArea,
  geolocationErrorMessage,
  parseLocationParams,
} from '../src/config/serviceArea.js';
import {
  __resetNominatimForTests,
  formatNominatimPlace,
  reverseGeocode,
  searchLocations,
} from '../src/api/nominatim.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  __resetNominatimForTests();
});

describe('Service area configuration', () => {
  it('defaults to Ambarnath, Maharashtra', () => {
    assert.equal(DEFAULT_LOCATION.city, 'Ambarnath');
    assert.equal(DEFAULT_LOCATION.source, 'default');
    assert.equal(SUPPORTED_SERVICE_AREAS.length >= 1, true);
  });

  it('supports Ambarnath, Ambarnath East, and Ambarnath West', () => {
    for (const loc of [
      { label: 'Ambarnath, Maharashtra', city: 'Ambarnath', lat: 19.1825, lng: 73.1926 },
      { label: 'Ambarnath East, Ambarnath', city: 'Ambarnath', lat: 19.188, lng: 73.198 },
      { label: 'Ambarnath West, Ambarnath', city: 'Ambarnath', lat: 19.182, lng: 73.178 },
    ]) {
      const result = checkServiceArea(loc);
      assert.equal(result.supported, true, `Expected ${loc.label} to be supported`);
    }
  });

  it('marks Badlapur and Pune as outside the currently supported service area', () => {
    for (const loc of [
      { label: 'Badlapur, Maharashtra', city: 'Badlapur', lat: 19.1668, lng: 73.2355 },
      { label: 'Pune, Maharashtra', city: 'Pune', lat: 18.5204, lng: 73.8567 },
    ]) {
      const result = checkServiceArea(loc);
      assert.equal(result.supported, false, `Expected ${loc.label} to be unsupported`);
    }
  });

  it('parses valid URL location params and falls back to Ambarnath for invalid/out-of-range coords', () => {
    const valid = parseLocationParams(new URLSearchParams('loc=Ambarnath+East&lat=19.188&lng=73.198&locSource=manual'));
    assert.equal(valid.label, 'Ambarnath East');
    assert.equal(valid.lat, 19.188);
    assert.equal(valid.lng, 73.198);

    for (const qs of ['loc=Bad&lat=999&lng=999', 'loc=Bad&lat=abc&lng=73', 'loc=MissingCoords', '']) {
      const fallback = parseLocationParams(new URLSearchParams(qs));
      assert.equal(fallback.label, DEFAULT_LOCATION.label);
      assert.equal(fallback.source, 'default');
    }
  });

  it('maps browser geolocation error codes to clear messages', () => {
    assert.match(geolocationErrorMessage({ code: 1 }), /permission was denied/i);
    assert.match(geolocationErrorMessage({ code: 2 }), /unavailable/i);
    assert.match(geolocationErrorMessage({ code: 3 }), /timed out/i);
    assert.match(geolocationErrorMessage(new Error('other')), /search manually/i);
  });
});

describe('Nominatim geocoding client', () => {
  it('formats Nominatim results into readable labels', () => {
    const place = formatNominatimPlace({
      place_id: 123,
      lat: '19.188',
      lon: '73.198',
      display_name: 'Ambarnath East, Ambarnath, Thane, Maharashtra, 421501, India',
      address: { suburb: 'Ambarnath East', town: 'Ambarnath', state: 'Maharashtra' },
    });
    assert.equal(place.label, 'Ambarnath East, Ambarnath');
    assert.equal(place.lat, 19.188);
    assert.equal(place.lng, 73.198);
  });

  it('skips short queries and caches repeated searches without extra fetch calls', async () => {
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls += 1;
      assert.match(url, /nominatim\.openstreetmap\.org\/search/);
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            place_id: 1,
            lat: '19.1825',
            lon: '73.1926',
            display_name: 'Ambarnath, Thane, Maharashtra, India',
            address: { town: 'Ambarnath', state: 'Maharashtra' },
          },
        ],
      };
    };

    const tooShort = await searchLocations('A');
    assert.deepEqual(tooShort, []);
    assert.equal(calls, 0);

    const first = await searchLocations('Ambarnath');
    const second = await searchLocations('  ambarnath  ');
    assert.equal(calls, 1);
    assert.equal(first[0].label, 'Ambarnath, Maharashtra');
    assert.equal(second[0].label, 'Ambarnath, Maharashtra');
  });

  it('handles empty results, rate limit (429), and network failures', async () => {
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
    const empty = await searchLocations('Nowhereville');
    assert.deepEqual(empty, []);

    __resetNominatimForTests();
    globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
    await assert.rejects(() => searchLocations('Pune'), /temporarily busy/i);

    __resetNominatimForTests();
    globalThis.fetch = async () => {
      throw new Error('Network down');
    };
    await assert.rejects(() => searchLocations('Badlapur'), /Could not reach the location service/i);
  });

  it('reverse geocodes coordinates and caches nearby lookups', async () => {
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls += 1;
      assert.match(url, /nominatim\.openstreetmap\.org\/reverse/);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          place_id: 99,
          display_name: 'Ambarnath West, Thane, Maharashtra, India',
          address: { suburb: 'Ambarnath West', town: 'Ambarnath', state: 'Maharashtra' },
        }),
      };
    };

    const p1 = await reverseGeocode(19.182, 73.178);
    const p2 = await reverseGeocode(19.18201, 73.17801);
    assert.equal(calls, 1);
    assert.equal(p1.label, 'Ambarnath West, Ambarnath');
    assert.equal(p2.label, 'Ambarnath West, Ambarnath');
  });

  it('enforces >= 1s spacing between uncached Nominatim requests', async () => {
    const timestamps = [];
    globalThis.fetch = async () => {
      timestamps.push(Date.now());
      return { ok: true, status: 200, json: async () => [] };
    };

    await searchLocations('Ambarnath');
    await searchLocations('Badlapur');
    assert.equal(timestamps.length, 2);
    assert.equal(timestamps[1] - timestamps[0] >= 1000, true);
  });
});

describe('LocationSelector component', () => {
  it('renders default Ambarnath location, controls, and unsupported-area notice when outside service area', async () => {
    const vite = await createServer({
      root: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    });

    try {
      const { default: LocationSelector } = await vite.ssrLoadModule('/src/components/location/LocationSelector.jsx');

      const defaultHtml = renderToStaticMarkup(createElement(LocationSelector));
      assert.match(defaultHtml, /Ambarnath, Maharashtra/);
      assert.match(defaultHtml, /Default/);
      assert.match(defaultHtml, /Change location/);
      assert.match(defaultHtml, /Use my location/);
      assert.doesNotMatch(defaultHtml, /not yet supported/);

      const supportedHtml = renderToStaticMarkup(
        createElement(LocationSelector, {
          value: { label: 'Ambarnath East, Ambarnath', city: 'Ambarnath', lat: 19.188, lng: 73.198, source: 'manual' },
        })
      );
      assert.match(supportedHtml, /Ambarnath East, Ambarnath/);
      assert.doesNotMatch(supportedHtml, /not yet supported/);

      const unsupportedHtml = renderToStaticMarkup(
        createElement(LocationSelector, {
          value: { label: 'Pune, Maharashtra', city: 'Pune', lat: 18.5204, lng: 73.8567, source: 'manual' },
          radiusKm: 5,
          onRadiusChange: () => {},
        })
      );
      assert.match(unsupportedHtml, /Pune, Maharashtra/);
      assert.match(unsupportedHtml, /not yet supported/);
      assert.match(unsupportedHtml, /Switch to Ambarnath/);
      assert.match(unsupportedHtml, />2 km</);
      assert.match(unsupportedHtml, />5 km</);
      assert.match(unsupportedHtml, /aria-pressed="true"[^>]*>5 km</);
      assert.match(unsupportedHtml, /aria-pressed="false"[^>]*>2 km</);

      const emptyPickerHtml = renderToStaticMarkup(
        createElement(LocationSelector, {
          value: null,
          emptyLabel: 'No pickup coordinates selected',
          onChange: () => {},
        })
      );
      assert.match(emptyPickerHtml, /No pickup coordinates selected/);
      assert.match(emptyPickerHtml, /Search location/);
      assert.doesNotMatch(emptyPickerHtml, /not yet supported/);

      const { default: ItemCard } = await vite.ssrLoadModule('/src/components/items/ItemCard.jsx');
      const cardHtml = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          null,
          createElement(ItemCard, {
            categoryLabel: 'Tools & DIY',
            item: {
              _id: '507f1f77bcf86cd799439011',
              title: 'Bosch Drill',
              category: 'tools',
              city: 'Ambarnath East',
              pricePerDay: 250,
              isActive: true,
              ratingCount: 0,
              distanceKm: 2.3,
              images: [],
            },
          })
        )
      );
      assert.match(cardHtml, /2\.3 km away/);
      assert.doesNotMatch(cardHtml, /Nearby alternative/);

      const altCardHtml = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          null,
          createElement(ItemCard, {
            categoryLabel: 'Outdoor',
            isAlternative: true,
            item: {
              _id: '507f1f77bcf86cd799439012',
              title: 'Camping Tent',
              category: 'outdoor',
              city: 'Ambarnath',
              pricePerDay: 350,
              isActive: true,
              ratingCount: 0,
              distanceKm: 4.7,
              images: [],
            },
          })
        )
      );
      assert.match(altCardHtml, /Nearby alternative/);
      assert.match(altCardHtml, /4\.7 km away/);
    } finally {
      await vite.close();
    }
  });
});
