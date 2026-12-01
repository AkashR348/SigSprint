import { useRouter } from 'expo-router';

import { PlanSetup } from '@/components/PlanSetup';

export default function PlanSetupScreen() {
  const router = useRouter();
  // Saving lands on the plan: back to it if it is underneath, and opening it if it is not.
  return <PlanSetup onBack={() => router.back()} onSaved={() => router.dismissTo('/plan')} />;
}
