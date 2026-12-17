# JuvantageOSMac (host shell)

## Internal validation: Notes arbiter when Accessibility stays “off”

1. `npm run dev:os:restart` (API `3001`, desktop `5173`).
2. **Run** `JuvantageOSMac` in Xcode.
3. **Capture:** Privacy → **Accessibility** → **JuvantageOSMac** ON (live watch any foreground app). Optional: Automation → **Notes** for AppleScript fallback when AX misses Notes.
4. **Accessibility (optional):** Only needed for automatic line-watch in Notes/Mail. The Xcode project has **Development Team** unset — set your Apple team under **Signing & Capabilities**, then ⌘Q the app and **Run** again. Toggle Accessibility for **JuvantageOSMac** if macOS still reports untrusted.

If Pull shows **Loop proposed** but nothing appears, ensure API is up and the host logged in (`ensureHostSession`).

## Tests (brain path)

```bash
cd apps/api && npx tsx --test src/services/osArbiterIngest.test.ts src/services/osHandoffAssist.test.ts
cd packages/shared && npx tsx --test src/imperativeParse.test.ts
```