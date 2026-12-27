import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import { AuthProvider } from "../contexts/AuthContext";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://ai-careerforge.vercel.app"),
  openGraph: { siteName: "AI CareerForge", type: "website" },
  title: "AI CareerForge - Interview Readiness",
  description: "Check your resume and projects against the job you want, then practice an interview built from your own work.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#07071a] text-white">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
