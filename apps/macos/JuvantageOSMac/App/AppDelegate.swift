import AppKit
import SwiftUI

@MainActor
final class ShellController: ObservableObject {
    static let shared = ShellController()

    private var agentPanel: NSPanel?
    private var quickSheetPanel: NSPanel?
    private var desktopWindow: NSWindow?

    func setupAgentPanel() {
        guard agentPanel == nil else { return }

        let panel = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: 72, height: 72),
            styleMask: [.nonactivatingPanel, .borderless],
            backing: .buffered,
            defer: false
        )
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.ignoresMouseEvents = false
        panel.isMovableByWindowBackground = true

        let host = NSHostingView(
            rootView: AgentFloatView { [weak self] in
                self?.toggleQuickSheet()
            }
        )
        host.autoresizingMask = [.width, .height]
        host.frame = panel.contentView!.bounds
        panel.contentView = host
        panel.contentMinSize = NSSize(width: 72, height: 72)
        positionAgent(panel)
        panel.orderFrontRegardless()
        agentPanel = panel
    }

    func toggleQuickSheet() {
        if let quickSheetPanel, quickSheetPanel.isVisible {
            quickSheetPanel.orderOut(nil)
            return
        }
        showQuickSheet()
    }

    func showQuickSheet() {
        AmbientSampler.rememberFrontWindow()
        Task { @MainActor in
            await BrainClient.shared.ensureDevLoginIfNeeded()
            await BrainClient.shared.pushEpisodicFromFrontWindow()
            OsWebViewRegistry.injectAuthTokenIntoWebViews()
        }
        if quickSheetPanel == nil {
            let panel = NSPanel(
                contentRect: NSRect(x: 0, y: 0, width: 380, height: 520),
                styleMask: [.titled, .closable, .fullSizeContentView, .nonactivatingPanel],
                backing: .buffered,
                defer: false
            )
            panel.title = "Quick sheet"
            panel.titlebarAppearsTransparent = true
            panel.isFloatingPanel = true
            panel.level = .floating
            panel.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
            let host = NSHostingView(
                rootView: QuickSheetPanelView { [weak self] loopId in
                    self?.openDesktop(loopId: loopId)
                }
            )
            panel.contentView = host
            positionQuickSheet(relativeTo: agentPanel, panel: panel)
            quickSheetPanel = panel
        }
        quickSheetPanel?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func openDesktop(loopId: String? = nil) {
        AmbientSampler.rememberFrontWindow()
        OsWebViewRegistry.pendingDesktopLoopId = loopId
        Task { @MainActor in
            await BrainClient.shared.ensureDevLoginIfNeeded()
            OsWebViewRegistry.injectAuthTokenIntoWebViews()
        }
        if desktopWindow == nil {
            let window = NSWindow(
                contentRect: NSRect(x: 0, y: 0, width: 980, height: 680),
                styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                backing: .buffered,
                defer: false
            )
            window.title = "Juvantage OS"
            window.titlebarAppearsTransparent = true
            window.titleVisibility = .hidden
            window.backgroundColor = .clear
            window.isOpaque = false
            window.isMovableByWindowBackground = true
            window.minSize = NSSize(width: 880, height: 620)
            window.setContentSize(NSSize(width: 980, height: 680))
            window.center()
            window.contentView = NSHostingView(rootView: DesktopWindowView())
            window.isReleasedWhenClosed = false
            desktopWindow = window
        }
        desktopWindow?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        quickSheetPanel?.orderOut(nil)
        OsWebViewRegistry.focusPendingDesktopLoopIfLoaded()
    }

    private func positionAgent(_ panel: NSPanel) {
        guard let screen = NSScreen.main?.visibleFrame else { return }
        let x = screen.maxX - panel.frame.width - 28
        let y = screen.minY + 36
        panel.setFrameOrigin(NSPoint(x: x, y: y))
    }

    private func positionQuickSheet(relativeTo agent: NSPanel?, panel: NSPanel) {
        guard let agent else {
            panel.center()
            return
        }
        let ax = agent.frame.origin.x
        let ay = agent.frame.origin.y
        let x = ax + agent.frame.width - panel.frame.width
        let y = ay + agent.frame.height + 12
        panel.setFrameOrigin(NSPoint(x: x, y: y))
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidBecomeActive(_ notification: Notification) {
        DispatchQueue.global(qos: .utility).async {
            let snap = AmbientSampler.accessibilitySnapshot()
            NSLog(
                "[JOS] didBecomeActive axTrusted=%@ path=%@",
                snap.trusted ? "yes" : "no",
                snap.runPath
            )
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        Task { @MainActor in
            await BrainClient.shared.refreshHealth()
            if LaunchPolicy.hasCompletedOnboarding {
                AppRuntime.shared.installGlobalShortcuts()
                LocalEventArbiter.shared.start()
                ShellController.shared.setupAgentPanel()
                await BrainClient.shared.ensureDevLoginIfNeeded()
                OsWebViewRegistry.injectAuthTokenIntoWebViews()
                LaunchPolicy.hideHubWindows()
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }
}

// MARK: - Calm launch (kept in AppDelegate.swift so Xcode target membership never drifts)

enum LaunchPolicy {
    private static let onboardKey = "juv_os_onboarding_v1"

    static var hasCompletedOnboarding: Bool {
        get { UserDefaults.standard.bool(forKey: onboardKey) }
        set { UserDefaults.standard.set(newValue, forKey: onboardKey) }
    }

    @MainActor
    static func finishOnboarding() {
        hasCompletedOnboarding = true
        AppRuntime.shared.installGlobalShortcuts()
        ShellController.shared.setupAgentPanel()
        hideHubWindows()
    }

    @MainActor
    static func hideHubWindows() {
        for window in NSApp.windows {
            let title = window.title.lowercased()
            if title.isEmpty || title.contains("juvantage") {
                if window.frame.width < 520, window.frame.height < 320 {
                    window.orderOut(nil)
                }
            }
        }
    }
}

@MainActor
final class AppRuntime {
    static let shared = AppRuntime()

    private var clipMonitors: [Any] = []
    private var installed = false

    func installGlobalShortcuts() {
        guard !installed else { return }
        installed = true
        registerClipHotkey()
        VoiceController.shared.startMonitors()
    }

    private func registerClipHotkey() {
        let handler: (NSEvent) -> Void = { event in
            guard event.modifierFlags.contains([.command, .shift]),
                  event.charactersIgnoringModifiers?.lowercased() == "l"
            else { return }
            OsWebViewRegistry.broadcastClipHotkey()
            Task { @MainActor in
                ShellController.shared.toggleQuickSheet()
            }
        }
        if let global = NSEvent.addGlobalMonitorForEvents(matching: .keyDown, handler: handler) {
            clipMonitors.append(global)
        }
        let local = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            handler(event)
            return event
        }
        clipMonitors.append(local)
    }
}
