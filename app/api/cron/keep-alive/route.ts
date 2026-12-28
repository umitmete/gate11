// app/api/cron/keep-alive/route.ts
// Vercel Cron Job ile otomatik ping

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
    const timestamp = new Date().toISOString();
    try {
        await prisma.$queryRaw`SELECT 1`;
        return NextResponse.json({
            status: 'alive',
            db: 'connected',
            timestamp,
            message: 'Site ve veritabanı aktif ve çalışıyor',
        });
    } catch (error) {
        console.error('Keep-alive DB ping failed:', error);
        return NextResponse.json(
            {
                status: 'error',
                db: 'disconnected',
                timestamp,
            },
            { status: 500 }
        );
    }
}
