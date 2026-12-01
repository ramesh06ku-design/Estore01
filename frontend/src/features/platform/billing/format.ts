import { formatPaise, titleCase } from '@/features/platform/dashboard/format';
export { formatPaise, titleCase };
export function signedLedgerAmount(direction: 'debit' | 'credit', paise: number) { return `${direction === 'debit' ? '+' : '−'}${formatPaise(paise)}`; }
export function balanceLabel(paise: number) { return paise > 0 ? 'Outstanding' : paise < 0 ? 'Credit' : 'Settled'; }
