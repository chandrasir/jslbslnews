import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getImage, getNews, listNews } from '../../../../lib/db';
import { SITE, excerpt, fmtDate } from '../../../../lib/site';
import { dataUrlSize } from '../../../../lib/imageSize';
import { NewsCard, Thumb, tagClass } from '../../../../components/NewsCard';

export const dynamic = 'force-dynamic';

// This is what Facebook / WhatsApp / Viber / Twitter read to build the link preview.
export async function generateMetadata({ params }) {
  const item = await getNews(params.id).catch(() => null);
  if (!item) return { title: 'समाचार फेला परेन' };

  const description = excerpt(item.content, 200);
  const path = `/news/${item.id}`;

  // The news photo (uploaded file or pasted link). Falls back to the logo.
  let image = { url: SITE.logo };
  if (item.image) {
    image = { url: item.image, alt: item.title }; // relative /api/image/... is made absolute by metadataBase
    if (item.image.startsWith('/api/image/')) {
      const size = dataUrlSize(await getImage(item.id).catch(() => null));
      if (size) image = { ...image, ...size };
    }
  }

  return {
    title: item.title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'article',
      url: path,
      siteName: SITE.shortNp,
      locale: 'ne_NP',
      title: item.title,
      description,
      publishedTime: new Date(item.createdAt).toISOString(),
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: item.title,
      description,
      images: [image.url],
    },
  };
}

export default async function Article({ params }) {
  const item = await getNews(params.id).catch(() => null);
  if (!item) notFound();

  const related = (await listNews().catch(() => []))
    .filter((n) => n.id !== item.id)
    .slice(0, 3);
  const paragraphs = item.content.split(/\n+/).filter(Boolean);

  return (
    <>
      <section className="page-banner" style={{ paddingBottom: 80 }}>
        <div className="container">
          <Link href="/news" style={{ color: '#fdba74', fontWeight: 600 }}>← सबै समाचार</Link>
        </div>
      </section>

      <article className="article">
        {item.image && <Thumb item={item} className="cover" />}
        <div className="inner">
          <div className="meta">
            <span className={tagClass(item.category)}>{item.category}</span>
            <span>📅 {fmtDate(item.createdAt)}</span>
            {item.byline && <span>✍️ प्रस्तुत: {item.byline}</span>}
          </div>
          <h1>{item.title}</h1>
          <div className="text">
            {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">More</span>
                <h2>अन्य समाचार</h2>
              </div>
            </div>
            <div className="grid">
              {related.map((n) => <NewsCard key={n.id} item={n} />)}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
