import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Inter, Newsreader } from "next/font/google";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/auth/constants";
import { getCurrentUser } from "@/lib/auth/current-user";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const serif = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});
const clear = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-clear",
  display: "swap",
});

const themeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )margin_theme=(day|lamplight)(?:;|$)/);var t=m?m[1]:null;if(t!=="day"&&t!=="lamplight"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"lamplight":"day";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;

export const metadata: Metadata = {
  title: { default: "Margin", template: "%s · Margin" },
  description: "A private desk for reading and marking student essays.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F3EA" },
    { media: "(prefers-color-scheme: dark)", color: "#26221D" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const jar = await cookies();
  const theme = user?.theme ?? parseTheme(jar.get(THEME_COOKIE)?.value);

  return (
    <html
      lang="en"
      data-theme={theme ?? undefined}
      className={`${sans.variable} ${serif.variable} ${clear.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
