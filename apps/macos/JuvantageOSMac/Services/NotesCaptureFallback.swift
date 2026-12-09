import Foundation

/// When AX cannot read the Notes editor, ask Notes.app for the open note (needs Automation).
enum NotesCaptureFallback {
    /// Lightweight check — Notes Apple Events (Automation), not Accessibility.
    static func automationWorks() -> Bool {
        let script = """
        tell application "Notes"
          return (count of windows) as string
        end tell
        """
        guard let out = runOsascript(script)?.trimmingCharacters(in: .whitespacesAndNewlines) else {
            return false
        }
        return out.range(of: #"^\d+$"#, options: .regularExpression) != nil
    }

    /// Full open note text (Brain picks the best imperative line).
    static func noteBody(maxChars: Int = 1500) -> String? {
        guard let raw = runNotesScript()?.trimmingCharacters(in: .whitespacesAndNewlines), raw.count >= 12
        else { return nil }
        return String(raw.prefix(maxChars))
    }

    static func activeLine() -> String? {
        noteBody()
    }

    private static func runNotesScript() -> String? {
        let script = """
        tell application "Notes"
          try
            if (count of windows) is 0 then return ""
            tell front window
              set picked to selected notes
              if (count of picked) > 0 then
                return plaintext of item 1 of picked
              end if
            end tell
            return plaintext of front note
          on error errMsg
            return ""
          end try
        end tell
        """
        return runOsascript(script)
    }

    private static func runOsascript(_ source: String) -> String? {
        let task = Process()
        let pipe = Pipe()
        task.standardOutput = pipe
        task.standardError = Pipe()
        task.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        task.arguments = ["-e", source]
        do {
            try task.run()
            task.waitUntilExit()
            guard task.terminationStatus == 0 else { return nil }
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            return String(data: data, encoding: .utf8)
        } catch {
            return nil
        }
    }
}