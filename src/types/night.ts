export interface NightAttempt {
  id: string;
  sessionId: string;
  nightId: string;
  detained: boolean;
  deadlineAt: number | null;
  status: 'ACTIVE' | 'FAILED' | 'CLAIMED';
}
