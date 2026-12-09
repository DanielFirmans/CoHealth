/** All local Coach features (plans, adaptations, run-walk, feedback) are unlocked in CoHealth without login or Pro. */
export type CoachAccess = 'checking' | 'signedOut' | 'free' | 'pro';

export function useCoachAccess(): CoachAccess {
  return 'pro';
}
