// Subscription dates, derived from the payment records so they can never drift apart.

export const PRICE = 250;
export const METHODS = ['Bank transfer', 'Fawran', 'Cash', 'Card', 'Other'];

/** Calendar day in Qatar (UTC+3, no daylight saving). */
export const qatarDay = (t = Date.now()) => new Date(new Date(t).getTime() + 3 * 3600_000).toISOString().slice(0, 10);

export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

/** Adds calendar months, keeping to the last day of shorter months. */
export function addMonths(day, months) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** The day the client is paid up to; '' if they have never paid. Cancelled payments are ignored. */
export function paidUntil(payments) {
  let anchor = '';
  let months = 0;
  let end = '';
  for (const p of payments.filter((x) => !x.voided_at).sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.id - b.id)) {
    if (!end || p.paid_on > end) { anchor = p.paid_on; months = 0; } // lapsed: a new period starts
    months += p.months;
    end = addMonths(anchor, months);
  }
  return end;
}

export function billingState(until, today = qatarDay()) {
  if (!until) return 'never';
  if (until <= today) return 'overdue';
  return until <= qatarDay(Date.parse(today) + 7 * 86400_000) ? 'soon' : 'paid';
}
