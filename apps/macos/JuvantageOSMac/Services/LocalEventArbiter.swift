import AppKit
import ApplicationServices
import Foundation

/// Change-gated AX capture for Notes/Mail (Fork B). Posts structured deltas to the Brain.
/// UI spec: docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md
final class LocalEventArbiter {
    static let shared = LocalEventArbiter()

    private static let debounceDefaultsKey = "jos.arbiter.debounceSeconds"
    private static let debounceMin: TimeInterval = 0.5
    private static let debounceMax: TimeInterval = 5.0
    private static let debounceDefault: TimeInterval = 1.5

    private(set) var debounceSeconds: TimeInterval = debounceDefault

    /// Legacy label for Settings — live watch uses any foreground app with readable AX text.
    var allowedBundleIds: Set<String> = [
        "com.apple.Notes",
        "com.apple.mail",
        "com.apple.MobileSMS",
        "com.apple.Safari",
        "com.google.Chrome",
        "com.apple.TextEdit",
    ]

    private static let deniedBundleIdPrefixes = ["com.juvantage"]

    private let queue = DispatchQueue(label: "com.juvantage.local-event-arbiter", qos: .utility)
    private var pollTimer: DispatchSourceTimer?
    private var debounceWork: DispatchWorkItem?
    private var lastSampleFingerprint = ""
    private var pendingLine = ""
    private var pendingMeta: (app: String, bundleId: String, title: String?)?
    private var trackedPid: pid_t = 0
    private var trackedBundleId = ""
    private var trackedAppName = ""

    struct LastCapture {
        let at: Date
        let linePreview: String
        let ok: Bool
        let detail: String
    }

    private(set) static var lastCapture: LastCapture?

    private init() {
        loadPersistedDebounce()
    }

    func loadPersistedDebounce() {
        let stored = UserDefaults.standard.double(forKey: Self.debounceDefaultsKey)
        let value =
            stored >= Self.debounceMin
                ? min(stored, Self.debounceMax)
                : Self.debounceDefault
        queue.sync {
            debounceSeconds = value
        }
    }

    /// Desktop settings — clamp, persist, apply to in-flight debounce timer.
    func setDebounceSeconds(_ seconds: TimeInterval) -> TimeInterval {
        let clamped = min(max(seconds, Self.debounceMin), Self.debounceMax)
        queue.sync {
            debounceSeconds = clamped
            debounceWork?.cancel()
            debounceWork = nil
        }
        UserDefaults.standard.set(clamped, forKey: Self.debounceDefaultsKey)
        NSLog("[LocalEventArbiter] Debounce set to %.2fs", clamped)
        return clamped
    }

    /// For Desktop UI — arbiter is idle when this is false.
    static var isAccessibilityTrusted: Bool { AXIsProcessTrusted() }

    static func recordCapture(line: String, ok: Bool, detail: String) {
        lastCapture = LastCapture(
            at: Date(),
            linePreview: String(line.prefix(72)),
            ok: ok,
            detail: detail
        )
    }

    func start() {
        // Never prompt for Accessibility at launch — Notes Pull + Settings → Arbiter only.
        queue.async { [weak self] in
            self?.startPolling()
        }
        if AXIsProcessTrusted() {
            NSLog(
                "[LocalEventArbiter] Armed (debounce %.1fs, %d apps)",
                debounceSeconds,
                allowedBundleIds.count
            )
        } else {
            NSLog("[LocalEventArbiter] Waiting for Accessibility — enable JuvantageOSMac, then keep typing in Notes")
        }
    }

    func stop() {
        queue.async { [weak self] in
            self?.pollTimer?.cancel()
            self?.pollTimer = nil
            self?.debounceWork?.cancel()
        }
    }

    /// One-shot capture from the foreground app (AX). Notes automation is a fallback when AX misses Notes.
    func captureForegroundNow() async -> (ok: Bool, detail: String) {
        await withCheckedContinuation { cont in
            queue.async { [weak self] in
                guard let self else {
                    cont.resume(returning: (false, "Arbiter unavailable"))
                    return
                }
                guard AXIsProcessTrusted() else {
                    let detail =
                        "Enable Accessibility for JuvantageOSMac — Settings → Arbiter, or System Settings → Privacy."
                    LocalEventArbiter.recordCapture(line: "", ok: false, detail: detail)
                    cont.resume(returning: (false, detail))
                    return
                }
                guard let sample = Self.sampleForegroundLine(trackedPid: self.trackedPid, trackedBundleId: self.trackedBundleId, trackedAppName: self.trackedAppName) else {
                    let detail =
                        "No readable text in the front app — focus a text field or note (12+ characters), then try again."
                    LocalEventArbiter.recordCapture(line: "", ok: false, detail: detail)
                    cont.resume(returning: (false, detail))
                    return
                }
                Task { @MainActor in
                    await BrainClient.shared.ensureDevLoginIfNeeded()
                    let result = await BrainClient.shared.postArbiterDelta(
                        app: sample.app,
                        bundleId: sample.bundleId,
                        activeLine: sample.line,
                        windowTitle: sample.title
                    )
                    cont.resume(returning: result)
                }
            }
        }
    }

    /// Back-compat bridge name — same as foreground capture (Notes uses AX + automation fallback).
    func captureNotesNow() async -> (ok: Bool, detail: String) {
        await captureForegroundNow()
    }

    private func startPolling() {
        pollTimer?.cancel()
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now() + 0.5, repeating: .milliseconds(450))
        timer.setEventHandler { [weak self] in self?.pollFrontApp() }
        timer.resume()
        pollTimer = timer
    }

    private func pollFrontApp() {
        guard AXIsProcessTrusted() else { return }
        guard let front = NSWorkspace.shared.frontmostApplication else { return }
        let pid: pid_t
        let bundleId: String
        let appName: String
        if isHost(front) {
            guard trackedPid > 0, !Self.isDeniedBundle(trackedBundleId) else { return }
            pid = trackedPid
            bundleId = trackedBundleId
            appName = trackedAppName
        } else {
            guard let bid = front.bundleIdentifier, !Self.isDeniedBundle(bid) else { return }
            pid = front.processIdentifier
            bundleId = bid
            appName = front.localizedName ?? bid
            trackedPid = pid
            trackedBundleId = bundleId
            trackedAppName = appName
        }

        var snap = AxActiveLineReader.read(pid: pid)
        var line = snap?.line
        if line == nil, bundleId == "com.apple.Notes" {
            line = NotesCaptureFallback.activeLine()
            if line != nil {
                snap = AxActiveLineReader.Snapshot(line: line!, windowTitle: snap?.windowTitle, cursorLine: 0)
            }
        }
        guard let line else {
            if bundleId == "com.apple.Notes" {
                LocalEventArbiter.recordCapture(
                    line: "",
                    ok: false,
                    detail: AXIsProcessTrusted()
                        ? "Notes unreadable — allow Jos to control Notes in Privacy → Automation"
                        : "Enable Accessibility for JuvantageOSMac"
                )
            }
            return
        }
        let fingerprint = "\(bundleId)|\(line)"
        guard fingerprint != lastSampleFingerprint else { return }
        lastSampleFingerprint = fingerprint

        pendingLine = line
        pendingMeta = (app: appName, bundleId: bundleId, title: snap?.windowTitle)

        debounceWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.flushPending()
        }
        debounceWork = work
        queue.asyncAfter(deadline: .now() + debounceSeconds, execute: work)
    }

    private func flushPending() {
        guard let meta = pendingMeta else { return }
        let line = pendingLine
        guard line.count >= 12 else { return }

        Task { @MainActor in
            await BrainClient.shared.ensureDevLoginIfNeeded()
            await BrainClient.shared.postArbiterDelta(
                app: meta.app,
                bundleId: meta.bundleId,
                activeLine: line,
                windowTitle: meta.title
            )
        }
    }

    private func isHost(_ app: NSRunningApplication) -> Bool {
        if app.bundleIdentifier == Bundle.main.bundleIdentifier { return true }
        let name = (app.localizedName ?? "").lowercased()
        return name.contains("juvantage")
    }

    private static func isDeniedBundle(_ bundleId: String) -> Bool {
        deniedBundleIdPrefixes.contains { bundleId.hasPrefix($0) }
            || bundleId == Bundle.main.bundleIdentifier
    }

    private static func sampleForegroundLine(
        trackedPid: pid_t,
        trackedBundleId: String,
        trackedAppName: String
    ) -> (app: String, bundleId: String, title: String?, line: String)? {
        guard let front = NSWorkspace.shared.frontmostApplication else { return nil }
        let pid: pid_t
        let bundleId: String
        let appName: String
        if front.bundleIdentifier == Bundle.main.bundleIdentifier
            || (front.localizedName ?? "").lowercased().contains("juvantage")
        {
            guard trackedPid > 0, !isDeniedBundle(trackedBundleId) else { return nil }
            pid = trackedPid
            bundleId = trackedBundleId
            appName = trackedAppName
        } else {
            guard let bid = front.bundleIdentifier, !isDeniedBundle(bid) else { return nil }
            pid = front.processIdentifier
            bundleId = bid
            appName = front.localizedName ?? bid
        }

        var snap = AxActiveLineReader.read(pid: pid)
        var line = snap?.line
        if line == nil, bundleId == "com.apple.Notes" {
            line = NotesCaptureFallback.noteBody() ?? NotesCaptureFallback.activeLine()
            if line != nil {
                snap = AxActiveLineReader.Snapshot(line: line!, windowTitle: snap?.windowTitle, cursorLine: 0)
            }
        }
        guard let line, line.count >= 12 else { return nil }
        return (app: appName, bundleId: bundleId, title: snap?.windowTitle, line: line)
    }
}

// MARK: - AX active line (role-filtered)

private enum AxActiveLineReader {
    struct Snapshot {
        let line: String
        let windowTitle: String?
        let cursorLine: Int
    }

    private static let allowedRoles: Set<String> = ["AXTextArea", "AXTextField", "AXComboBox"]

    static func read(pid: pid_t) -> Snapshot? {
        let appEl = AXUIElementCreateApplication(pid)
        var windowTitle: String?
        if let window = copyElement(appEl, kAXFocusedWindowAttribute as String) {
            windowTitle = trimmed(copyString(window, kAXTitleAttribute as String), max: 200)
        }

        guard let focused = copyElement(appEl, kAXFocusedUIElementAttribute as String) else {
            return nil
        }
        let target = roleAllowed(focused) ? focused : findEditable(in: focused, depth: 5) ?? focused
        guard roleAllowed(target) else { return nil }

        guard let full = copyString(target, kAXValueAttribute as String), full.count >= 12 else {
            if let sel = trimmed(copyString(target, kAXSelectedTextAttribute as String), max: 600), sel.count >= 12 {
                return Snapshot(line: sel, windowTitle: windowTitle, cursorLine: 0)
            }
            return nil
        }

        let location = selectedLocation(in: target) ?? (full as NSString).length
        if let line = lineAt(location: location, in: full), line.count >= 12 {
            return Snapshot(line: line, windowTitle: windowTitle, cursorLine: location)
        }
        let compact = trimmed(full.replacingOccurrences(of: "\n", with: " "), max: 400)
        if let compact, compact.count >= 12, !compact.contains("\n") {
            return Snapshot(line: compact, windowTitle: windowTitle, cursorLine: location)
        }
        return nil
    }

    private static func roleAllowed(_ element: AXUIElement) -> Bool {
        guard let role = copyString(element, kAXRoleAttribute as String) else { return false }
        return allowedRoles.contains(role)
    }

    private static func findEditable(in element: AXUIElement, depth: Int) -> AXUIElement? {
        if roleAllowed(element) { return element }
        if depth <= 0 { return nil }
        var rawKids: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &rawKids) == .success,
              let kids = rawKids as? [AXUIElement]
        else { return nil }
        for kid in kids.prefix(20) {
            if let hit = findEditable(in: kid, depth: depth - 1) { return hit }
        }
        return nil
    }

    private static func selectedLocation(in element: AXUIElement) -> Int? {
        var rawRange: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, kAXSelectedTextRangeAttribute as CFString, &rawRange) == .success,
              let axValue = rawRange
        else { return nil }
        var range = CFRange()
        guard AXValueGetValue(axValue as! AXValue, .cfRange, &range) else { return nil }
        return max(0, range.location)
    }

    private static func lineAt(location: Int, in full: String) -> String? {
        let ns = full as NSString
        let loc = min(max(0, location), ns.length)
        var start = 0
        var end = 0
        var contentsEnd = 0
        ns.getLineStart(&start, end: &end, contentsEnd: &contentsEnd, for: NSRange(location: loc, length: 0))
        let slice = ns.substring(with: NSRange(location: start, length: end - start))
        return trimmed(slice, max: 400)
    }

    private static func copyElement(_ element: AXUIElement, _ attribute: String) -> AXUIElement? {
        var raw: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, attribute as CFString, &raw) == .success, let raw else {
            return nil
        }
        return (raw as! AXUIElement)
    }

    private static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
        var raw: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, attribute as CFString, &raw) == .success else { return nil }
        return raw as? String
    }

    private static func trimmed(_ raw: String?, max: Int) -> String? {
        guard let raw else { return nil }
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return nil }
        return String(t.prefix(max))
    }
}