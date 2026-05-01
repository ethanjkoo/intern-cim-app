import { NextResponse } from 'next/server';
import { sendEmail } from '../../lib/email';

const TEST_RECIPIENT = 'ethanjkoo@gmail.com';

export async function POST() {
  try {
    await sendEmail({
      to: TEST_RECIPIENT,
      subject: 'Test Email — Ardent CIM App',
      body: 'This is a test from Ardent CIM App.\n\nIf you received this, your email pipeline is working correctly.',
    });

    return NextResponse.json({
      success: true,
      message: `Test email sent to ${TEST_RECIPIENT}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[test-email]', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
