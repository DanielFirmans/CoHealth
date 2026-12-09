import { Screen } from '@/components/Screen';
import { HuaweiAccountSection } from '@/features/watchfaces/HuaweiAccountSection';

/** Huawei account screen (`/settings/akun`). */
export default function AccountSettingsScreen() {
  return (
    <Screen>
      <HuaweiAccountSection />
    </Screen>
  );
}
