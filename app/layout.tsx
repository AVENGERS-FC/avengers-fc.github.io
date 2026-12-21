import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';

// خط عربي/لاتيني احترافي، يُستضاف مع الموقع وقت البناء (لا طلبات خارجية للزوار)
const plex = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600', '700'], display: 'swap', variable: '--font-main' });

export const metadata: Metadata = {
  metadataBase: new URL('https://avengers-fc.github.io'),
  title: { default: 'AVENGERS — التطبيق الرسمي', template: '%s · AVENGERS' },
  applicationName: 'AVENGERS',
  description: 'التطبيق الرسمي لإدارة نادي AVENGERS في EA SPORTS FC 27 Pro Clubs',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/favicon-32.png', sizes: '32x32' }, { url: '/brand/logo-on-black.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/icons/icon-180.png', sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: 'AVENGERS', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website', locale: 'ar_SA', siteName: 'AVENGERS',
    title: 'AVENGERS — نادي Pro Clubs', description: 'إدارة نادي AVENGERS في EA SPORTS FC 27 Pro Clubs: المباريات والتشكيلة والنقاط والحضور',
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'شعار AVENGERS' }],
  },
  twitter: { card: 'summary', title: 'AVENGERS — نادي Pro Clubs', images: ['/icons/icon-512.png'] },
};

export const viewport: Viewport = {
  themeColor: '#080A0D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={plex.variable}>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
