import type { Metadata } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FirebaseProvider } from '@/components/FirebaseProvider';

export const dynamic = 'force-dynamic';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Evereview — Community Reviews & Local Business Directory',
  description:
    'Search and review anything in the world with 1–7 star ratings, open business profiles, pin businesses on interactive maps, and discover services near you.',
  openGraph: {
    title: 'Evereview — Community Reviews & Local Business Directory',
    description:
      'Search any item or local business near you, add listings on the spot, and share honest 1–7 star ratings and reviews.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Evereview — Community Reviews & Local Business Directory',
    description:
      'Search any item or local business near you, add listings on the spot, and share honest 1–7 star ratings and reviews.',
  },
  verification: {
    google: 'Sf_5GsfZP4QsvzExUu6p1oGGvztq3QddL312u_hIgys',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${barlowCondensed.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-[#F4F3EC] text-[#08141E] antialiased" suppressHydrationWarning>
        <ErrorBoundary>
          <FirebaseProvider>{children}</FirebaseProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
