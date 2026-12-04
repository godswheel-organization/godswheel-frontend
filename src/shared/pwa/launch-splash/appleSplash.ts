import SCREENS from "./appleSplashScreens.json";

// iOS launch images for the home-screen app. iOS draws one the instant the app icon is tapped, before any
// network request, and the page's own splash (LaunchSplash) takes over as soon as the HTML arrives: without
// them an iPhone shows a blank screen while the page loads. Each must match a phone's screen exactly, or iOS
// ignores it, so there is one per iPhone size (portrait only; the app is portrait).
//
// The images are screenshots of LaunchSplash itself, made by `npm run splash:apple` (scripts/generate-apple-splash.mjs)
// from the list in appleSplashScreens.json. Run it again after changing the splash's look, with the dev server up.
// iOS keeps the images it saw when the app was added to the home screen: re-add the app to see new ones.

export interface AppleSplashScreen {
  // CSS pixels, portrait.
  width: number;
  height: number;
  // Device pixels per CSS pixel.
  ratio: number;
}

export const APPLE_SPLASH_SCREENS: AppleSplashScreen[] = SCREENS;

export const appleSplashPath = ({ width, height, ratio }: AppleSplashScreen) =>
  `/splash/apple-splash-${width * ratio}x${height * ratio}.png`;

// For metadata.appleWebApp.startupImage.
export const APPLE_STARTUP_IMAGES = APPLE_SPLASH_SCREENS.map((screen) => ({
  url: appleSplashPath(screen),
  media: `(device-width: ${screen.width}px) and (device-height: ${screen.height}px) and (-webkit-device-pixel-ratio: ${screen.ratio}) and (orientation: portrait)`,
}));
