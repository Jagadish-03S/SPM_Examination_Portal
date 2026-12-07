import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Module 4 – Software Project Management Examination Portal',
  description: 'Online Examination Platform for Module 4 – Software Project Management',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased font-sans">{children}</body>
    </html>
  );
}
