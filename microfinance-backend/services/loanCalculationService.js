const { divideRoundHalfUp } = require('../utils/money');
const { addDays, addMonthsClamped, parseDate } = require('../utils/dateHelper');

const SCALE = 1000000000000n;
const PERIODS_PER_YEAR = { weekly: 52, bi_weekly: 26, monthly: 12 };

function rateToBasisPoints(value) {
  const text = String(value);
  if (!/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/.test(text)) {
    const error = new Error('annualInterestRate must be between 0 and 100 percent.');
    error.status = 422;
    throw error;
  }
  const [whole, fraction = ''] = text.split('.');
  const bps = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (bps > 10000) {
    const error = new Error('annualInterestRate must be between 0 and 100 percent.');
    error.status = 422;
    throw error;
  }
  return bps;
}

function periodCount(termMonths, frequency) {
  const annualPeriods = PERIODS_PER_YEAR[frequency];
  if (!annualPeriods) {
    const error = new Error('paymentFrequency must be weekly, bi_weekly, or monthly.');
    error.status = 422;
    throw error;
  }
  return Math.ceil(termMonths * annualPeriods / 12);
}

function fixedPow(base, exponent) {
  let result = SCALE;
  let factor = base;
  let power = exponent;
  while (power > 0) {
    if (power % 2 === 1) result = divideRoundHalfUp(result * factor, SCALE);
    power = Math.floor(power / 2);
    if (power) factor = divideRoundHalfUp(factor * factor, SCALE);
  }
  return result;
}

function nextDueDate(start, frequency, installmentNumber) {
  if (frequency === 'monthly') return addMonthsClamped(start, installmentNumber);
  const intervalDays = frequency === 'weekly' ? 7 : 14;
  return addDays(start, intervalDays * installmentNumber);
}

function calculateLoan({ principalCents, annualInterestRate, loanTermMonths, paymentFrequency, interestMethod, disbursementDate }) {
  if (!Number.isSafeInteger(principalCents) || principalCents <= 0) {
    const error = new Error('principalAmount must be greater than zero and have at most two decimal places.');
    error.status = 422;
    throw error;
  }
  if (!Number.isInteger(loanTermMonths) || loanTermMonths < 1 || loanTermMonths > 120) {
    const error = new Error('loanTermMonths must be an integer from 1 to 120.');
    error.status = 422;
    throw error;
  }
  if (!['flat', 'reducing_balance'].includes(interestMethod)) {
    const error = new Error('interestMethod must be flat or reducing_balance.');
    error.status = 422;
    throw error;
  }
  const rateBps = rateToBasisPoints(annualInterestRate);
  const periods = periodCount(loanTermMonths, paymentFrequency);
  const start = parseDate(disbursementDate, 'disbursementDate');
  const schedule = [];

  if (interestMethod === 'flat') {
    const totalInterestCents = Number(divideRoundHalfUp(
      BigInt(principalCents) * BigInt(rateBps) * BigInt(loanTermMonths),
      120000n
    ));
    const basePrincipal = Math.floor(principalCents / periods);
    const baseInterest = Math.floor(totalInterestCents / periods);
    let principalAllocated = 0;
    let interestAllocated = 0;
    for (let index = 1; index <= periods; index += 1) {
      const principal = index === periods ? principalCents - principalAllocated : basePrincipal;
      const interest = index === periods ? totalInterestCents - interestAllocated : baseInterest;
      principalAllocated += principal;
      interestAllocated += interest;
      schedule.push({
        installmentNumber: index,
        dueDate: nextDueDate(start, paymentFrequency, index),
        principalCents: principal,
        interestCents: interest,
        totalDueCents: principal + interest
      });
    }
  } else {
    const rate = divideRoundHalfUp(BigInt(rateBps) * SCALE, BigInt(10000 * PERIODS_PER_YEAR[paymentFrequency]));
    const growth = fixedPow(SCALE + rate, periods);
    const installmentCents = rate === 0n
      ? Number(divideRoundHalfUp(BigInt(principalCents), BigInt(periods)))
      : Number(divideRoundHalfUp(BigInt(principalCents) * rate * growth, SCALE * (growth - SCALE)));
    let balance = principalCents;
    for (let index = 1; index <= periods; index += 1) {
      const interest = Number(divideRoundHalfUp(BigInt(balance) * rate, SCALE));
      const principal = index === periods ? balance : Math.min(balance, Math.max(0, installmentCents - interest));
      const due = principal + interest;
      balance -= principal;
      schedule.push({
        installmentNumber: index,
        dueDate: nextDueDate(start, paymentFrequency, index),
        principalCents: principal,
        interestCents: interest,
        totalDueCents: due
      });
    }
  }

  const totalInterestCents = schedule.reduce((sum, item) => sum + item.interestCents, 0);
  const totalRepaymentCents = schedule.reduce((sum, item) => sum + item.totalDueCents, 0);
  return {
    principalCents,
    annualInterestRateBps: rateBps,
    loanTermMonths,
    paymentFrequency,
    interestMethod,
    installmentCount: periods,
    totalInterestCents,
    totalRepaymentCents,
    installmentAmountCents: schedule[0].totalDueCents,
    schedule
  };
}

module.exports = { calculateLoan, rateToBasisPoints, periodCount };
