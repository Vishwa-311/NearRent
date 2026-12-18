import { daysInclusive, parseDateOnly } from './dates.js';

function normalizeDate(value, label) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`${label} is invalid`);
    return value;
  }
  const parsed = parseDateOnly(value);
  if (!parsed) throw new Error(`${label} must be a valid date (YYYY-MM-DD)`);
  return parsed;
}

function validateRate(value, label, { allowZero = false } = {}) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a valid number`);
  }
  if (allowZero ? value < 0 : value <= 0) {
    throw new Error(`${label} must be ${allowZero ? 'non-negative' : 'greater than zero'}`);
  }
  return value;
}

// Finds the cheapest valid combination of months (30d), weeks (7d), and days (1d)
// that covers at least `totalDays` using only the rates the owner configured.
function findCheapestCombination(totalDays, dailyPrice, weeklyPrice, monthlyPrice) {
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
      const coveredDays = months * 30 + weeks * 7 + days;
      const extraDays = coveredDays - totalDays;

      const isBetter =
        !best ||
        rentalAmount < best.rentalAmount ||
        (rentalAmount === best.rentalAmount &&
          (extraDays < best.extraDays ||
            (extraDays === best.extraDays &&
              (months > best.months || (months === best.months && weeks > best.weeks)))));

      if (isBetter) {
        best = {
          months,
          weeks,
          days,
          monthlyTotal,
          weeklyTotal,
          dailyTotal,
          rentalAmount,
          extraDays,
        };
      }
    }
  }

  return best;
}

// Reusable backend rental pricing calculation.
// - Accepts startDate, endDate (Date or 'YYYY-MM-DD') and item rates.
// - Calculates inclusive duration and selects the cheapest valid rate combination.
// - Keeps refundable securityDeposit strictly separate from rentalAmount.
export function calculateRentalPricing(item, startDate, endDate) {
  const start = normalizeDate(startDate, 'Start date');
  const end = normalizeDate(endDate, 'End date');
  if (end < start) throw new Error('End date must be on or after the start date');

  const dailyPrice = validateRate(item?.dailyPrice ?? item?.pricePerDay, 'Daily price');
  if (dailyPrice === null) throw new Error('Daily price is required');

  const weeklyPrice = validateRate(item?.weeklyPrice, 'Weekly price');
  const monthlyPrice = validateRate(item?.monthlyPrice, 'Monthly price');
  const securityDeposit = validateRate(item?.securityDeposit ?? 0, 'Security deposit', { allowZero: true }) ?? 0;

  const totalDays = daysInclusive(start, end);
  const combo = findCheapestCombination(totalDays, dailyPrice, weeklyPrice, monthlyPrice);

  const lineItems = [];
  if (combo.months > 0) {
    lineItems.push({ unit: 'month', count: combo.months, rate: monthlyPrice, subtotal: combo.monthlyTotal });
  }
  if (combo.weeks > 0) {
    lineItems.push({ unit: 'week', count: combo.weeks, rate: weeklyPrice, subtotal: combo.weeklyTotal });
  }
  if (combo.days > 0) {
    lineItems.push({ unit: 'day', count: combo.days, rate: dailyPrice, subtotal: combo.dailyTotal });
  }

  return {
    days: totalDays,
    rates: {
      dailyPrice,
      weeklyPrice,
      monthlyPrice,
      securityDeposit,
    },
    breakdown: {
      months: combo.months,
      weeks: combo.weeks,
      days: combo.days,
      monthlyTotal: combo.monthlyTotal,
      weeklyTotal: combo.weeklyTotal,
      dailyTotal: combo.dailyTotal,
      items: lineItems,
    },
    rentalAmount: combo.rentalAmount,
    securityDeposit,
    totalPayableAtPickup: combo.rentalAmount + securityDeposit,
  };
}
