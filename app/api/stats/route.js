import { NextResponse } from 'next/server';
import { isAdmin } from '../../../lib/auth';
import { getStats, saveStats } from '../../../lib/db';
import { DEFAULT_STATS, cleanStats } from '../../../lib/stats';

export const dynamic = 'force-dynamic';

// Public: the numbers shown on the home page banner
export async function GET() {
  let items = await getStats().catch(() => null);
  if (!Array.isArray(items) || items.length === 0) items = DEFAULT_STATS;
  return NextResponse.json({ items });
}

// Admin only: save new numbers
export async function PUT(req) {
  if (!isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { error, data } = cleanStats(body?.items);
  if (error) return NextResponse.json({ error }, { status: 400 });
  await saveStats(data);
  return NextResponse.json({ items: data });
}
