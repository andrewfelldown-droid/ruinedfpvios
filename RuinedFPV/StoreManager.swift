import Foundation
import StoreKit
import WebKit

/// StoreKit 2 non-consumable "Remove Ads" purchase.
/// Product ID: com.drewfelldown.ruinedfpv.removeads ($4.99)
@MainActor
final class StoreManager {
    static let shared = StoreManager()
    static let removeAdsID = "com.drewfelldown.ruinedfpv.removeads"

    private(set) var adsRemoved = false
    weak var webView: WKWebView?
    private var updatesTask: Task<Void, Never>?
    private var product: Product?

    private init() {}

    /// Call once at launch: read current entitlements and keep listening for changes
    /// (purchases on other devices, refunds, Ask to Buy approvals).
    func start() {
        guard updatesTask == nil else { return }
        updatesTask = Task.detached { [weak self] in
            for await update in Transaction.updates {
                guard let self = self else { return }
                if case .verified(let transaction) = update {
                    await transaction.finish()
                }
                await self.refreshEntitlements()
            }
        }
        Task { await refreshEntitlements() }
    }

    /// Reads Transaction.currentEntitlements and pushes the result into the game.
    func refreshEntitlements() async {
        var owned = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == Self.removeAdsID,
               transaction.revocationDate == nil {
                owned = true
            }
        }
        adsRemoved = owned
        syncToGame()
    }

    func purchaseRemoveAds() async {
        if adsRemoved {
            syncToGame()
            status("ADS ALREADY REMOVED")
            return
        }
        status("CONTACTING APP STORE...")
        do {
            let product = try await loadProduct()
            guard let product = product else {
                status("REMOVE ADS IS NOT AVAILABLE RIGHT NOW")
                return
            }
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    await transaction.finish()
                    if transaction.productID == Self.removeAdsID && transaction.revocationDate == nil {
                        adsRemoved = true
                    }
                    await refreshEntitlements()
                    status(adsRemoved ? "ADS REMOVED - THANK YOU!" : "PURCHASE COULD NOT BE CONFIRMED")
                case .unverified:
                    status("PURCHASE COULD NOT BE VERIFIED")
                }
            case .userCancelled:
                status("PURCHASE CANCELLED")
            case .pending:
                status("PURCHASE PENDING APPROVAL")
            @unknown default:
                status("PURCHASE NOT COMPLETED")
            }
        } catch {
            status("PURCHASE FAILED: \(error.localizedDescription)")
        }
    }

    func restorePurchases() async {
        status("RESTORING PURCHASES...")
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            status(adsRemoved ? "PURCHASES RESTORED - ADS REMOVED" : "NO REMOVE ADS PURCHASE FOUND")
        } catch {
            await refreshEntitlements()
            status("RESTORE FAILED: \(error.localizedDescription)")
        }
    }

    private func loadProduct() async throws -> Product? {
        if let product = product { return product }
        let products = try await Product.products(for: [Self.removeAdsID])
        product = products.first
        return product
    }

    /// Pushes the entitlement into the game: window.__setAdsRemoved(true/false)
    func syncToGame() {
        let js = "window.__setAdsRemoved && window.__setAdsRemoved(\(adsRemoved ? "true" : "false"))"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func status(_ message: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: [message]),
              let json = String(data: data, encoding: .utf8) else { return }
        // json is ["message"]; take element 0 so quotes are escaped safely.
        let js = "window.__onIapStatus && window.__onIapStatus(\(json)[0])"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }
}
