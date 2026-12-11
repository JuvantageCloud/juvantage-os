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
        guard let out = runOsascript(script, minOutputLength: 0)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        else {
            return false
        }
        return out.range(of: #"^\d+$"#, options: .regularExpression) != nil
    }

    /// Full open note text (Brain picks the best imperative line).
    static func noteBody(maxChars: Int = 1500) -> String? {
        let candidates = [runNotesJXA(), runNotesAppleScript()].compactMap { raw -> String? in
            let t = raw?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            guard t.count >= 12 else { return nil }
            return t
        }
        guard let first = candidates.first else { return nil }
        return String(first.prefix(maxChars))
    }

    static func activeLine() -> String? {
        noteBody()
    }

    private static func runNotesAppleScript() -> String? {
        // Handlers must not be called bare inside `tell application "Notes"` — use inline plaintext/body only.
        let script = """
        tell application "Notes"
          activate
          delay 0.2
          if (count of windows) is 0 then return ""
          try
            set picked to get selection
            if picked is not missing value and (count of picked) > 0 then
              try
                return plaintext of item 1 of picked
              on error
                return body of item 1 of picked
              end try
            end if
          end try
          return ""
        end tell
        """
        return runOsascript(script)
    }

    private static func runNotesJXA() -> String? {
        let script = """
        function run() {
          const Notes = Application('Notes');
          Notes.activate();
          delay(0.2);
          if (Notes.windows.length === 0) return '';
          function textOf(n) {
            try {
              const p = n.plaintext();
              if (p && String(p).length > 0) return String(p);
            } catch (e) {}
            try {
              return String(n.body());
            } catch (e2) {}
            return '';
          }
          try {
            const sel = Notes.selection();
            if (sel && sel.length > 0) {
              const t = textOf(sel[0]);
              if (t.length >= 12) return t;
            }
          } catch (e) {}
          try {
            const win = Notes.windows[0];
            const picked = win.selectedNotes();
            if (picked && picked.length > 0) {
              const t = textOf(picked[0]);
              if (t.length >= 12) return t;
            }
          } catch (e) {}
          let best = null;
          let bestT = 0;
          const cutoff = Date.now() - 14 * 86400000;
          Notes.accounts().forEach(function (acc) {
            acc.folders().forEach(function (fol) {
              try {
                fol.notes().forEach(function (n) {
                  try {
                    const t = n.modificationDate().getTime();
                    if (t > cutoff && t > bestT) {
                      bestT = t;
                      best = n;
                    }
                  } catch (e2) {}
                });
              } catch (e1) {}
            });
          });
          if (best) {
            const t = textOf(best);
            if (t.length >= 12) return t;
          }
          return '';
        }
        """
        return runOsascript(script, minOutputLength: 12, language: "JavaScript")
    }

    private static func runOsascript(
        _ source: String,
        minOutputLength: Int = 12,
        language: String? = nil
    ) -> String? {
        let task = Process()
        let outPipe = Pipe()
        let errPipe = Pipe()
        task.standardOutput = outPipe
        task.standardError = errPipe
        task.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        var args: [String] = []
        if let language {
            args += ["-l", language]
        }
        args += ["-e", source]
        task.arguments = args
        do {
            try task.run()
            task.waitUntilExit()
            let data = outPipe.fileHandleForReading.readDataToEndOfFile()
            let text = String(data: data, encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if task.terminationStatus == 0, text.count >= minOutputLength {
                return text.isEmpty ? "" : text + "\n"
            }
            let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
            let errText = String(data: errData, encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if !text.isEmpty, text.count >= max(minOutputLength, 1) {
                return text + "\n"
            }
            NSLog(
                "[NotesCaptureFallback] osascript(%@) exit=%d len=%d err=%@",
                language ?? "AppleScript",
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