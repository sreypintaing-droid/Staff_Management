function toCents(value, field = 'amount') {
  const text = String(value);
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) {
    const error = new Error(`${field} must be a non-negative amount with at most two decimal places.`);
    error.status = 422;
    throw error;
  }
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    const error = new Error(`${field} exceeds the supported amount.`);
    error.status = 422;
    throw error;
  }
  return Number(cents);
}

function fromCents(cents) {
  return Number(cents || 0) / 100;
}

function divideRoundHalfUp(numerator, denominator) {
  if (denominator <= 0n) throw new Error('Denominator must be positive.');
  return (numerator + denominator / 2n) / denominator;
}

module.exports = { toCents, fromCents, divideRoundHalfUp };
