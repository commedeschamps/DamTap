import Footer from "@/components/Footer";
import { SessionProvider } from "@/features/auth/Session";
import { CustomerDataProvider } from "@/features/customer/CustomerData";
import ApplicationShell from "@/components/ApplicationShell";
import type { Metadata } from "next";
import "./fonts.css";
import Providers from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "DamTap — вкусная еда по выгодной цене",
  description:
    "Блюда и продукты из заведений Астаны по выгодным ценам. Находите вкусное и помогайте сокращать пищевые отходы.",
  applicationName: "DamTap",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ru"
      data-scroll-behavior="smooth"
    >
      <head>
        <link
          rel="preload"
          href="/fonts/manrope-latin-variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/manrope-cyrillic-variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <Providers>
          <SessionProvider
            enabled={process.env.NEXT_PUBLIC_AUTH_ENABLED === "true"}
          >
            <CustomerDataProvider>
              <ApplicationShell footer={<Footer />}>
                {children}
              </ApplicationShell>
            </CustomerDataProvider>
          </SessionProvider>
        </Providers>
      </body>
    </html>
  );
}
