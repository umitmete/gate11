import { NextResponse } from 'next/server';
import { mkdir, writeFile } from 'fs/promises';
import crypto from 'crypto';
import path from 'path';
import { getSession } from '@/lib/auth';
import {
    isAllowedCampaignImage,
    MAX_CAMPAIGN_IMAGE_BYTES,
} from '@/lib/services/campaign-storage';

function getNormalizedBlobToken(): string | undefined {
    const raw = process.env.BLOB_READ_WRITE_TOKEN;
    if (!raw) return undefined;
    const cleaned = raw
        .trim()
        .replace(/^BLOB_READ_WRITE_TOKEN\s*=\s*/i, '')
        .trim()
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();
    return cleaned || undefined;
}

export async function POST(request: Request) {
    try {
        const session = await getSession();
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const formData = await request.formData();
        const file = formData.get('file') as File | null;

        if (!file || typeof file === 'string') {
            return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
        }

        if (file.size === 0) {
            return NextResponse.json({ error: 'Uploaded file is empty' }, { status: 400 });
        }

        if (file.size > MAX_CAMPAIGN_IMAGE_BYTES) {
            return NextResponse.json({ error: 'Image exceeds maximum size (4 MB)' }, { status: 413 });
        }

        if (!isAllowedCampaignImage(file)) {
            return NextResponse.json(
                { error: 'Only JPG, PNG, WEBP, GIF, and AVIF image files are allowed' },
                { status: 400 }
            );
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const safeExt = (path.extname(file.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg');
        const filename = `instructor_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

        const token = getNormalizedBlobToken();
        const isVercel = Boolean(process.env.VERCEL);

        if (token) {
            try {
                const { put } = await import('@vercel/blob');
                const blob = await put(`instructors/${filename}`, buffer, {
                    access: 'public',
                    addRandomSuffix: false,
                    contentType: file.type || 'image/jpeg',
                    token,
                });
                return NextResponse.json({ url: blob.url });
            } catch (blobError) {
                console.error('Vercel Blob instructor upload failed:', blobError);
                if (isVercel) {
                    return NextResponse.json(
                        { error: blobError instanceof Error ? blobError.message : 'Blob upload failed' },
                        { status: 500 }
                    );
                }
            }
        } else if (isVercel) {
            return NextResponse.json(
                { error: 'BLOB_READ_WRITE_TOKEN is not configured in Vercel environment variables.' },
                { status: 500 }
            );
        }

        const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'instructors');
        await mkdir(uploadDir, { recursive: true });
        const absolutePath = path.join(uploadDir, filename);
        await writeFile(absolutePath, buffer);

        return NextResponse.json({ url: `/uploads/instructors/${filename}` });
    } catch (error) {
        console.error('Upload Error:', error);
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
    }
}
