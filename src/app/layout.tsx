import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { openingScript } from "@/lib/opening";
import { earlyInstallScript } from "@/lib/install-early";
import { platformScript } from "@/lib/platform";
import { WelcomeToast } from "@/components/WelcomeToast";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", style: ["normal", "italic"] });

/**
 * iPhone launch images for the installed app: iOS shows one while the app starts (a blank screen otherwise). Each is the
 * opening animation's first frame (the plate on dark green) at that iPhone's size below the clock, with the strip behind the clock filled in, so the launch image runs straight
 * into the animation. [CSS width, CSS height, pixel ratio]; the files are public/splash/iphone-{w}x{h}@{r}x.png.
 * Remake them if the opening's first frame changes.
 */
const IPHONES: [number, number, number][] = [
  [320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3],
  [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [440, 956, 3], [420, 912, 3],
];
const startupImage = IPHONES.map(([w, h, r]) => ({
  url: `/splash/iphone-${w}x${h}@${r}x.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
}));

export const metadata: Metadata = {
  title: "CheckInn | Premium Restaurant Booking & Fine Dining Club",
  icons: { icon: "/favicon.svg", apple: "/apple-icon.png?v=2" },
  // Opened from the home screen on iPhones: full screen, named CheckInn (the icon is app/apple-icon.png, listed under icons).
  // "default": iOS paints its own cream strip behind the clock (dark clock), chosen as the app opens and kept, so the top of
  // the app is cream; it stays cream above the green opening too. ("black-translucent" would put the page behind a white clock.)
  appleWebApp: { capable: true, title: "CheckInn", statusBarStyle: "default", startupImage },
  description: "Reserve tables at the finest restaurants, unlock flat discounts and join the CheckInn dining club.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#faf8f3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the opening animation's and platform scripts mark <html> before React loads.
    <html lang="en" className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: platformScript }} />
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
        <script dangerouslySetInnerHTML={{ __html: earlyInstallScript }} />
      </head>
      <body className="flex min-h-screen flex-col font-sans">
        {children}
        <WelcomeToast />
      </body>
    </html>
  );
}
