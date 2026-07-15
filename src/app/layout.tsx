import type { Metadata } from 'next';
import { DM_Sans } from 'next/font/google';
import './globals.css';
import { UIProvider } from '@/components/providers/UIProvider';
import { GlobalSocketProvider } from '@/components/providers/GlobalSocketProvider';
const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
});

export const metadata: Metadata = {
  title: 'Whispr — Meet minds first',
  description: 'The next generation platform for authentic connections. Match anonymously, discover their vibe, reveal when ready.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="description" content="Whispr — Meet minds first. The next generation platform for authentic connections." />
        <meta name="theme-color" content="#0D0D0D" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,700&display=swap"
          rel="stylesheet"
        />
        <link 
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&display=swap" 
          rel="stylesheet" 
        />
        <link 
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" 
          rel="stylesheet" 
        />
      </head>
      <body className={`${dmSans.variable} antialiased`}>
        <UIProvider>
          <GlobalSocketProvider>
            {children}
          </GlobalSocketProvider>
        </UIProvider>
      </body>
    </html>
  );
}
