export function rupeesToPaise(value: string | number): number {
  const normalized = typeof value === 'number' ? String(value) : value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Enter a valid INR amount with at most two decimal places');
  const [whole, fraction = ''] = normalized.split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise)) throw new Error('Amount is too large');
  return paise;
}

export function paiseToRupees(paise: number): string { return (paise / 100).toFixed(2); }
export function percentageToBasisPoints(value: string | number): number {
  const percentage = Number(value);
  const basisPoints = Math.round(percentage * 100);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100 || Math.abs(basisPoints / 100 - percentage) > 1e-9) throw new Error('Percentage must be between 0 and 100 with at most two decimals');
  return basisPoints;
}
export function basisPointsToPercentage(value: number): string { return (value / 100).toFixed(2); }
