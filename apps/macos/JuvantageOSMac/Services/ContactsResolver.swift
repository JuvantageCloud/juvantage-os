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

        if let rel = matchRelation(q) {
            return payload(
                resolved: rel.phoneE164 != nil,
                displayName: rel.displayName,
                phone: rel.phoneE164,
                source: rel.source
            )
        }

        let ranked = rankedNameMatches(q)
        guard let top = ranked.first else {
            return payload(resolved: false, displayName: q, phone: nil, source: "none")
        }

        let withPhone = ranked.filter { $0.0.phoneE164 != nil }
        if withPhone.count >= 2, top.1 - withPhone[1].1 < 8 {
            return payloadAmbiguous(query: q, ranked: Array(withPhone.prefix(4)))
        }

        return payload(
            resolved: top.0.phoneE164 != nil,
            displayName: top.0.displayName,
            phone: top.0.phoneE164,
            source: top.0.source
        )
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

    private static func rankedNameMatches(_ query: String) -> [(Match, Int)] {
        let store = CNContactStore()
        let pred = CNContact.predicateForContacts(matchingName: query)
        let keys: [CNKeyDescriptor] = [
            CNContactFormatter.descriptorForRequiredKeys(for: .fullName),
            CNContactPhoneNumbersKey as CNKeyDescriptor,
        ]
        guard let list = try? store.unifiedContacts(matching: pred, keysToFetch: keys), !list.isEmpty else {
            return []
        }
        let q = query.lowercased()
        var ranked: [(Match, Int)] = []
        for contact in list {
            let name = CNContactFormatter.string(from: contact, style: .fullName) ?? query
            var score = 0
            let lower = name.lowercased()
            if lower == q { score += 24 }
            else if lower.hasPrefix(q) { score += 16 }
            else if lower.contains(q) { score += 10 }
            if firstPhone(contact, preferMobile: true) != nil { score += 12 }
            else if firstPhone(contact, preferMobile: false) != nil { score += 4 }
            let m = Match(
                displayName: name,
                phoneE164: firstPhone(contact, preferMobile: true) ?? firstPhone(contact, preferMobile: false),
                source: "name"
            )
            ranked.append((m, score))
        }
        return ranked.sorted { $0.1 > $1.1 }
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

    private static func payloadAmbiguous(query: String, ranked: [(Match, Int)]) -> [String: Any] {
        let candidates: [[String: Any]] = ranked.compactMap { match, score in
            guard let phone = match.phoneE164 else { return nil }
            return [
                "displayName": match.displayName,
                "phoneE164": phone,
                "score": score,
                "source": match.source,
            ]
        }
        return [
            "ok": true,
            "resolved": false,
            "ambiguous": true,
            "displayName": query,
            "source": "name",
            "query": query,
            "candidates": candidates,
        ]
    }
}