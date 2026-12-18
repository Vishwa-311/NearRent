import { useMemo, useState } from 'react';
import {
  MAX_RENTAL_DAYS,
  addDaysKey,
  daysInclusive,
  formatMonth,
  monthGrid,
  monthKey,
  shiftMonth,
  todayKey,
} from '../../utils/dates';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS_AHEAD = 12;

// Month view for picking a rental range.
// Click a start day, then an end day (click the same day twice for a 1-day rental).
// Past days and days already booked can't be picked, and a range can't span them.
export default function AvailabilityCalendar({ booked, start, end, onChange, disabled = false }) {
  const today = todayKey();
  const firstMonth = monthKey(today);
  const lastMonth = shiftMonth(firstMonth, MONTHS_AHEAD);
  const [month, setMonth] = useState(monthKey(start || today));
  const [hint, setHint] = useState('');

  // Expand booked ranges into a Set of day keys for quick lookups.
  const bookedDays = useMemo(() => {
    const days = new Set();
    for (const range of booked) {
      for (let d = range.startDate; d <= range.endDate; d = addDaysKey(d, 1)) days.add(d);
    }
    return days;
  }, [booked]);

  const rangeHitsBooking = (from, to) => {
    for (let d = from; d <= to; d = addDaysKey(d, 1)) if (bookedDays.has(d)) return true;
    return false;
  };

  const handlePick = (day) => {
    setHint('');
    // No start yet, or a full range already chosen: start a new selection.
    if (!start || end || day < start) {
      onChange({ start: day, end: null });
      return;
    }
    if (rangeHitsBooking(start, day)) {
      setHint("Your dates can't include days that are already booked.");
      onChange({ start: day, end: null });
      return;
    }
    if (daysInclusive(start, day) > MAX_RENTAL_DAYS) {
      setHint(`A rental can last at most ${MAX_RENTAL_DAYS} days.`);
      return;
    }
    onChange({ start, end: day });
  };

  const dayClass = (day) => {
    const classes = ['cal__day'];
    if (day === today) classes.push('is-today');
    if (bookedDays.has(day)) classes.push('is-booked');
    if (day === start || day === end) classes.push('is-selected');
    else if (start && end && day > start && day < end) classes.push('is-in-range');
    return classes.join(' ');
  };

  return (
    <div className="cal">
      <div className="cal__header">
        <button
          type="button"
          className="cal__nav"
          onClick={() => setMonth(shiftMonth(month, -1))}
          disabled={month <= firstMonth}
          aria-label="Previous month"
        >
          <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <strong>{formatMonth(month)}</strong>
        <button
          type="button"
          className="cal__nav"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= lastMonth}
          aria-label="Next month"
        >
          <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="cal__grid" role="grid">
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal__weekday">
            {w}
          </span>
        ))}
        {monthGrid(month).map((day, i) =>
          day ? (
            <button
              key={day}
              type="button"
              className={dayClass(day)}
              disabled={disabled || day < today || bookedDays.has(day)}
              onClick={() => handlePick(day)}
              aria-label={`${day}${bookedDays.has(day) ? ' (booked)' : ''}`}
              aria-pressed={day === start || day === end}
            >
              {Number(day.slice(8))}
            </button>
          ) : (
            <span key={`pad-${i}`} />
          )
        )}
      </div>

      <div className="cal__legend">
        <span>
          <i className="cal__swatch cal__swatch--selected" /> Your dates
        </span>
        <span>
          <i className="cal__swatch cal__swatch--booked" /> Booked
        </span>
      </div>
      {hint && <p className="field-error cal__hint">{hint}</p>}
    </div>
  );
}
