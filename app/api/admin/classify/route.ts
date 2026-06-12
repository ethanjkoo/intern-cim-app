import { NextRequest, NextResponse } from 'next/server';
import { classifyEmailDebug, classifyEmail } from '../../../lib/emailClassifier';
import { getSessionUser } from '../../../lib/auth';

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { subject = '', body = '', hasAttachment = false } = await req.json() as { subject?: string; body?: string; hasAttachment?: boolean };

  const fresh = classifyEmailDebug(subject, body);

  // Determine if pass 2 (full thread) was responsible for the final result.
  // classifyEmail does the two-pass logic; if fresh pass gives 'replied' but
  // the final result is 'nda_signed', pass 2 was the decider.
  const rawFinalResult = classifyEmail(subject, body);
  // Mirror the real sync rule: nda_signed without attachment → replied
  const finalResult = rawFinalResult === 'nda_signed' && !hasAttachment ? 'replied' : rawFinalResult;
  const usedFullThread = fresh.result === 'replied' && rawFinalResult === 'nda_signed';

  return NextResponse.json({
    result: finalResult,
    pass: usedFullThread ? 2 : 1,
    freshResult: fresh.result,
    scores: fresh.scores,
    firingRules: fresh.firingRules,
    cleanedText: fresh.cleanedText,
  });
}
