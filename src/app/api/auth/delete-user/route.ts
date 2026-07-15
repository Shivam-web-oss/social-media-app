import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authAdmin } from '@/lib/firebase/admin';

const schema = z.object({
  uid: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = schema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'uid is required' } },
        { status: 400 }
      );
    }

    await authAdmin.deleteUser(result.data.uid);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: 'DELETE_FAILED', message: error.message || 'Failed to delete user' } },
      { status: 500 }
    );
  }
}
