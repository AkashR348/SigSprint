import { useRouter } from 'expo-router';

import { PlanView } from '@/components/PlanView';
import { toParams } from '@/lib/practice';
import { topicPractice } from '@/lib/studyPlan';

export default function PlanScreen() {
  const router = useRouter();
  return (
    <PlanView
      onBack={() => router.dismissTo('/')}
      onEdit={() => router.push('/plan/setup')}
      onStart={(plan, answered, goal) => {
        if (plan.kind === 'topic') router.push({ pathname: '/practice/run', params: toParams(topicPractice(plan.topic, answered, goal)) });
        else if (plan.kind === 'review') router.push('/flashcards/setup');
        else if (plan.kind !== 'exam') router.push({ pathname: '/mock/setup', params: { length: plan.kind === 'halfMock' ? 'half' : 'full' } });
      }}
    />
  );
}
