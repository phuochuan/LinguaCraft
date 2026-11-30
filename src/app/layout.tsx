import type { Metadata } from "next";
import { Inter, Geist } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { DarkModeProvider } from "@/hooks/useDarkMode";
import { getDarkModeScript } from "@/hooks/darkModeScript";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LinguaCraft - Nền tảng giảng dạy đa ngôn ngữ",
  description:
    "Không gian quản lý trung tâm ngoại ngữ, giáo viên độc lập và học viên trên cùng một nền tảng.",
  keywords: ["LinguaCraft", "trung tâm ngoại ngữ", "quản lý lớp học", "học ngoại ngữ"],
  icons: {
    icon: [{ url: "/linguacraft-mark.svg", type: "image/svg+xml" }],
  },
  appleWebApp: {
    capable: true,
    title: "LinguaCraft",
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={cn("font-sans", geist.variable)} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
        {/* Dark mode: apply .dark class before React hydrates (no flash) */}
        <script
          dangerouslySetInnerHTML={getDarkModeScript()}
          suppressHydrationWarning
        />
      </head>
      <body suppressHydrationWarning className={`${inter.variable} font-body antialiased`}>
        <DarkModeProvider>
          {children}
        </DarkModeProvider>
      </body>
    </html>
  );
}
