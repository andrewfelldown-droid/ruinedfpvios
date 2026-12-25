import Foundation
import WebKit

/// Handles the ad break the game fires on a crash after 2 minutes of play
/// (JS: window.webkit.messageHandlers.adBreak.postMessage({ reason: 'crash' })).
/// v1 ships WITHOUT the AdMob SDK, so every break completes immediately and the game never hangs.
@MainActor
final class AdManager {
    static let shared = AdManager()
    weak var webView: WKWebView?
    private var breakInFlight = false

    private init() {}

    func showAdBreak(reason: String) {
        guard !breakInFlight else { return }
        breakInFlight = true

        // Player bought Remove Ads: skip the ad and resume right away.
        if StoreManager.shared.adsRemoved {
            finishAdBreak()
            return
        }

        NSLog("RuinedFPV: ad break requested (%@)", reason)

        // ---------------------------------------------------------------------
        // Google AdMob interstitial drop-in (later version):
        // 1. Add the Google Mobile Ads SDK (Swift Package: https://github.com/googleads/swift-package-manager-google-mobile-ads).
        // 2. Add GADApplicationIdentifier (YOUR_ADMOB_APP_ID) + SKAdNetworkItems to Info.plist,
        //    and call GADMobileAds.sharedInstance().start(completionHandler: nil) on launch.
        // 3. Replace the immediate completion below with:
        //
        //    import GoogleMobileAds
        //    GADInterstitialAd.load(withAdUnitID: "YOUR_ADMOB_INTERSTITIAL_UNIT_ID", request: GADRequest()) { [weak self] ad, error in
        //        guard let self = self else { return }
        //        guard let ad = ad, error == nil,
        //              let root = self.webView?.window?.rootViewController else {
        //            self.finishAdBreak(); return   // no fill / error: never block the player
        //        }
        //        ad.fullScreenContentDelegate = self   // call finishAdBreak() in adDidDismissFullScreenContent / didFailToPresentFullScreenContentWithError
        //        ad.present(fromRootViewController: root)
        //    }
        // ---------------------------------------------------------------------

        finishAdBreak()
    }

    /// Tells the game the ad break is over so it resumes play and audio.
    func finishAdBreak() {
        breakInFlight = false
        webView?.evaluateJavaScript("window.__onAdBreakComplete && window.__onAdBreakComplete()", completionHandler: nil)
    }
}
