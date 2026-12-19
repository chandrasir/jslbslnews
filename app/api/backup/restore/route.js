import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/auth';
import { getImage, saveImage, saveNews, saveSub } from '../../../../lib/db';
import { IMG_RE, MAX_IMG } from '../../../../lib/newsInput';
import { CATEGORIES } from '../../../../lib/site';

export const dynamic = 'force-dynamic';

const ID_RE = /^[A-Za-z0-9]{6,24}$/;
const str = (v, max) => String(v ?? '').slice(0, max);
const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

// Admin only. Restores ONE item from a backup file (the admin page sends them one by one,
// so a big backup never hits the request size limit). Existing items with the same id are
// overwritten; everything else stays untouched ("merge").
export async function POST(req) {
  if (!isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const { kind, item: raw, imageData } = body || {};
  if (!['news', 'sub'].includes(kind) || !raw || typeof raw !== 'object') {
    return NextResponse.json({ error: 'Invalid backup item' }, { status: 400 });
  }

  const id = String(raw.id || '');
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const title = str(raw.title, 200).trim();
  const content = str(raw.content, 20000).trim();
  if (!title || !content) return NextResponse.json({ error: 'Empty title/content' }, { status: 400 });

  const now = Date.now();
  const createdAt = num(raw.createdAt, now);
  const category = CATEGORIES.includes(raw.category) ? raw.category : CATEGORIES[0];

  // photo: uploaded photo from the backup, or an external link, or one already stored
  let image = '';
  if (imageData) {
    const data = String(imageData);
    if (!IMG_RE.test(data) || data.length > MAX_IMG) {
      return NextResponse.json({ error: 'Invalid image in backup' }, { status: 400 });
    }
    await saveImage(id, data);
    image = `/api/image/${id}?v=${now}`;
  } else if (typeof raw.image === 'string' && /^https?:\/\//i.test(raw.image) && raw.image.length <= 2000) {
    image = raw.image;
  } else if (typeof raw.image === 'string' && raw.image.startsWith('/api/image/') && (await getImage(id))) {
    image = `/api/image/${id}?v=${now}`;
  }

  if (kind === 'news') {
    await saveNews({
      id,
      title,
      category,
      content,
      image,
      byline: str(raw.byline, 80),
      createdAt,
      updatedAt: num(raw.updatedAt, createdAt),
    });
  } else {
    await saveSub({
      id,
      name: str(raw.name, 80) || '—',
      contact: str(raw.contact, 120),
      showName: raw.showName !== false,
      title,
      category,
      content,
      image,
      createdAt,
    });
  }
  return NextResponse.json({ ok: true });
}
