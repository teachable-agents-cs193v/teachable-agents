import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import { PipLookProvider } from "@/components/pip/PipLookProvider";
import { getCurrentUser } from "@/lib/auth/server";
import { parsePipLook } from "@/lib/pipLook";
import "./globals.css";

// The three families from the style tile. next/font self-hosts them at build
// time, so the browser never calls Google and there is no layout shift.
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: {
    default: "Pip · Learn by teaching",
    template: "%s · Pip",
  },
  description:
    "Meet Pip, a curious student who learns from your explanations. Teach concepts, challenge misconceptions, and discover what you understand along the way.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The student's Pip (hair, outfit, accessory) for every drawing of Pip on the
  // page. One session read per request; SiteNav and the pages share it (cache()).
  const user = await getCurrentUser();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${spaceGrotesk.variable} ${inter.variable} ${plexMono.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <PipLookProvider look={parsePipLook(user?.image)}>{children}</PipLookProvider>
      </body>
    </html>
  );
}
