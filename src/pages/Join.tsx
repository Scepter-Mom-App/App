import { Navigate, useSearchParams } from 'react-router-dom';
import { isPlanId } from '../../supabase/functions/_shared/plans.ts';
import { savePendingPlan } from '../lib/membership';

/**
 * /join (the link in the Day 7 email): remembers the founding plan on this phone, then the front page
 * takes her through sign-in and setup and opens membership with that plan chosen. One link, no codes.
 * /join?plan=yearly or ?plan=monthly choose another plan.
 */
export function Join() {
  const [params] = useSearchParams();
  const asked = params.get('plan');
  savePendingPlan(asked && isPlanId(asked) ? asked : 'founding');
  return <Navigate to="/" replace />;
}
