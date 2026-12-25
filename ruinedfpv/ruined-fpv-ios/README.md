# Ruined: FPV — iOS App Store wrapper

1. Bundle ID `com.drewfelldown.ruinedfpv` · version 1.0.0 (build 1) · team `95LV33FHT5` · iOS 16.0+ · name "Ruined: FPV".
2. **Free to play with ads + $4.99 Remove Ads.** After 2 minutes of play, the next drone crash asks the app for an ad break (`adBreak` message, reason `crash`). The game pauses play and audio until native calls `window.__onAdBreakComplete()`. On plain web (no native bridge) nothing pauses. Players who bought Remove Ads never get the break.
3. **Remove Ads IAP (StoreKit 2):** non-consumable `com.drewfelldown.ruinedfpv.removeads`, $4.99. Start Menu buttons **REMOVE ADS $4.99** and **RESTORE PURCHASES** post to `window.webkit.messageHandlers.iap`. Native answers with `window.__setAdsRemoved(true/false)` and `window.__onIapStatus(msg)`. `StoreManager.swift` checks `Transaction.currentEntitlements` at launch and listens to `Transaction.updates`.
4. **Ads:** `AdManager.swift` currently finishes every ad break immediately, so v1 compiles with no third-party SDK. The commented Google AdMob `GADInterstitialAd` drop-in block shows where to plug ads in.
5. SwiftUI + WKWebView serves `RuinedFPV/WebGame` (folder reference) offline via `app://ruinedfpv/index.html`. Audio uses `AVAudioSession` `.playback` + `.mixWithOthers`, so sound plays with the silent switch on. `adBreak` and `iap` handlers use a weak wrapper to avoid retain cycles.
6. Multiplayer (PeerJS lobby, 5-character room code, Laser Tag, bots) needs internet; the wrapper only blocks top-level navigation to outside sites and never blocks fetch/XHR/WebSocket (`wss://`).
7. three.js imports are relative paths and the import map is removed in the bundled copy, so iOS 16.0–16.3 work offline. No service worker.
8. Start menu: the Mod menu is removed; the start screen keeps its style, with SOUND, MENU (top bar, reopens it with RESUME), REMOVE ADS $4.99 and RESTORE PURCHASES. TUNE is unchanged.

## Setup notes
- **Remove Ads in App Store Connect:** open the Ruined: FPV app → Monetization → In-App Purchases → create a **Non-Consumable** with Product ID `com.drewfelldown.ruinedfpv.removeads`, price $4.99, a display name (e.g. "Remove Ads"), description, and a review screenshot. Submit it with the app version. Paid Apps agreement, banking and tax must be complete or purchases will not load. Test with a Sandbox tester.
- **AdMob (later):** create an AdMob app and an interstitial ad unit. Add the Google Mobile Ads SDK Swift package in Xcode/Codemagic, put your AdMob app ID in `Info.plist` as `GADApplicationIdentifier` (replace `YOUR_ADMOB_APP_ID`), add `SKAdNetworkItems`, start the SDK on launch, and replace `YOUR_ADMOB_INTERSTITIAL_UNIT_ID` in the commented block in `AdManager.swift`. Until then no ads are shown.
- **Codemagic:** push this folder to GitHub, run **ios-unsigned** → `RuinedFPV-unsigned.ipa`; for the App Store run **ios-app-store** (App Store Connect API key integration named `codemagic`).
- **App Store Connect checklist:** price Free · add the Remove Ads IAP · upload build · screenshots · description, keywords, support URL · privacy policy URL · App Privacy label · age rating · export compliance answered by `ITSAppUsesNonExemptEncryption=false`.
- `project.yml` has no `info:` block on purpose so XcodeGen never overwrites `RuinedFPV/Info.plist`.
