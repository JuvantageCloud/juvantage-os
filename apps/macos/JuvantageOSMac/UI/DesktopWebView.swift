import SwiftUI
import WebKit

struct DesktopWebView: NSViewRepresentable {
    let url: URL
    @Binding var state: LoadState

    enum LoadState {
        case loading
        case ready
        case failed(String)
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(state: $state)
    }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        let bridge = OsWebBridgeHandler.attach(to: config)
        context.coordinator.bridge = bridge
        let web = WKWebView(frame: .zero, configuration: config)
        if #available(macOS 13.3, *) {
            web.isInspectable = true
        }
        bridge.webView = web
        web.navigationDelegate = context.coordinator
        OsWebViewRegistry.register(web)
        web.load(URLRequest(url: url))
        return web
    }

    func updateNSView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        @Binding var state: LoadState
        var bridge: OsWebBridgeHandler?

        init(state: Binding<LoadState>) {
            _state = state
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            bridge?.webView = webView
            OsWebViewRegistry.focusPendingDesktopLoop(on: webView)
            Task { @MainActor in
                await BrainClient.shared.ensureDevLoginIfNeeded()
                Self.injectToken(into: webView)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 8.0) { [weak self] in
                guard let self else { return }
                webView.evaluateJavaScript(
                    "document.getElementById('root') && document.getElementById('root').childElementCount"
                ) { value, _ in
                    let count = value as? Int ?? 0
                    DispatchQueue.main.async {
                        if count > 0 {
                            self.state = .ready
                        } else {
                            self.state = .failed(
                                "Page loaded but React did not start. In Terminal run: npm run dev:os:restart — then open this URL in Safari to confirm: \(AppConfig.desktopWebURL.absoluteString)"
                            )
                        }
                    }
                }
            }
        }

        @MainActor
        private static func injectToken(into webView: WKWebView) {
            guard let token = TokenStore.token else { return }
            let escaped = token.replacingOccurrences(of: "\\", with: "\\\\")
                .replacingOccurrences(of: "'", with: "\\'")
            let js =
                "try { localStorage.setItem('juvantage_os_token', '\(escaped)'); window.dispatchEvent(new Event('juv-os-token')); } catch (e) {}"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            state = .failed(error.localizedDescription)
        }

        func webView(
            _ webView: WKWebView,
            didFailProvisionalNavigation navigation: WKNavigation!,
            withError error: Error
        ) {
            state = .failed(error.localizedDescription)
        }
    }
}

struct DesktopWindowView: View {
    @State private var loadState = DesktopWebView.LoadState.loading

    var body: some View {
        ZStack {
            VisualEffectBackground(material: .sidebar)
                .ignoresSafeArea()
            DesktopWebView(url: AppConfig.desktopWebURL, state: $loadState)
                .ignoresSafeArea()
            if case .loading = loadState {
                VStack(spacing: 8) {
                    ProgressView()
                    Text("Loading Desktop UI…")
                    Text("Run npm run dev:os:restart in Terminal")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(AppConfig.desktopWebURL.absoluteString)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(red: 0.96, green: 0.95, blue: 0.91))
            }
            if case .failed(let msg) = loadState {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Couldn’t load UI").font(.headline)
                    Text(msg).font(.caption)
                    Text("Start: npm run dev:os")
                    Text(AppConfig.desktopWebURL.absoluteString)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .padding(24)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(red: 0.96, green: 0.95, blue: 0.91))
            }
        }
    }
}
