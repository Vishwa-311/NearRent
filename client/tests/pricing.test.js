import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { calculateRentalPricing } from '../src/utils/pricing.js';

describe('Client rental pricing helper', () => {
  const rates = { pricePerDay: 200, weeklyPrice: 1000, monthlyPrice: 3000, securityDeposit: 1500 };

  it('matches backend cheapest-combination pricing across daily, weekly, and monthly durations', () => {
    assert.equal(calculateRentalPricing(rates, '2026-12-01', '2026-12-01').rentalAmount, 200);
    assert.equal(calculateRentalPricing(rates, '2026-12-01', '2026-12-06').rentalAmount, 1000); // 6d -> 1w
    assert.equal(calculateRentalPricing(rates, '2026-12-01', '2026-12-10').rentalAmount, 1600); // 1w + 3d
    assert.equal(calculateRentalPricing(rates, '2026-12-01', '2026-12-22').rentalAmount, 3000); // 22d -> 1m
    const res45 = calculateRentalPricing(rates, '2026-12-01', '2027-01-14');
    assert.equal(res45.days, 45);
    assert.equal(res45.rentalAmount, 5200);
    assert.equal(res45.securityDeposit, 1500);
    assert.equal(res45.totalPayableAtPickup, 6700);
  });

  it('keeps daily-only items strictly daily without unconfigured discounts', () => {
    const res = calculateRentalPricing({ pricePerDay: 200 }, '2026-12-01', '2026-12-10');
    assert.equal(res.days, 10);
    assert.equal(res.rentalAmount, 2000);
    assert.equal(res.securityDeposit, 0);
  });
});

describe('Pricing UI components', () => {
  it('renders available pricing tiers and deposit on ItemCard and PricingSummary without showing unavailable tiers as zero', async () => {
    const vite = await createServer({
      root: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    });

    try {
      const { default: PricingSummary } = await vite.ssrLoadModule('/src/components/items/PricingSummary.jsx');
      const { default: ItemCard } = await vite.ssrLoadModule('/src/components/items/ItemCard.jsx');
      const { default: ItemGridSkeleton } = await vite.ssrLoadModule('/src/components/items/ItemGridSkeleton.jsx');
      const { default: BookingPanel } = await vite.ssrLoadModule('/src/components/bookings/BookingPanel.jsx');
      const { AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.js');

      const fullHtml = renderToStaticMarkup(
        createElement(PricingSummary, {
          item: { pricePerDay: 200, weeklyPrice: 1000, monthlyPrice: 3000, securityDeposit: 1500 },
        })
      );
      assert.match(fullHtml, /200.*\/ day/);
      assert.match(fullHtml, /1,000.*\/ week/);
      assert.match(fullHtml, /3,000.*\/ month/);
      assert.match(fullHtml, /Security deposit:.*1,500.*refundable/);

      const dailyOnlyHtml = renderToStaticMarkup(
        createElement(PricingSummary, {
          item: { pricePerDay: 200, securityDeposit: 0 },
        })
      );
      assert.match(dailyOnlyHtml, /200.*\/ day/);
      assert.doesNotMatch(dailyOnlyHtml, /\/ week/);
      assert.doesNotMatch(dailyOnlyHtml, /\/ month/);
      assert.doesNotMatch(dailyOnlyHtml, /Security deposit/);

      const cardHtml = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          null,
          createElement(ItemCard, {
            categoryLabel: 'Tools & DIY',
            item: {
              _id: '507f1f77bcf86cd799439011',
              title: 'Generator',
              category: 'tools',
              city: 'Ambarnath',
              pricePerDay: 200,
              weeklyPrice: 1000,
              monthlyPrice: 3000,
              securityDeposit: 1500,
              isActive: true,
              ratingCount: 0,
              images: [],
            },
          })
        )
      );
      assert.match(cardHtml, /200.*\/ day/);
      assert.match(cardHtml, /1,000 \/ week/);
      assert.match(cardHtml, /3,000 \/ month/);
      assert.match(cardHtml, /1,500 refundable deposit/);

      const skeletonHtml = renderToStaticMarkup(createElement(ItemGridSkeleton, { count: 3, label: 'Finding items...' }));
      assert.match(skeletonHtml, /aria-busy="true"/);
      assert.match(skeletonHtml, /Finding items\.\.\./);

      const bookingHtml = renderToStaticMarkup(
        createElement(
          AuthContext.Provider,
          { value: { isAuthenticated: true, user: { _id: 'u1' } } },
          createElement(
            MemoryRouter,
            { initialEntries: ['/items/1?start=2099-12-01&end=2099-12-06'] },
            createElement(BookingPanel, {
              item: {
                _id: '507f1f77bcf86cd799439011',
                pricePerDay: 200,
                weeklyPrice: 1000,
                monthlyPrice: 3000,
                securityDeposit: 1500,
              },
            })
          )
        )
      );
      assert.match(bookingHtml, /Rental duration/);
      assert.match(bookingHtml, /6 days/);
      assert.match(bookingHtml, /Rental charges/);
      assert.match(bookingHtml, /1,000/);
      assert.match(bookingHtml, /Refundable security deposit/);
      assert.match(bookingHtml, /1,500/);
      assert.match(bookingHtml, /Total amount payable/);
      assert.match(bookingHtml, /2,500/);
    } finally {
      await vite.close();
    }
  });
});
