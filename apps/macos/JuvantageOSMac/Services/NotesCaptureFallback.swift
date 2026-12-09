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
          if (count of windows) is 0 then return ""
          tell front window
            try
              set picked to selected notes
              if (count of picked) > 0 then
                return plaintext of item 1 of picked
              end if
            end try
            try
              return plaintext of front note
            end try
          end tell
          try
            set acc to default account
            repeat with f in folders of acc
              if name of f is "Quick Notes" then
                repeat with n in notes of f
                  return plaintext of n
                end repeat
              end if
            end repeat
          end try
          return ""
        end tell
        """
        return runOsascript(script)
    }

    private static func runOsascript(_ source: String) -> String? {
        let task = Process()
        let outPipe = Pipe()
        let errPipe = Pipe()
        task.standardOutput = outPipe
        task.standardError = errPipe
        task.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        task.arguments = ["-e", source]
        do {
            try task.run()
            task.waitUntilExit()
            let data = outPipe.fileHandleForReading.readDataToEndOfFile()
            let text = String(data: data, encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if task.terminationStatus == 0, text.count >= 12 {
                return text + "\n"
            }
            let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
            let errText = String(data: errData, encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if !text.isEmpty, text.count >= 12 {
                return text + "\n"
            }
            NSLog(
                "[NotesCaptureFallback] osascript exit=%d len=%d err=%@",
                task.terminationStatus,
                text.count,
                errText
            )
            return nil
        } catch {
            NSLog("[NotesCaptureFallback] osascript failed: \(error.localizedDescription)")
            return nil
        }
    }
}