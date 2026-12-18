import { daysInclusive } from './dates.js';

// Client-side mirror of server/src/utils/pricing.js for instant booking previews.
// The server always recomputes the authoritative amount when creating a booking.
export function calculateRentalPricing(item, startKey, endKey) {
  if (!item || !startKey || !endKey || endKey < startKey) return null;

  const dailyPrice = Number(item.dailyPrice ?? item.pricePerDay);
  if (!Number.isFinite(dailyPrice) || dailyPrice <= 0) return null;

  const weeklyPrice =
    typeof item.weeklyPrice === 'number' && Number.isFinite(item.weeklyPrice) && item.weeklyPrice > 0
      ? item.weeklyPrice
      : null;
  const monthlyPrice =
    typeof item.monthlyPrice === 'number' && Number.isFinite(item.monthlyPrice) && item.monthlyPrice > 0
      ? item.monthlyPrice
      : null;
  const securityDeposit =
    typeof item.securityDeposit === 'number' && Number.isFinite(item.securityDeposit) && item.securityDeposit >= 0
      ? item.securityDeposit
      : 0;

  const totalDays = daysInclusive(startKey, endKey);
  const maxMonths = monthlyPrice ? Math.ceil(totalDays / 30) : 0;
  let best = null;

  for (let months = 0; months <= maxMonths; months += 1) {
    const afterMonths = Math.max(0, totalDays - months * 30);
    const maxWeeks = weeklyPrice ? Math.ceil(afterMonths / 7) : 0;

    for (let weeks = 0; weeks <= maxWeeks; weeks += 1) {
      const days = Math.max(0, afterMonths - weeks * 7);
      const monthlyTotal = months * (monthlyPrice || 0);
      const weeklyTotal = weeks * (weeklyPrice || 0);
      const dailyTotal = days * dailyPrice;
      const rentalAmount = monthlyTotal + weeklyTotal + dailyTotal;
      const extraDays = months * 30 + weeks * 7 + days - totalDays;

      const isBetter =
        !best ||
        rentalAmount < best.rentalAmount ||
        (rentalAmount === best.rentalAmount &&
          (extraDays < best.extraDays ||
            (extraDays === best.extraDays &&
              (months > best.months || (months === best.months && weeks > best.weeks)))));

      if (isBetter) {
        best = { months, weeks, days, monthlyTotal, weeklyTotal, dailyTotal, rentalAmount, extraDays };
      }
    }
  }

  const lineItems = [];
  if (best.months > 0) lineItems.push({ unit: 'month', count: best.months, rate: monthlyPrice, subtotal: best.monthlyTotal });
  if (best.weeks > 0) lineItems.push({ unit: 'week', count: best.weeks, rate: weeklyPrice, subtotal: best.weeklyTotal });
  if (best.days > 0) lineItems.push({ unit: 'day', count: best.days, rate: dailyPrice, subtotal: best.dailyTotal });

  return {
    days: totalDays,
    rentalAmount: best.rentalAmount,
    securityDeposit,
    totalPayableAtPickup: best.rentalAmount + securityDeposit,
    breakdown: {
      months: best.months,
      weeks: best.weeks,
      days: best.days,
      monthlyTotal: best.monthlyTotal,
      weeklyTotal: best.weeklyTotal,
      dailyTotal: best.dailyTotal,
      items: lineItems,
    },
  };
}
