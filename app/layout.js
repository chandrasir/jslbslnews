import './globals.css';
import { SITE } from '../lib/site';

// The public address of THIS website. Facebook needs absolute links in previews.
// Vercel fills VERCEL_PROJECT_PRODUCTION_URL automatically. If you add your own
// domain later, set NEXT_PUBLIC_SITE_URL (e.g. https://news.jucbank.com.np).
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://jucbanknews.vercel.app')
).replace(/\/$/, '');

const DESC = `${SITE.nameEn} — latest news, notices and programs. ${SITE.tagline}`;

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE.shortNp} | समाचार तथा सूचना`,
    template: `%s | ${SITE.shortNp}`,
  },
  description: DESC,
  icons: { icon: SITE.logo },
  openGraph: {
    type: 'website',
    siteName: SITE.shortNp,
    locale: 'ne_NP',
    title: `${SITE.shortNp} | समाचार तथा सूचना`,
    description: DESC,
    images: [{ url: SITE.logo }],
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#15803d',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ne">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
