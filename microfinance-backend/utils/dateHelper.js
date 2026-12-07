function parseDate(value, field = 'date') {
  const date = new Date(`${value}T12:00:00.000Z`);
  if (!value || Number.isNaN(date.getTime())) {
    const error = new Error(`${field} must be a valid YYYY-MM-DD date.`);
    error.status = 422;
    throw error;
  }
  return date;
}

function dateOnly(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
}

function addMonthsClamped(start, offset) {
  const date = dateOnly(start);
  const day = date.getUTCDate();
  const monthStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1, 12));
  const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0, 12)).getUTCDate();
  monthStart.setUTCDate(Math.min(day, lastDay));
  return monthStart;
}

function addDays(start, days) {
  const date = dateOnly(start);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

module.exports = { parseDate, dateOnly, addMonthsClamped, addDays };
