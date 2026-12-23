import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu",
  description:
    "Eğitim koçluğu, öğrenci takibi, Zoom görüşme işleyişi ve 15-15 dönem bazlı aylık hakediş yönetim platformu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            duration: 4200,
          }}
        />
      </body>
    </html>
  );
}
