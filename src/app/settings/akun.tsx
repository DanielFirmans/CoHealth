import { Screen } from '@/components/Screen';
import { HuaweiHealthSection } from '@/features/huaweihealth/HuaweiHealthSection';
import { HuaweiAccountSection } from '@/features/watchfaces/HuaweiAccountSection';

/** HUAWEI ID account & two-way Health Kit cloud sync screen (`/settings/akun`). */
export default function AccountSettingsScreen() {
  return (
    <Screen>
      <HuaweiHealthSection />
      <HuaweiAccountSection />
    </Screen>
  );
}
