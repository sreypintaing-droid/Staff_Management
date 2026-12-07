const { calculateLoan, rateToBasisPoints } = require('./loanCalculationService');
const { toCents, fromCents } = require('../utils/money');

describe('loan calculation with integer cents', () => {
  const common = {
    principalCents: 120000,
    annualInterestRate: '18',
    loanTermMonths: 6,
    paymentFrequency: 'monthly',
    disbursementDate: '2026-01-31'
  };

  test('calculates flat interest and reconciles the final installment', () => {
    const result = calculateLoan({ ...common, interestMethod: 'flat' });
    expect(result.totalInterestCents).toBe(10800);
    expect(result.totalRepaymentCents).toBe(130800);
    expect(result.schedule).toHaveLength(6);
    expect(result.schedule.reduce((sum, item) => sum + item.principalCents, 0)).toBe(120000);
    expect(result.schedule.reduce((sum, item) => sum + item.interestCents, 0)).toBe(10800);
    expect(result.schedule[0].dueDate.toISOString().slice(0, 10)).toBe('2026-02-28');
  });

  test('calculates reducing-balance interest and reconciles principal', () => {
    const result = calculateLoan({ ...common, interestMethod: 'reducing_balance' });
    expect(result.totalInterestCents).toBeGreaterThan(0);
    expect(result.totalInterestCents).toBeLessThan(10800);
    expect(result.totalRepaymentCents).toBe(120000 + result.totalInterestCents);
    expect(result.schedule.reduce((sum, item) => sum + item.principalCents, 0)).toBe(120000);
    expect(result.schedule[result.schedule.length - 1].principalCents).toBeGreaterThan(0);
  });

  test('handles zero rate and weekly periods without fractional cents', () => {
    const result = calculateLoan({
      ...common,
      annualInterestRate: '0',
      paymentFrequency: 'weekly',
      interestMethod: 'reducing_balance'
    });
    expect(result.totalInterestCents).toBe(0);
    expect(result.schedule).toHaveLength(26);
    expect(result.schedule.reduce((sum, item) => sum + item.totalDueCents, 0)).toBe(120000);
    expect(result.schedule.every((item) => Number.isInteger(item.totalDueCents))).toBe(true);
  });

  test('rejects negative values and currency precision beyond cents', () => {
    expect(() => toCents('-1')).toThrow();
    expect(() => toCents('1.001')).toThrow();
    expect(() => calculateLoan({ ...common, principalCents: 0, interestMethod: 'flat' })).toThrow();
    expect(rateToBasisPoints('18.25')).toBe(1825);
    expect(fromCents(12345)).toBe(123.45);
  });
});
