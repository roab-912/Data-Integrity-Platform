import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Data Integrity Platform",
  description:
    "Ancrage blockchain de l'intégrité de vos données — preuves cryptographiques vérifiables.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
