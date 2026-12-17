import Contacts
import Foundation

/// On-device recipient resolution for Messages handoff (not brain JSON).
enum ContactsResolver {
    struct Match {
        let displayName: String
        let phoneE164: String?
        let source: String
    }

    static func resolve(query: String) -> [String: Any] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2 else {
            return payload(resolved: false, displayName: q, phone: nil, source: "none")
        }

        let status = CNContactStore.authorizationStatus(for: .contacts)
        switch status {
        case .notDetermined:
            var granted = false
            let sem = DispatchSemaphore(value: 0)
            CNContactStore().requestAccess(for: .contacts) { ok, _ in
                granted = ok
                sem.signal()
            }
            sem.wait()
            if !granted {
                return payload(resolved: false, displayName: q, phone: nil, source: "denied")
            }
        case .authorized:
            break
        default:
            return payload(resolved: false, displayName: q, phone: nil, source: "denied")
        }

        if let m = matchRelation(q) ?? matchName(q) {
            return payload(
                resolved: m.phoneE164 != nil,
                displayName: m.displayName,
                phone: m.phoneE164,
                source: m.source
            )
        }
        return payload(resolved: false, displayName: q, phone: nil, source: "none")
    }

    private static func matchRelation(_ query: String) -> Match? {
        let key = query.lowercased()
        let label: String? = switch key {
        case "sister": CNLabelContactRelationSister
        case "brother": CNLabelContactRelationBrother
        case "mother", "mom": CNLabelContactRelationMother
        case "father", "dad": CNLabelContactRelationFather
        case "wife": CNLabelContactRelationWife
        case "husband": CNLabelContactRelationHusband
        case "partner": CNLabelContactRelationPartner
        default: nil
        }
        guard let label else { return nil }

        let store = CNContactStore()
        let keys: [CNKeyDescriptor] = [
            CNContactFormatter.descriptorForRequiredKeys(for: .fullName),
            CNContactPhoneNumbersKey as CNKeyDescriptor,
            CNContactRelationsKey as CNKeyDescriptor,
        ]
        let request = CNContactFetchRequest(keysToFetch: keys)
        var hit: Match?
        try? store.enumerateContacts(with: request) { contact, stop in
            for rel in contact.contactRelations {
                if rel.label == label, let name = CNContactFormatter.string(from: contact, style: .fullName) {
                    hit = Match(
                        displayName: name,
                        phoneE164: firstPhone(contact, preferMobile: true) ?? firstPhone(contact, preferMobile: false),
                        source: "relation"
                    )
                    stop.pointee = true
                    return
                }
            }
        }
        return hit
    }

    private static func matchName(_ query: String) -> Match? {
        let store = CNContactStore()
        let pred = CNContact.predicateForContacts(matchingName: query)
        let keys: [CNKeyDescriptor] = [
            CNContactFormatter.descriptorForRequiredKeys(for: .fullName),
            CNContactPhoneNumbersKey as CNKeyDescriptor,
        ]
        guard let list = try? store.unifiedContacts(matching: pred, keysToFetch: keys), !list.isEmpty else {
            return nil
        }
        let q = query.lowercased()
        var best: (Match, Int)?
        for contact in list {
            let name = CNContactFormatter.string(from: contact, style: .fullName) ?? query
            var score = 0
            let lower = name.lowercased()
            if lower == q { score += 24 }
            else if lower.hasPrefix(q) { score += 16 }
            else if lower.contains(q) { score += 10 }
            if firstPhone(contact, preferMobile: true) != nil { score += 12 }
            else if firstPhone(contact, preferMobile: false) != nil { score += 4 }
            let m = Match(displayName: name, phoneE164: firstPhone(contact, preferMobile: true) ?? firstPhone(contact, preferMobile: false), source: "name")
            if best == nil || score > best!.1 { best = (m, score) }
        }
        return best?.0
    }

    private static func firstPhone(_ contact: CNContact, preferMobile: Bool) -> String? {
        let numbers = contact.phoneNumbers
        let ordered: [CNLabeledValue<CNPhoneNumber>]
        if preferMobile {
            let mobile = numbers.filter { labeled in
                let label = (labeled.label ?? "").lowercased()
                return label.contains("mobile") || label.contains("iphone") || label.contains("cell")
            }
            ordered = mobile.isEmpty ? numbers : mobile
        } else {
            ordered = numbers
        }
        for labeled in ordered {
            let raw = labeled.value.stringValue.filter { $0.isNumber || $0 == "+" }
            if raw.count >= 10 { return raw }
        }
        return nil
    }

    private static func payload(resolved: Bool, displayName: String, phone: String?, source: String) -> [String: Any] {
        var o: [String: Any] = [
            "ok": true,
            "resolved": resolved,
            "displayName": displayName,
            "source": source,
            "query": displayName,
        ]
        if let phone { o["phoneE164"] = phone }
        return o
    }
}