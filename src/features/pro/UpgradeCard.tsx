import type { ProMoment } from '@/features/pro/offer';

interface UpgradeCardProps {
  moment: ProMoment;
  dismissible?: boolean;
  onOpened?: () => void;
}

/** Pro upsells are removed in CoHealth; all on-device features are unlocked. */
export function UpgradeCard(_props: UpgradeCardProps) {
  return null;
}
