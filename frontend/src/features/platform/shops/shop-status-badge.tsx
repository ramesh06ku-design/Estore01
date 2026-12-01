import { Badge } from '@/components/ui/badge';
import { cx } from '@/lib/cx';
import { statusLabels, statusTone } from './format';
import type { ShopStatus } from './types';

export function ShopStatusBadge({ status }: { status: ShopStatus }) {
  return <Badge className={cx(statusTone(status))}>{statusLabels[status]}</Badge>;
}
