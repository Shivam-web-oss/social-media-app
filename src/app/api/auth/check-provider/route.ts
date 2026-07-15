import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma/db";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        console.log("check-provider body:", body);
        const email = body.email?.toLowerCase();

        const provider: string | undefined = body.provider;

        if (!email) {
            return NextResponse.json({ success: true, data: { provider: null, email: null } }, { status: 200 });
        }

        const user = await prisma.user.findUnique({
            where: { email },
        });

        const userProvider = user?.authProvider ?? null;
        const userEmail = user?.email ?? null;

        if (userProvider) {
            // If a specific provider was requested, check for mismatch
            if (provider && userProvider !== provider) {
                return NextResponse.json(
                    { success: false, error: { code: 'PROVIDER_MISMATCH', message: `User exists with a different provider: ${userProvider}`, email: userEmail, existingProvider: userProvider } },
                    { status: 400 }
                );
            }
        }

        return NextResponse.json(
            { success: true, data: { provider: userProvider, email: userEmail } },
            { status: 200 }
        );

    } catch (error) {
        console.error('Error checking provider:', error);
        return NextResponse.json({ error: 'Failed to check provider' }, { status: 500 });
    }
}