import SwiftUI
import WebKit

/// Custom scheme used to serve the bundled game: app://ruinedfpv/index.html
enum GameScheme {
    static let scheme = "app"
    static let host = "ruinedfpv"
    static var startURL: URL { URL(string: "\(scheme)://\(host)/index.html")! }
}

/// Serves files from Bundle.main/WebGame (a folder reference, so js/, css/, fonts/, vendor/ keep their paths).
final class GameSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL?
    private var stopped = Set<ObjectIdentifier>()

    override init() {
        root = Bundle.main.url(forResource: "WebGame", withExtension: nil)?.standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        stopped.remove(ObjectIdentifier(urlSchemeTask as AnyObject))
        guard let url = urlSchemeTask.request.url, let root = root else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        var path = url.path.removingPercentEncoding ?? url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let relative = String(path.drop(while: { $0 == "/" }))
        var fileURL = root.appendingPathComponent(relative).standardizedFileURL

        // Keep every request inside the WebGame folder.
        let rootPath = root.path.hasSuffix("/") ? root.path : root.path + "/"
        guard fileURL.path.hasPrefix(rootPath) else {
            finish(urlSchemeTask, url: url, status: 403, data: Data("Forbidden".utf8), mime: "text/plain")
            return
        }

        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDir), isDir.boolValue {
            fileURL.appendPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: fileURL) else {
            finish(urlSchemeTask, url: url, status: 404, data: Data("Not Found".utf8), mime: "text/plain")
            return
        }
        finish(urlSchemeTask, url: url, status: 200, data: data, mime: Self.mimeType(for: fileURL.pathExtension.lowercased()))
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        stopped.insert(ObjectIdentifier(urlSchemeTask as AnyObject))
    }

    private func finish(_ task: WKURLSchemeTask, url: URL, status: Int, data: Data, mime: String) {
        let id = ObjectIdentifier(task as AnyObject)
        guard !stopped.contains(id) else { stopped.remove(id); return }
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*"
        ]
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.badServerResponse))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "m4a", "aac": return "audio/mp4"
        case "ogg": return "audio/ogg"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "glb": return "model/gltf-binary"
        case "gltf": return "model/gltf+json"
        case "wasm": return "application/wasm"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

/// Weak wrapper so WKUserContentController (which retains its handlers) does not retain the coordinator.
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

/// Full-screen WKWebView hosting the bundled game.
struct GameWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(GameSchemeHandler(), forURLScheme: GameScheme.scheme)
        config.websiteDataStore = .default() // keeps localStorage (settings) between launches
        let proxy = WeakScriptMessageHandler(context.coordinator)
        config.userContentController.add(proxy, name: "adBreak")
        config.userContentController.add(proxy, name: "iap")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.043, green: 0.051, blue: 0.071, alpha: 1)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.bouncesZoom = false
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        if #available(iOS 16.4, *) {
            webView.isInspectable = false
        }

        context.coordinator.webView = webView
        AdManager.shared.webView = webView
        StoreManager.shared.webView = webView
        StoreManager.shared.start()
        webView.load(URLRequest(url: GameScheme.startURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "adBreak")
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "iap")
    }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        weak var webView: WKWebView?

        // JS -> native:
        //   adBreak: window.webkit.messageHandlers.adBreak.postMessage({ reason: 'crash' })
        //   iap:     window.webkit.messageHandlers.iap.postMessage({ action: 'buyRemoveAds' | 'restorePurchases' })
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            let body = message.body as? [String: Any]
            switch message.name {
            case "adBreak":
                let reason = (body?["reason"] as? String) ?? "crash"
                AdManager.shared.showAdBreak(reason: reason)
            case "iap":
                let action = (body?["action"] as? String) ?? ""
                switch action {
                case "buyRemoveAds":
                    Task { await StoreManager.shared.purchaseRemoveAds() }
                case "restorePurchases":
                    Task { await StoreManager.shared.restorePurchases() }
                default:
                    break
                }
            default:
                break
            }
        }

        // Page loaded (or reloaded after the web process was killed): sync the Remove Ads entitlement.
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            StoreManager.shared.syncToGame()
            Task { await StoreManager.shared.refreshEntitlements() }
        }

        // Only block top-level navigation away from the bundled game.
        // Sub-frames, fetch/XHR and WebSockets (PeerJS multiplayer: wss://0.peerjs.com, STUN/TURN) are never touched here.
        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let isMainFrame = navigationAction.targetFrame?.isMainFrame ?? true
            guard isMainFrame else { decisionHandler(.allow); return }
            let scheme = navigationAction.request.url?.scheme?.lowercased() ?? ""
            if scheme == GameScheme.scheme || scheme == "about" || scheme == "blob" || scheme == "data" {
                decisionHandler(.allow)
            } else {
                decisionHandler(.cancel)
            }
        }

        // If the web content process is killed (memory pressure), reload the game instead of showing a blank screen.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: GameScheme.startURL))
        }
    }
}
