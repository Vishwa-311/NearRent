import { formatPrice } from '../../utils/format';

// Displays configured rental rates and refundable security deposit without ever
// showing unavailable tiers as ₹0.
export default function PricingSummary({ item, compact = false }) {
  const daily = item?.dailyPrice ?? item?.pricePerDay;
  const weekly = item?.weeklyPrice > 0 ? item.weeklyPrice : null;
  const monthly = item?.monthlyPrice > 0 ? item.monthlyPrice : null;
  const deposit = item?.securityDeposit > 0 ? item.securityDeposit : 0;

  if (compact) {
    return (
      <div className="item-card__pricing">
        <p className="item-card__price">
          <strong>{formatPrice(daily)}</strong> / day
        </p>
        {(weekly || monthly) && (
          <p className="item-card__tiers text-muted">
            {[weekly && `${formatPrice(weekly)} / week`, monthly && `${formatPrice(monthly)} / month`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        {deposit > 0 && (
          <p className="item-card__deposit text-muted">
            {formatPrice(deposit)} refundable deposit
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="pricing-tiers">
      <div className="pricing-tiers__list">
        <div className="pricing-tiers__item">
          <span className="pricing-tiers__period">Daily</span>
          <div>
            <strong>{formatPrice(daily)}</strong>
            <span>/ day</span>
          </div>
        </div>
        {weekly && (
          <div className="pricing-tiers__item">
            <span className="pricing-tiers__period">Weekly</span>
            <div>
              <strong>{formatPrice(weekly)}</strong>
              <span>/ week</span>
            </div>
          </div>
        )}
        {monthly && (
          <div className="pricing-tiers__item">
            <span className="pricing-tiers__period">Monthly</span>
            <div>
              <strong>{formatPrice(monthly)}</strong>
              <span>/ month</span>
            </div>
          </div>
        )}
      </div>
      {deposit > 0 && (
        <p className="pricing-tiers__deposit">
          Security deposit: <strong>{formatPrice(deposit)}</strong> refundable
        </p>
      )}
    </div>
  );
}
