import Foundation
import CloudKit
import Combine
import CryptoKit
import Security

// MARK: - iCloud Account Status

enum ICloudStatus: Equatable {
    case available
    case notAvailable          // not signed in OR CloudKit not configured
    case restricted            // parental controls / MDM
    case couldNotDetermine     // transient, retry
    case temporarilyUnavailable
}

// MARK: - CloudKit Error Surface

enum CloudKitError: LocalizedError {
    case notAuthenticated
    case networkUnavailable
    case notConfigured
    case serverError(String)
    case recordNotFound

    var errorDescription: String? {
        switch self {
        case .notAuthenticated:
            return "Conectează-te la iCloud din Setări pentru sincronizare."
        case .networkUnavailable:
            return "Nu există conexiune la internet. Datele vor fi sincronizate când conexiunea revine."
        case .notConfigured:
            return "Conectează-te la iCloud din Setări pentru a activa sincronizarea."
        case .serverError(let msg):
            return "Eroare server CloudKit: \(msg)"
        case .recordNotFound:
            return "Datele nu au fost găsite."
        }
    }
}

// MARK: - Strict Username Validation (identical across Web, Android, iOS: ^[a-z0-9_.]{3,20}$, no whitespace)

public extension String {
    /// Detectează orice spațiu alb (spațiu ASCII, tab, newline, NBSP) sau caractere invizibile zero-width.
    var containsDisallowedWhitespace: Bool {
        if rangeOfCharacter(from: .whitespacesAndNewlines) != nil {
            return true
        }
        for scalar in unicodeScalars {
            let v = scalar.value
            if v == 0x00A0 || (v >= 0x200B && v <= 0x200D) || v == 0xFEFF {
                return true
            }
        }
        return false
    }

    /// Verificare strictă ASCII: lungime 3–20, exclusiv [a-z0-9_.], fără spații, diacritice sau caractere Unicode.
    var isValidUsernameFormat: Bool {
        guard !containsDisallowedWhitespace else { return false }
        guard count >= 3 && count <= 20 else { return false }
        for scalar in unicodeScalars {
            let v = scalar.value
            let isLowerAlpha = (v >= 97 && v <= 122)
            let isDigit = (v >= 48 && v <= 57)
            let isAllowedPunct = (v == 95 || v == 46) // '_' or '.'
            if !(isLowerAlpha || isDigit || isAllowedPunct) {
                return false
            }
        }
        return true
    }

    /// Păstrat doar pentru compatibilitate de afișare; validarea folosește `isValidUsernameFormat` fără rescriere silențioasă.
    var sanitizedUsername: String {
        self
    }

    /// Verifică dacă username-ul conține referințe extremiste, totalitare sau comuniste interzise.
    var isProhibitedUsername: Bool {
        CloudKitService.isProhibitedUsername(self)
    }

    /// Înlocuiește automat orice username interzis cu un identificator neutru determinist pentru hartă/rapoarte.
    var safePublicUsername: String {
        CloudKitService.safePublicUsername(self)
    }
}

// MARK: - Username Status

public enum UsernameStatus: Equatable, Sendable {
    case available
    case ownedByCurrentICloud(displayName: String)
    case takenByOtherICloud
    case invalid
    case reserved
    case prohibited
    case error(String)
}

// MARK: - Hardware & Keychain Signed Device Identity

public enum DeviceIdentityManager {
    private static let keyTag = "com.sebastian.blob.deviceSigningKey"
    private static let uuidTag = "com.sebastian.blob.deviceUUID"

    public static var deviceUUID: String {
        if let existing = readKeychain(tag: uuidTag),
           let str = String(data: existing, encoding: .utf8),
           !str.isEmpty {
            return str
        }
        let newUUID = UUID().uuidString
        if let data = newUUID.data(using: .utf8) {
            saveKeychain(tag: uuidTag, data: data)
        }
        return newUUID
    }

    private static var signingKey: Curve25519.Signing.PrivateKey {
        if let keyData = readKeychain(tag: keyTag),
           let key = try? Curve25519.Signing.PrivateKey(rawRepresentation: keyData) {
            return key
        }
        let newKey = Curve25519.Signing.PrivateKey()
        saveKeychain(tag: keyTag, data: newKey.rawRepresentation)
        return newKey
    }

    public static var devicePublicKey: String {
        signingKey.publicKey.rawRepresentation.base64EncodedString()
    }

    public static func signPayload(_ payload: String) -> String? {
        guard let data = payload.data(using: .utf8),
              let signature = try? signingKey.signature(for: data) else {
            return nil
        }
        return signature.base64EncodedString()
    }

    private static func saveKeychain(tag: String, data: Data) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: tag,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        SecItemDelete(query as CFDictionary)
        SecItemAdd(query as CFDictionary, nil)
    }

    private static func readKeychain(tag: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: tag,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return data
    }
}

// MARK: - CloudKit Feature Flag

/// Setează `true` pentru a activa sincronizarea CloudKit, `false` pentru mod strict local.
/// Modifică doar această constantă pentru a comuta între cloud și local.
let useCloudKit: Bool = true

// MARK: - CloudKit Service (safe without entitlement)

/// Central CloudKit gateway with **local-first** behaviour.
///
/// - Does **not** call `CKContainer.default()` at init time (avoids EXC_BREAKPOINT
///   when the iCloud / CloudKit entitlement is missing).
/// - All public/private operations degrade to local UserDefaults cache when
///   CloudKit is unavailable or not configured.
@MainActor
final class CloudKitService: ObservableObject {

    // MARK: Singleton

    static let shared = CloudKitService()

    // MARK: Published State

    @Published private(set) var iCloudStatus: ICloudStatus = .notAvailable
    @Published private(set) var isSyncingPublic = false
    @Published private(set) var isSyncingPrivate = false
    @Published private(set) var lastError: CloudKitError?
    @Published private(set) var publicSubscriptionActive = false

    /// Reflectă flag-ul global `useCloudKit` (read-only, setat la compilare)
    var isCloudKitEnabled: Bool { useCloudKit }

    /// `true` when we never touch CKContainer (no entitlement / capability or feature disabled)
    @Published private(set) var isLocalOnly = !useCloudKit

    // MARK: Private — lazy CloudKit handles

    private var container: CKContainer?
    private var publicDB: CKDatabase?
    private var privateDB: CKDatabase?
    private var cachedUserRecordID: String?

    /// Local cache keys
    private enum CacheKey {
        static let reports = "ck_cached_reports"
        static let zones   = "ck_cached_zones"
    }

    private init() {
        if useCloudKit {
            enableCloudKitIfPossible()
        }
    }

    // MARK: - Enable CloudKit (call only after entitlement is added)

    /// Tries to wire up CKContainer safely. Safe to call repeatedly.
    /// If the entitlement or iCloud capability is missing, stays in local-only mode without crashing.
    func enableCloudKitIfPossible() {
        guard isCloudKitEnabled else {
            self.isLocalOnly = true
            return
        }
        guard container == nil else {
            self.isLocalOnly = false
            return
        }

        // Folosim un container cu identificator configurat sau fallback protejat
        let configuredContainer = CKContainer(identifier: "iCloud.com.sebastian.blob")
        self.container = configuredContainer
        self.publicDB  = configuredContainer.publicCloudDatabase
        self.privateDB = configuredContainer.privateCloudDatabase
        self.isLocalOnly = false
        print("☁️ CloudKit initialized successfully with container iCloud.com.sebastian.blob.")
    }

    // MARK: - Account Status

    func checkAccountStatus() async {
        guard isCloudKitEnabled else {
            iCloudStatus = .notAvailable
            isLocalOnly = true
            lastError = nil
            return
        }

        enableCloudKitIfPossible()
        isLocalOnly = false
        lastError = nil

        // Local-only path — no CKContainer
        guard let container, !isLocalOnly else {
            iCloudStatus = .notAvailable
            lastError = nil
            return
        }

        do {
            let status = try await container.accountStatus()
            switch status {
            case .available:
                cachedUserRecordID = nil
                iCloudStatus = .available
                await subscribeToPublicReports()
                let currentUsername = (UserDefaults.standard.string(forKey: "username") ?? "").sanitizedUsername
                if !currentUsername.isEmpty {
                    await subscribeToFriendRequests(for: currentUsername)
                }
                await seedDevelopmentSchemaIfNeeded()
            case .noAccount:
                cachedUserRecordID = nil
                iCloudStatus = .notAvailable
            case .restricted:             iCloudStatus = .restricted
            case .temporarilyUnavailable: iCloudStatus = .temporarilyUnavailable
            case .couldNotDetermine:      iCloudStatus = .couldNotDetermine
            @unknown default:             iCloudStatus = .couldNotDetermine
            }
        } catch {
            print("⚠️ CloudKit checkAccountStatus fallback: \(error.localizedDescription)")
            if let ckError = error as? CKError {
                switch ckError.code {
                case .notAuthenticated:
                    cachedUserRecordID = nil
                    iCloudStatus = .notAvailable
                case .networkUnavailable, .networkFailure:
                    iCloudStatus = .temporarilyUnavailable
                default:
                    iCloudStatus = .couldNotDetermine
                }
            } else {
                iCloudStatus = .couldNotDetermine
            }
        }
    }

    // MARK: - Public Database — EnvReport

    /// Fetch reports. Local-only → returns UserDefaults cache (or empty).
    func fetchPublicReports() async throws -> [EnvReport] {
        isSyncingPublic = true
        defer { isSyncingPublic = false }

        guard let publicDB, !isLocalOnly else {
            return cachedReports()
        }

        let predicate = NSPredicate(value: true)
        let query = CKQuery(recordType: "EnvReport", predicate: predicate)
        query.sortDescriptors = [NSSortDescriptor(key: "timestamp", ascending: false)]

        do {
            var reports: [EnvReport] = []
            var cursor: CKQueryOperation.Cursor? = nil

            repeat {
                let result: (matchResults: [(CKRecord.ID, Result<CKRecord, Error>)], queryCursor: CKQueryOperation.Cursor?)
                if let c = cursor {
                    result = try await publicDB.records(continuingMatchFrom: c, resultsLimit: 100)
                } else {
                    result = try await publicDB.records(matching: query, resultsLimit: 100)
                }
                cursor = result.queryCursor
                let batch = result.matchResults.compactMap { recordID, res -> EnvReport? in
                    guard case .success(let record) = res else { return nil }
                    var report = EnvReport(from: record)
                    report?.cloudRecordName = recordID.recordName
                    return report
                }
                reports.append(contentsOf: batch)
            } while cursor != nil

            cacheReports(reports)
            lastError = nil
            return reports

        } catch let ckError as CKError {
            lastError = map(ckError)
            return cachedReports()
        }
    }

    /// Save one report. Local-only → writes to UserDefaults cache only.
    @discardableResult
    func savePublicReport(_ report: EnvReport, imageURL: URL? = nil) async throws -> CKRecord? {
        let safeUser = report.username.safePublicUsername
        let sanitizedReport = safeUser == report.username
            ? report
            : EnvReport(
                id: report.id,
                latitude: report.latitude,
                longitude: report.longitude,
                pollutionScore: report.pollutionScore,
                detectionResult: report.detectionResult,
                timeStamp: report.timeStamp,
                username: safeUser,
                pointsEarned: report.pointsEarned,
                frequencyTitle: report.frequencyTitle,
                frequencyDescription: report.frequencyDescription,
                imageFileName: report.imageFileName,
                detectedItems: report.detectedItems,
                cloudRecordName: report.cloudRecordName
            )

        // Always update local cache
        var all = cachedReports()
        all.insert(sanitizedReport, at: 0)
        cacheReports(all)

        guard let publicDB, !isLocalOnly else {
            return nil
        }

        let record = CKRecord(recordType: "EnvReport")
        record["latitude"]             = sanitizedReport.latitude             as CKRecordValue
        record["longitude"]            = sanitizedReport.longitude            as CKRecordValue
        record["pollutionScore"]       = sanitizedReport.pollutionScore       as CKRecordValue
        record["detectionResult"]      = sanitizedReport.detectionResult      as CKRecordValue
        record["timestamp"]            = sanitizedReport.timeStamp            as CKRecordValue
        record["username"]             = sanitizedReport.username             as CKRecordValue
        record["pointsEarned"]         = sanitizedReport.pointsEarned         as CKRecordValue
        record["frequencyTitle"]       = sanitizedReport.frequencyTitle       as CKRecordValue
        record["frequencyDescription"] = sanitizedReport.frequencyDescription as CKRecordValue
        record["place"]                  = sanitizedReport.frequencyDescription   as CKRecordValue
        record["status"]                 = "reported" as CKRecordValue

        // Salvează poza ca CKAsset în CloudKit dacă există
        var fileToAttach = imageURL
        if fileToAttach == nil, let fileName = report.imageFileName {
            let candidate = DatasetManager.urlForImage(fileName: fileName)
            if FileManager.default.fileExists(atPath: candidate.path) {
                fileToAttach = candidate
            }
        }

        if let validURL = fileToAttach, FileManager.default.fileExists(atPath: validURL.path) {
            let asset = CKAsset(fileURL: validURL)
            record["photo"] = asset
            print("📸 Foto scanată atașată ca CKAsset pentru CloudKit: \(validURL.lastPathComponent)")
        }

        do {
            let saved = try await publicDB.save(record)
            lastError = nil
            print("☁️ Raport ecologic și imagine încărcate cu succes în CloudKit (photo: \(record["photo"] != nil))")
            return saved
        } catch let ckError as CKError {
            lastError = map(ckError)
            print("⚠️ CloudKit savePublicReport error: \(ckError.localizedDescription)")
            return nil
        }
    }

    // MARK: - Delete Public Reports (used by duplicate sanitizer)

    /// Şterge recordurile cu `recordNames` din Public Database.
    /// Poate şterge DOAR recordurile create de utilizatorul curent (restricție Apple).
    /// Se apelează în batch-uri de max 400 (limita CKModifyRecordsOperation).
    func deletePublicReports(recordNames: [String]) async {
        guard let publicDB, !isLocalOnly, !recordNames.isEmpty else { return }
        let ids = recordNames.map { CKRecord.ID(recordName: $0) }
        // Batch-uri de 400
        for chunk in stride(from: 0, to: ids.count, by: 400) {
            let batch = Array(ids[chunk ..< min(chunk + 400, ids.count)])
            do {
                _ = try await publicDB.modifyRecords(saving: [], deleting: batch)
                print("☁️ CloudKit: şterse \(batch.count) rapoarte duplicate din Public DB.")
            } catch {
                print("⚠️ CloudKit deletePublicReports: \(error.localizedDescription)")
            }
        }
    }

    // MARK: - User Identity & Unique Username (Device & iCloud Signed)

    /// Obține ID-ul unic și neschimbat al contului de iCloud (CloudKit User Record ID).
    func fetchCurrentICloudUserRecordID() async -> String? {
        if let cached = cachedUserRecordID { return cached }
        guard let container, !isLocalOnly else { return nil }
        do {
            let recordID = try await container.userRecordID()
            self.cachedUserRecordID = recordID.recordName
            return recordID.recordName
        } catch {
            print("⚠️ Nu s-a putut obține iCloud userRecordID: \(error.localizedDescription)")
            return nil
        }
    }

    private static let prohibitedSubstrings: [String] = [
        // Nazi / Fascist / Far-Right leaders & terms
        "hitler", "reltih", "adolf", "adolph", "floda", "hitlerjugend", "meinkampf",
        "mussolini", "goebbels", "himmler", "goering", "goring", "hermanngoering",
        "hermanngoring", "heydrich", "eichmann", "mengele", "rudolfhess",
        "martinbormann", "alfredrosenberg", "juliusstreicher", "oswaldmosley",
        "quisling", "petain", "franciscofranco", "ustase", "ustasha", "pavelic",
        "waffenss", "thirdreich", "neonazi", "nazi", "nazism", "fascist", "fascism",
        "swastika", "swastik", "svastica", "svastika", "svastic", "gestapo", "fuhrer",
        "fuehrer", "siegheil", "heilhitler", "hitlerwasright", "totenkopf",
        "blackshirt", "camasinegre", "aryan", "whitesuprem", "whitepower",
        "bloodandhonor", "bloodandhonour", "combat18", "skinhead", "altright",
        "kuklux", "klansman", "rahowa", "antisemit", "gasjews", "killjews", "pogrom",
        "holocaust", "auschwitz", "birkenau", "treblinka", "dachau", "majdanek",
        "sobibor", "zyklonb", "deathcamp", "genocid",
        // Romanian Legionary / Iron Guard ("legionarism") & collaborators
        "legionar", "legionari", "legionarism", "legionarul", "legionaru",
        "gardadefier", "codreanu", "zeleacodreanu", "corneliuzelea", "horiasima",
        "simahoria", "ionmota", "motamarin", "vasilemarin", "nicolaepetrascu",
        "ironguard", "cuzist", "acuzist", "nouadreapta", "totulpentrutara",
        "miscarelegionara", "cuibullegionar", "cuiblegionar", "echipamortii",
        "nicadori", "decemviri", "camasiverzi", "camasaverde", "salutullegionar",
        "traiascalegiunea", "legiuneasicapitanul", "legiuneaarhanghelului",
        "arhanghelulmihai", "sfantularhanghel", "antonescu", "ionantonescu",
        "maresalantonescu", "pogromiasi",
        // Communist / Totalitarian leaders & terms
        "stalin", "lenin", "ceausescu", "nicolaeceausescu", "elenaceausescu",
        "nicuceausescu", "maozedong", "polpot", "cheguevara", "karlmarx", "kimjong",
        "pinochet", "gheorghiudej", "anapauker", "ilieverdet", "valterroman",
        "silviubrucan", "teoharigeorgescu", "vasileluca", "iosifchisinevschi",
        "alexandrudraghici", "mironconstantinescu", "enverhoxha", "lavrentiyberia",
        "dzerzhinsky", "yagoda", "yezhov", "comunist", "communist", "comunism",
        "communism", "bolsevic", "bolshevik", "bolshevism", "gulag", "holodomor",
        "katyn", "fenomenulpitesti", "experimentulpitesti", "canalulmortii",
        "komsomol", "utecist", "marxist", "marxism", "leninist", "leninism",
        "stalinist", "stalinism", "trotsky", "trotki", "brezhnev", "brejnev",
        "khrushchev", "hrusciov", "gorbachev", "gorbaciov", "securist", "nkvd",
        "stasi", "nomenklatura", "proletkult",
        // Extremist codes, terror & violent perpetrators
        "1488", "8814", "hh88", "ss88", "88hh", "wp88", "bh28", "28bh", "kkk",
        "saddamhussein", "osamabinladen", "binladen", "alqaeda", "taliban", "daesh",
        "jihadist", "terrorist", "terorist", "breivik", "brentontarrant",
        "unabomber", "kaczynski", "charlesmanson", "jeffreydahmer", "tedbundy",
        "johnwaynegacy", "columbine", "schoolshooter", "massshooter",
        // Slurs, abuse & Romanian/English troll profanity
        "nigger", "nigga", "faggot", "retardat", "retard", "pedofil", "pedophile",
        "violator", "rapist", "necrofil", "zoofil", "killurself", "killyourself",
        "pulamea", "sugipula", "muiepula", "muie", "muist", "muista", "pizda",
        "pizdar", "curva", "futut", "futai", "coae", "laba", "fuck", "shit",
        "bitch", "asshole", "cunt", "dick", "pussy"
    ]

    private static let prohibitedTokens: Set<String> = [
        "mao", "marx", "engels", "kgb", "nkvd", "stasi", "urss", "ussr",
        "cccp", "pcr", "utc", "tpt", "ss", "nsdap", "reich", "kkk", "c18",
        "zog", "zelea", "sima", "mota", "garda", "legio", "beria", "tito",
        "franco", "mosley", "castro", "dej", "che", "heil", "sieg", "duce",
        "ilduce", "1488", "8814", "hh88", "ss88", "88hh", "isis", "isil",
        "hamas", "kys", "pula", "fut", "fute"
    ]

    nonisolated private static func normalizeModerationText(_ raw: String) -> String {
        let filteredScalars = raw.unicodeScalars.filter { scalar in
            let v = scalar.value
            return !((v >= 0x200B && v <= 0x200D) || v == 0xFEFF)
        }
        return String(String.UnicodeScalarView(filteredScalars))
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
    }

    nonisolated private static func shortBase36Hash(_ input: String) -> String {
        var h: UInt32 = 2166136261
        for byte in input.utf8 {
            h ^= UInt32(byte)
            h = h &* 16777619
        }
        let chars = Array("0123456789abcdefghijklmnopqrstuvwxyz")
        var value = h
        var result = ""
        for _ in 0..<5 {
            result = String(chars[Int(value % 36)]) + result
            value /= 36
        }
        return result
    }

    private final class ModerationCache: @unchecked Sendable {
        private let lock = NSLock()
        private var prohibited: [String: Bool] = [:]
        private var safeNames: [String: String] = [:]
        private let maxEntries = 1024

        func getProhibited(_ key: String) -> Bool? {
            lock.lock()
            defer { lock.unlock() }
            return prohibited[key]
        }

        func setProhibited(_ key: String, value: Bool) {
            lock.lock()
            defer { lock.unlock() }
            if prohibited.count >= maxEntries {
                prohibited.removeAll(keepingCapacity: true)
            }
            prohibited[key] = value
        }

        func getSafeName(_ key: String) -> String? {
            lock.lock()
            defer { lock.unlock() }
            return safeNames[key]
        }

        func setSafeName(_ key: String, value: String) {
            lock.lock()
            defer { lock.unlock() }
            if safeNames.count >= maxEntries {
                safeNames.removeAll(keepingCapacity: true)
            }
            safeNames[key] = value
        }
    }

    nonisolated private static let moderationCache = ModerationCache()

    nonisolated static func safePublicUsername(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return "" }
        if let cached = moderationCache.getSafeName(trimmed) {
            return cached
        }
        let clean = trimmed.sanitizedUsername
        let result: String
        if isProhibitedUsername(trimmed) || (!clean.isEmpty && isProhibitedUsername(clean)) {
            let seed = clean.isEmpty ? normalizeModerationText(trimmed) : clean
            result = "eco_user_\(shortBase36Hash(seed))"
        } else {
            result = clean.isEmpty ? trimmed : clean
        }
        moderationCache.setSafeName(trimmed, value: result)
        return result
    }

    nonisolated static func isProhibitedUsername(_ raw: String) -> Bool {
        if raw.isEmpty { return false }
        if let cached = moderationCache.getProhibited(raw) {
            return cached
        }
        let normalized = normalizeModerationText(raw)
        guard !normalized.isEmpty else {
            moderationCache.setProhibited(raw, value: false)
            return false
        }

        let compact = String(normalized.unicodeScalars.filter {
            ($0.value >= 97 && $0.value <= 122) || ($0.value >= 48 && $0.value <= 57)
        })
        let symbolFolded = normalized
            .replacingOccurrences(of: "@", with: "a")
            .replacingOccurrences(of: "$", with: "s")
            .replacingOccurrences(of: "!", with: "i")
        let compactLeet = String(symbolFolded.unicodeScalars.filter {
            ($0.value >= 97 && $0.value <= 122) || ($0.value >= 48 && $0.value <= 57)
        })
            .replacingOccurrences(of: "0", with: "o")
            .replacingOccurrences(of: "1", with: "i")
            .replacingOccurrences(of: "3", with: "e")
            .replacingOccurrences(of: "4", with: "a")
            .replacingOccurrences(of: "5", with: "s")
            .replacingOccurrences(of: "7", with: "t")
            .replacingOccurrences(of: "8", with: "b")
        guard !compact.isEmpty || !compactLeet.isEmpty else {
            moderationCache.setProhibited(raw, value: false)
            return false
        }

        for term in prohibitedSubstrings {
            if compact.contains(term) || compactLeet.contains(term) {
                moderationCache.setProhibited(raw, value: true)
                return true
            }
        }

        let sepSet = CharacterSet(charactersIn: "._- ")
        let sepTokens = normalized.components(separatedBy: sepSet).filter { !$0.isEmpty }
        let alphaSet = CharacterSet(charactersIn: "._- 0123456789")
        let alphaTokens = normalized.components(separatedBy: alphaSet).filter { !$0.isEmpty }

        for tok in sepTokens + alphaTokens {
            if prohibitedTokens.contains(tok) {
                moderationCache.setProhibited(raw, value: true)
                return true
            }
        }
        moderationCache.setProhibited(raw, value: false)
        return false
    }

    struct HardcodedExistingUser: Sendable {
        let username: String
        let displayName: String
        let points: Int
    }

    /// Lista hardcodată a utilizatorilor existenți predefiniți.
    /// Adaugă aici conturile existente pentru protecție la înregistrare și recuperare fără parolă.
    nonisolated static let hardcodedExistingUsers: [HardcodedExistingUser] = [
        HardcodedExistingUser(username: "alex_eco", displayName: "Alex", points: 40),
        HardcodedExistingUser(username: "elena_m", displayName: "Elena M.", points: 35),
        HardcodedExistingUser(username: "andrei_v", displayName: "Andrei V.", points: 30),
        HardcodedExistingUser(username: "mara_eco", displayName: "Mara", points: 50),
        HardcodedExistingUser(username: "radu_p", displayName: "Radu P.", points: 25),
        HardcodedExistingUser(username: "ioana_c", displayName: "Ioana C.", points: 20)
    ]

    private static let retiredHardcodedKey = "blob_retired_hardcoded_usernames"

    nonisolated static func isRetiredHardcodedUsername(_ username: String) -> Bool {
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return false }
        let retired = (UserDefaults.standard.stringArray(forKey: retiredHardcodedKey) ?? [])
            .map { $0.sanitizedUsername }
        return retired.contains(clean)
    }

    nonisolated static func markHardcodedUsernameRetired(_ username: String) {
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return }
        var retired = UserDefaults.standard.stringArray(forKey: retiredHardcodedKey) ?? []
        if !retired.contains(where: { $0.sanitizedUsername == clean }) {
            retired.append(clean)
            UserDefaults.standard.set(retired, forKey: retiredHardcodedKey)
        }
    }

    nonisolated static func findHardcodedExistingUser(_ raw: String) -> HardcodedExistingUser? {
        let clean = raw.sanitizedUsername
        guard !clean.isEmpty, !isRetiredHardcodedUsername(clean) else { return nil }
        return hardcodedExistingUsers.first { $0.username.sanitizedUsername == clean }
    }

    /// Verifică mai întâi conținutul interzis, apoi spațiile/formatul strict ASCII și statusul real în CloudKit.
    /// Folosește lookup direct după recordName (`user_<username>`) și fallback pe query filtrat după `username`.
    /// Fail-closed: returnează `.error` ori de câte ori CloudKit este deconectat sau nu poate confirma disponibilitatea.
    func checkUsernameStatus(_ username: String) async -> UsernameStatus {
        if Self.isProhibitedUsername(username) {
            return .prohibited
        }
        guard !username.containsDisallowedWhitespace, username.isValidUsernameFormat else {
            return .invalid
        }

        let reserved = ["eu", "admin", "blob", "system", "support", "official", "moderator"]
        if reserved.contains(username) { return .reserved }

        let localUser = UserDefaults.standard.string(forKey: "username")
        let isHardcodedTaken = Self.findHardcodedExistingUser(username) != nil && localUser != username

        guard let publicDB, !isLocalOnly, iCloudStatus == .available else {
            return .error("CloudKit este deconectat. Conectează-te la iCloud din Setări pentru a folosi aplicația.")
        }

        let currentICloudID = await fetchCurrentICloudUserRecordID()
        let recordID = CKRecord.ID(recordName: "user_\(username)")

        // 1. Direct lookup după recordName determinist (`user_<username>`) — recomandarea oficială Apple CloudKit.
        do {
            let record = try await publicDB.record(for: recordID)
            let ownerID = record["ownerICloudID"] as? String
            let displayName = record["displayName"] as? String ?? username

            if let currentICloudID, let ownerID, !ownerID.isEmpty, ownerID == currentICloudID {
                return .ownedByCurrentICloud(displayName: displayName)
            }
            return .takenByOtherICloud
        } catch let error as CKError where error.code == .unknownItem {
            // Continuă cu query filtrat pe câmpul indexat `username` pentru recorduri legacy.
        } catch {
            print("⚠️ Nu s-a putut verifica unicitatea în CloudKit (lookup): \(error.localizedDescription)")
            return .error(error.localizedDescription)
        }

        // 2. Query filtrat după câmpul indexat `username` (evită query fără predicat pe recordName).
        do {
            let query = CKQuery(
                recordType: "UserIdentity",
                predicate: NSPredicate(format: "username == %@", username)
            )
            let result = try await publicDB.records(matching: query, resultsLimit: 1)
            if let (_, outcome) = result.matchResults.first {
                switch outcome {
                case .success(let record):
                    let ownerID = record["ownerICloudID"] as? String
                    let displayName = record["displayName"] as? String ?? username
                    if let currentICloudID, let ownerID, !ownerID.isEmpty, ownerID == currentICloudID {
                        return .ownedByCurrentICloud(displayName: displayName)
                    }
                    return .takenByOtherICloud
                case .failure(let recordError):
                    if let ckErr = recordError as? CKError, ckErr.code == .unknownItem {
                        break
                    }
                    return .error(recordError.localizedDescription)
                }
            }
            return isHardcodedTaken ? .takenByOtherICloud : .available
        } catch let error as CKError where error.code == .unknownItem {
            return isHardcodedTaken ? .takenByOtherICloud : .available
        } catch let error as CKError where error.code == .invalidArguments {
            // Schema nu are câmpul marcat queryable; lookup-ul direct a confirmat deja `unknownItem`.
            let desc = error.localizedDescription.lowercased()
            if desc.contains("queryable") {
                return isHardcodedTaken ? .takenByOtherICloud : .available
            }
            return .error(error.localizedDescription)
        } catch {
            print("⚠️ Nu s-a putut verifica unicitatea în CloudKit (query): \(error.localizedDescription)")
            return .error(error.localizedDescription)
        }
    }

    /// Verifică dacă un username este disponibil pentru utilizatorul curent.
    func isUsernameAvailable(_ username: String) async -> Bool {
        let status = await checkUsernameStatus(username)
        switch status {
        case .available, .ownedByCurrentICloud:
            return true
        case .takenByOtherICloud, .invalid, .reserved, .prohibited, .error:
            return false
        }
    }

    /// Înregistrează și semnează identitatea utilizatorului legată de dispozitiv și contul de iCloud.
    func registerUserIdentity(
        username: String,
        displayName: String,
        referredBy: String? = nil
    ) async {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else {
            print("🚫 Înregistrarea identității este blocată: CloudKit este deconectat.")
            return
        }
        guard !Self.isProhibitedUsername(username),
              !username.containsDisallowedWhitespace,
              username.isValidUsernameFormat else { return }
        let clean = username

        // 1. Salvează local și în cache doar după confirmarea conexiunii CloudKit și validării stricte
        UserDefaults.standard.set(clean, forKey: "username")
        UserDefaults.standard.set(displayName, forKey: "firstName")
        var registered = UserDefaults.standard.stringArray(forKey: "blob_registered_usernames") ?? []
        if !registered.contains(clean) {
            registered.append(clean)
            UserDefaults.standard.set(registered, forKey: "blob_registered_usernames")
        }

        // 2. Salvează în iCloud Key-Value Store pentru sincronizare instantanee între dispozitivele aceluiași cont
        NSUbiquitousKeyValueStore.default.set(clean, forKey: "blob_username")
        NSUbiquitousKeyValueStore.default.set(displayName, forKey: "blob_displayName")
        NSUbiquitousKeyValueStore.default.synchronize()

        // 3. Semnătură dispozitiv și ID iCloud
        let currentICloudID = await fetchCurrentICloudUserRecordID()
        let deviceUUID = DeviceIdentityManager.deviceUUID
        let devicePublicKey = DeviceIdentityManager.devicePublicKey
        let signPayload = "\(clean):\(currentICloudID ?? deviceUUID)"
        let deviceSignature = DeviceIdentityManager.signPayload(signPayload) ?? ""

        // 4. Salvează în Private Database (UserProfile)
        try? await savePrivateProfile(username: clean, displayName: displayName)

        // 5. Salvează în Public Database (UserIdentity) cu verificare strictă fail-closed
        let recordID = CKRecord.ID(recordName: "user_\(clean)")
        do {
            let record: CKRecord
            do {
                let existing = try await publicDB.record(for: recordID)
                guard let ownerID = existing["ownerICloudID"] as? String,
                      !ownerID.isEmpty,
                      let currentICloudID,
                      ownerID == currentICloudID else {
                    print("🚫 Tentativă de rescriere a identității deținute de alt cont iCloud!")
                    return
                }
                record = existing
            } catch let ckError as CKError where ckError.code == .unknownItem {
                record = CKRecord(recordType: "UserIdentity", recordID: recordID)
                record["createdAt"] = Date() as CKRecordValue
                record["score"] = LocalStore.loadPoints() as CKRecordValue
            }

            if record["score"] == nil {
                record["score"] = LocalStore.loadPoints() as CKRecordValue
            }
            record["username"] = clean as CKRecordValue
            record["displayName"] = displayName as CKRecordValue
            if let currentICloudID {
                record["ownerICloudID"] = currentICloudID as CKRecordValue
            }
            record["deviceUUID"] = deviceUUID as CKRecordValue
            record["devicePublicKey"] = devicePublicKey as CKRecordValue
            record["deviceSignature"] = deviceSignature as CKRecordValue
            record["updatedAt"] = Date() as CKRecordValue

            if let referredBy, referredBy.isValidUsernameFormat {
                record["referredBy"] = referredBy as CKRecordValue
            }

            _ = try await publicDB.save(record)
            print("☁️ Identitate @\(clean) semnată cu succes pe dispozitiv & iCloud.")
        } catch {
            print("⚠️ Salvare UserIdentity CloudKit oprită (fail-closed): \(error.localizedDescription)")
        }
    }

    /// Înlocuiește un username vechi nepermis cu unul nou și curăță vechea identitate publică deținută de utilizator.
    func renameProhibitedIdentity(
        oldUsername: String,
        newUsername: String,
        displayName: String,
        points: Int
    ) async {
        let oldClean = oldUsername.sanitizedUsername
        let newClean = newUsername.sanitizedUsername
        guard !newClean.isEmpty, !Self.isProhibitedUsername(newClean) else { return }

        var registered = UserDefaults.standard.stringArray(forKey: "blob_registered_usernames") ?? []
        registered.removeAll { $0.sanitizedUsername == oldClean }
        if !registered.contains(newClean) {
            registered.append(newClean)
        }
        UserDefaults.standard.set(registered, forKey: "blob_registered_usernames")
        if !oldClean.isEmpty, oldClean != newClean {
            Self.markHardcodedUsernameRetired(oldClean)
        }

        await registerUserIdentity(username: newClean, displayName: displayName)
        await saveUserScore(username: newClean, points: points)

        if !oldClean.isEmpty, oldClean != newClean, let publicDB, !isLocalOnly, iCloudStatus == .available {
            let oldRecordID = CKRecord.ID(recordName: "user_\(oldClean)")
            if let existing = try? await publicDB.record(for: oldRecordID) {
                let currentICloudID = await fetchCurrentICloudUserRecordID()
                let ownerID = existing["ownerICloudID"] as? String
                if ownerID == nil || ownerID?.isEmpty == true || ownerID == currentICloudID {
                    _ = try? await publicDB.deleteRecord(withID: oldRecordID)
                }
            }

            // Înlocuiește automat și pe recordurile EnvReport proprii din CloudKit
            let oldAlias = Self.safePublicUsername(oldClean)
            let targets = Array(Set([oldClean, oldAlias].filter { !$0.isEmpty && $0 != newClean }))
            for targetUser in targets {
                let query = CKQuery(
                    recordType: "EnvReport",
                    predicate: NSPredicate(format: "username == %@", targetUser)
                )
                if let result = try? await publicDB.records(matching: query, resultsLimit: 100) {
                    for (_, outcome) in result.matchResults {
                        guard case .success(let record) = outcome else { continue }
                        record["username"] = newClean as CKRecordValue
                        _ = try? await publicDB.save(record)
                    }
                }
            }
        }
    }

    /// Caută automat un cont existent asociat acestui utilizator de iCloud sau acestui dispozitiv.
    /// Permite autentificare instantanee la reinstalare fără parole sau formulare suplimentare.
    func autoDiscoverICloudAccount() async -> (username: String, displayName: String)? {
        // 1. Încercăm din iCloud Key-Value Store (NSUbiquitousKeyValueStore)
        NSUbiquitousKeyValueStore.default.synchronize()
        if let ubiUsername = NSUbiquitousKeyValueStore.default.string(forKey: "blob_username"),
           !ubiUsername.isEmpty {
            let ubiDisplayName = NSUbiquitousKeyValueStore.default.string(forKey: "blob_displayName") ?? ubiUsername
            return (ubiUsername.sanitizedUsername, ubiDisplayName)
        }

        // 2. Încercăm din Private Database (UserProfile)
        if let privateProfile = try? await fetchPrivateProfile(),
           !privateProfile.username.sanitizedUsername.isEmpty {
            let clean = privateProfile.username.sanitizedUsername
            let displayName = UserDefaults.standard.string(forKey: "firstName") ?? clean
            return (clean, displayName)
        }

        // 3. Căutare în Public Database după ownerICloudID
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return nil }
        guard let currentICloudID = await fetchCurrentICloudUserRecordID(), !currentICloudID.isEmpty else { return nil }

        let predicate = NSPredicate(format: "ownerICloudID == %@", currentICloudID)
        let query = CKQuery(recordType: "UserIdentity", predicate: predicate)

        if let result = try? await publicDB.records(matching: query, resultsLimit: 1),
           let (_, outcome) = result.matchResults.first,
           case .success(let record) = outcome,
           let name = record["username"] as? String {
            let clean = name.sanitizedUsername
            let displayName = record["displayName"] as? String ?? clean
            return (clean, displayName)
        }

        return nil
    }

    /// Recuperează contul doar când proprietatea este confirmată pe contul curent de iCloud.
    func recoverAccount(username: String) async -> String? {
        guard username.isValidUsernameFormat else { return nil }
        let status = await checkUsernameStatus(username)
        switch status {
        case .ownedByCurrentICloud(let displayName):
            return displayName
        default:
            return nil
        }
    }


    /// Returnează username-ul canonic dacă identitatea există în CloudKit sau în lista hardcodată de utilizatori existenți.
    func findRegisteredUser(username: String) async throws -> String? {
        let clean = username.sanitizedUsername
        guard !clean.isEmpty, !Self.isProhibitedUsername(clean) else { return nil }
        if let publicDB, !isLocalOnly, iCloudStatus == .available {
            let query = CKQuery(recordType: "UserIdentity", predicate: NSPredicate(format: "username == %@", clean))
            let result = try await publicDB.records(matching: query, resultsLimit: 1)
            if case .success(let record)? = result.matchResults.first?.1,
               let canonical = record["username"] as? String {
                let canonicalClean = canonical.sanitizedUsername
                return Self.isProhibitedUsername(canonicalClean) ? nil : canonicalClean
            }
        }
        if let hardcoded = Self.findHardcodedExistingUser(clean) {
            return hardcoded.username.sanitizedUsername
        }
        if publicDB == nil || isLocalOnly || iCloudStatus != .available {
            throw CloudKitError.notAuthenticated
        }
        return nil
    }

    /// Persistă relația la acceptare. Recordurile conțin doar perechea de username-uri curate fără spații.
    func saveFriendConnection(between first: String, and second: String) async throws {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else {
            throw CloudKitError.notAuthenticated
        }
        let pair = [first.sanitizedUsername, second.sanitizedUsername].sorted()
        guard pair.count == 2, !pair[0].isEmpty, pair[0] != pair[1] else { return }
        let recordID = CKRecord.ID(recordName: "friend_\(pair[0])_\(pair[1])")
        if (try? await publicDB.record(for: recordID)) != nil { return }
        let record = CKRecord(recordType: "FriendConnection", recordID: recordID)
        record["userA"] = pair[0] as CKRecordValue
        record["userB"] = pair[1] as CKRecordValue
        record["createdAt"] = Date() as CKRecordValue
        do {
            _ = try await publicDB.save(record)
        } catch {
            // Handles simultaneous accepts and retries from the other account.
            if (try? await publicDB.record(for: recordID)) != nil { return }
            throw error
        }
    }

    func fetchFriendUsernames(for username: String) async -> [String] {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return [] }
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return [] }
        var names = Set<String>()
        for field in ["userA", "userB"] {
            let query = CKQuery(recordType: "FriendConnection", predicate: NSPredicate(format: "%K == %@", field, clean))
            if let result = try? await publicDB.records(matching: query, resultsLimit: 100) {
                for (_, outcome) in result.matchResults {
                    guard case .success(let record) = outcome else { continue }
                    for key in ["userA", "userB"] {
                        if let name = record[key] as? String, name.sanitizedUsername != clean {
                            names.insert(name.sanitizedUsername)
                        }
                    }
                }
            }
        }
        return names.sorted()
    }

    /// Public Database este vizibilă tuturor utilizatorilor aplicației; apelul se face
    /// numai după activarea explicită a partajării locației de către utilizator.
    func publishFriendLocation(username: String, coordinate: CLLocationCoordinate2D?) async throws {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else {
            throw CloudKitError.notAuthenticated
        }
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return }
        let recordID = CKRecord.ID(recordName: "user_\(clean)")
        let record = try await publicDB.record(for: recordID)
        if let coordinate {
            record["locationLatitude"] = coordinate.latitude as CKRecordValue
            record["locationLongitude"] = coordinate.longitude as CKRecordValue
            record["locationUpdatedAt"] = Date() as CKRecordValue
            record["sharesLocation"] = 1 as CKRecordValue
        } else {
            record["locationLatitude"] = nil
            record["locationLongitude"] = nil
            record["locationUpdatedAt"] = nil
            record["sharesLocation"] = 0 as CKRecordValue
        }
        _ = try await publicDB.save(record)
    }

    func fetchFriendLocations(usernames: [String]) async -> [String: (coordinate: CLLocationCoordinate2D, updatedAt: Date?)] {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return [:] }
        var locations: [String: (coordinate: CLLocationCoordinate2D, updatedAt: Date?)] = [:]
        for username in usernames {
            let clean = username.sanitizedUsername
            guard !clean.isEmpty,
                  let record = try? await publicDB.record(for: CKRecord.ID(recordName: "user_\(clean)")),
                  (record["sharesLocation"] as? Int ?? 0) == 1,
                  let lat = record["locationLatitude"] as? Double,
                  let lon = record["locationLongitude"] as? Double,
                  CLLocationCoordinate2DIsValid(CLLocationCoordinate2D(latitude: lat, longitude: lon)) else { continue }
            locations[clean] = (CLLocationCoordinate2D(latitude: lat, longitude: lon), record["locationUpdatedAt"] as? Date)
        }
        return locations
    }

    /// Aplică bonusul de referral în CloudKit dacă e posibil
    func recordReferralReward(from referredUser: String, to referrerUsername: String) async {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return }
        let record = CKRecord(recordType: "ReferralEvent")
        record["referrer"] = referrerUsername.sanitizedUsername as CKRecordValue
        record["referredUser"] = referredUser.sanitizedUsername as CKRecordValue
        record["pointsAwarded"] = 5 as CKRecordValue
        record["timestamp"] = Date() as CKRecordValue
        try? await publicDB.save(record)
    }

    /// Preia lista de utilizatori care s-au înregistrat folosind codul de referral al utilizatorului curent
    func fetchPendingReferrals(for username: String) async -> [String] {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available, !username.isEmpty else { return [] }
        let clean = username.sanitizedUsername
        let pred = NSPredicate(format: "referrer == %@", clean)
        let query = CKQuery(recordType: "ReferralEvent", predicate: pred)
        do {
            let (results, _) = try await publicDB.records(matching: query)
            var friends: [String] = []
            for (_, recordResult) in results {
                if case .success(let record) = recordResult,
                   let friend = record["referredUser"] as? String {
                    friends.append(friend.sanitizedUsername)
                }
            }
            return friends
        } catch {
            return []
        }
    }

    // MARK: - Public Subscriptions

    func subscribeToPublicReports() async {
        guard let publicDB, !isLocalOnly else {
            publicSubscriptionActive = false
            return
        }

        let subscriptionID = "all-env-reports"

        do {
            _ = try await publicDB.subscription(for: CKSubscription.ID(subscriptionID))
            publicSubscriptionActive = true
            return
        } catch { /* not found — register */ }

        let subscription = CKQuerySubscription(
            recordType: "EnvReport",
            predicate: NSPredicate(value: true),
            subscriptionID: subscriptionID,
            options: [.firesOnRecordCreation]
        )

        let notificationInfo = CKSubscription.NotificationInfo()
        notificationInfo.shouldSendContentAvailable = true
        subscription.notificationInfo = notificationInfo

        do {
            try await publicDB.save(subscription)
            publicSubscriptionActive = true
        } catch {
            publicSubscriptionActive = false
        }
    }

    /// Înregistrează subscripția push în CloudKit pentru cererile de prietenie primite în timp real
    func subscribeToFriendRequests(for username: String) async {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return }
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return }

        let subscriptionID = "friend-requests-\(clean)"

        do {
            _ = try await publicDB.subscription(for: CKSubscription.ID(subscriptionID))
            return
        } catch { /* not found — register */ }

        let predicate = NSPredicate(format: "toUser == %@", clean)
        let subscription = CKQuerySubscription(
            recordType: "EphemeralFriendRequest",
            predicate: predicate,
            subscriptionID: subscriptionID,
            options: [.firesOnRecordCreation]
        )

        let notificationInfo = CKSubscription.NotificationInfo()
        notificationInfo.shouldSendContentAvailable = true
        notificationInfo.alertBody = "Ai primit o nouă cerere de prietenie pe Blob! 🌱"
        notificationInfo.soundName = "default"
        notificationInfo.desiredKeys = ["fromUser"]
        subscription.notificationInfo = notificationInfo

        do {
            try await publicDB.save(subscription)
            print("☁️ Subscripție CloudKit activată pentru cereri de prietenie primite: @\(clean)")
        } catch {
            print("⚠️ Nu s-a putut salva subscripția pentru cereri de prietenie: \(error.localizedDescription)")
        }
    }

    // MARK: - Auto-Seed Development Schema

    /// Încarcă automat toate tipurile de date și câmpurile în schema CloudKit Development.
    /// Astfel, dezvoltatorul poate deschide CloudKit Console și să apese 'Deploy Schema Changes to Production'.
    func seedDevelopmentSchemaIfNeeded() async {
        guard let publicDB, let privateDB, !isLocalOnly, iCloudStatus == .available else { return }

        let hasSeededKey = "blob_cloudkit_dev_schema_seeded_v4"
        #if !DEBUG
        if UserDefaults.standard.bool(forKey: hasSeededKey) { return }
        #endif

        print("☁️ Verificare și sincronizare automată a schemei complete CloudKit pentru Development...")

        do {
            // 1. EnvReport (Public DB)
            let env = CKRecord(recordType: "EnvReport", recordID: CKRecord.ID(recordName: "_seed_EnvReport"))
            env["latitude"] = 44.4268 as CKRecordValue
            env["longitude"] = 26.1025 as CKRecordValue
            env["pollutionScore"] = 42 as CKRecordValue
            env["detectionResult"] = "Schema Seed Test" as CKRecordValue
            env["timestamp"] = Date() as CKRecordValue
            env["username"] = "seed_system" as CKRecordValue
            env["pointsEarned"] = 10 as CKRecordValue
            env["frequencyTitle"] = "Seed Title" as CKRecordValue
            env["frequencyDescription"] = "Seed Description" as CKRecordValue

            // Atașăm un asset de test pentru ca și câmpul 'photo' să fie creat în schema CloudKit
            let seedPhotoURL = FileManager.default.temporaryDirectory.appendingPathComponent("seed_env_photo.jpg")
            let dummyData = Data([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46])
            try? dummyData.write(to: seedPhotoURL)
            env["photo"] = CKAsset(fileURL: seedPhotoURL)

            // 2. UserIdentity (Public DB)
            let user = CKRecord(recordType: "UserIdentity", recordID: CKRecord.ID(recordName: "_seed_UserIdentity"))
            user["username"] = "seed_system" as CKRecordValue
            user["displayName"] = "Seed User" as CKRecordValue
            user["ownerICloudID"] = "seed_icloud_id" as CKRecordValue
            user["deviceUUID"] = "seed_device_uuid" as CKRecordValue
            user["devicePublicKey"] = "seed_pubkey" as CKRecordValue
            user["deviceSignature"] = "seed_sig" as CKRecordValue
            user["recoveryCodeHash"] = "seed_hash" as CKRecordValue
            user["score"] = 100 as CKRecordValue
            user["createdAt"] = Date() as CKRecordValue
            user["updatedAt"] = Date() as CKRecordValue
            user["referredBy"] = "none" as CKRecordValue
            user["locationLatitude"] = 44.4268 as CKRecordValue
            user["locationLongitude"] = 26.1025 as CKRecordValue
            user["locationUpdatedAt"] = Date() as CKRecordValue
            user["sharesLocation"] = 1 as CKRecordValue

            // 3. FriendConnection (Public DB)
            let friendConn = CKRecord(recordType: "FriendConnection", recordID: CKRecord.ID(recordName: "_seed_FriendConnection"))
            friendConn["userA"] = "seed_user_a" as CKRecordValue
            friendConn["userB"] = "seed_user_b" as CKRecordValue
            friendConn["createdAt"] = Date() as CKRecordValue

            // 4. EphemeralFriendRequest (Public DB)
            let friendReq = CKRecord(recordType: "EphemeralFriendRequest", recordID: CKRecord.ID(recordName: "_seed_FriendReq"))
            friendReq["fromUser"] = "seed_user_a" as CKRecordValue
            friendReq["toUser"] = "seed_user_b" as CKRecordValue
            friendReq["timestamp"] = Date() as CKRecordValue
            friendReq["latitude"] = 44.4268 as CKRecordValue
            friendReq["longitude"] = 26.1025 as CKRecordValue

            // 5. EphemeralFriendEmoji (Public DB)
            let friendEmoji = CKRecord(recordType: "EphemeralFriendEmoji", recordID: CKRecord.ID(recordName: "_seed_FriendEmoji"))
            friendEmoji["fromUser"] = "seed_user_a" as CKRecordValue
            friendEmoji["toUser"] = "seed_user_b" as CKRecordValue
            friendEmoji["emoji"] = "🌱" as CKRecordValue
            friendEmoji["timestamp"] = Date() as CKRecordValue

            // 6. ReferralEvent (Public DB)
            let refEvent = CKRecord(recordType: "ReferralEvent", recordID: CKRecord.ID(recordName: "_seed_ReferralEvent"))
            refEvent["referrer"] = "seed_user_a" as CKRecordValue
            refEvent["referredUser"] = "seed_user_b" as CKRecordValue
            refEvent["pointsAwarded"] = 5 as CKRecordValue
            refEvent["timestamp"] = Date() as CKRecordValue

            // 7. BusinessPartner (Public DB — Web/Portal/Rewards catalog)
            let partner = CKRecord(recordType: "BusinessPartner", recordID: CKRecord.ID(recordName: "_seed_BusinessPartner"))
            partner["partnerId"] = "seed_partner" as CKRecordValue
            partner["businessName"] = "Seed Partner" as CKRecordValue
            partner["email"] = "seed@blob.eco" as CKRecordValue
            partner["category"] = "cafe" as CKRecordValue
            partner["city"] = "Bucharest" as CKRecordValue
            partner["status"] = "active" as CKRecordValue
            partner["createdAtMs"] = Int64(1789000000000) as CKRecordValue

            // 8. BusinessOffer (Public DB — Rewards catalog)
            let offer = CKRecord(recordType: "BusinessOffer", recordID: CKRecord.ID(recordName: "_seed_BusinessOffer"))
            offer["rewardId"] = "seed_offer" as CKRecordValue
            offer["partnerId"] = "seed_partner" as CKRecordValue
            offer["partnerName"] = "Seed Partner" as CKRecordValue
            offer["title"] = "Seed Offer" as CKRecordValue
            offer["description"] = "Seed Offer Description" as CKRecordValue
            offer["imageUrl"] = "" as CKRecordValue
            offer["pointsCost"] = 20 as CKRecordValue
            offer["category"] = "eco" as CKRecordValue
            offer["active"] = 1 as CKRecordValue
            offer["stockLimit"] = 50 as CKRecordValue
            offer["redemptionCount"] = 0 as CKRecordValue
            offer["createdAtMs"] = Int64(1789000000000) as CKRecordValue
            offer["updatedAtMs"] = Int64(1789000000000) as CKRecordValue

            // 9. OfferRedemption (Public DB — Rewards vouchers)
            let redemption = CKRecord(recordType: "OfferRedemption", recordID: CKRecord.ID(recordName: "_seed_OfferRedemption"))
            redemption["redemptionId"] = "seed_redemption" as CKRecordValue
            redemption["rewardId"] = "seed_offer" as CKRecordValue
            redemption["rewardTitle"] = "Seed Offer" as CKRecordValue
            redemption["partnerId"] = "seed_partner" as CKRecordValue
            redemption["partnerName"] = "Seed Partner" as CKRecordValue
            redemption["username"] = "seed_system" as CKRecordValue
            redemption["pointsCost"] = 20 as CKRecordValue
            redemption["code"] = "BLOB-SEED-01" as CKRecordValue
            redemption["redeemedAtMs"] = Int64(1789000000000) as CKRecordValue

            let publicSeeds = [env, user, friendConn, friendReq, friendEmoji, refEvent, partner, offer, redemption]
            _ = try? await publicDB.modifyRecords(saving: publicSeeds, deleting: [])

            // 10. UserProfile (Private DB)
            let profile = CKRecord(recordType: "UserProfile", recordID: CKRecord.ID(recordName: "_seed_UserProfile"))
            profile["username"] = "seed_system" as CKRecordValue
            profile["displayName"] = "Seed User" as CKRecordValue
            profile["points"] = 100 as CKRecordValue
            profile["deviceUUID"] = "seed_device_uuid" as CKRecordValue
            profile["createdAt"] = Date() as CKRecordValue
            profile["updatedAt"] = Date() as CKRecordValue

            // 11. ScannedZone (Private DB)
            let zone = CKRecord(recordType: "ScannedZone", recordID: CKRecord.ID(recordName: "_seed_ScannedZone"))
            zone["name"] = "Seed Zone" as CKRecordValue
            zone["pollutionScore"] = 50 as CKRecordValue
            zone["date"] = Date() as CKRecordValue
            zone["points"] = 10 as CKRecordValue

            let privateSeeds = [profile, zone]
            _ = try? await privateDB.modifyRecords(saving: privateSeeds, deleting: [])

            // Ștergem recordurile temporare de seed (tipurile și câmpurile rămân înregistrate permanent în schemă!)
            let pubIDs = publicSeeds.map { $0.recordID }
            let privIDs = privateSeeds.map { $0.recordID }
            _ = try? await publicDB.modifyRecords(saving: [], deleting: pubIDs)
            _ = try? await privateDB.modifyRecords(saving: [], deleting: privIDs)

            UserDefaults.standard.set(true, forKey: hasSeededKey)
            print("✅ Schema CloudKit completă (toate cele 11 Record Types cu câmpuri) a fost inițializată în Development!")
        } catch {
            print("⚠️ Notă inițializare schemă CloudKit: \(error.localizedDescription)")
        }
    }

    // MARK: - Private Database — UserProfile

    func fetchPrivateProfile() async throws -> UserProfile? {
        guard let privateDB, !isLocalOnly, iCloudStatus == .available else {
            throw CloudKitError.notAuthenticated
        }
        isSyncingPrivate = true
        defer { isSyncingPrivate = false }

        let query = CKQuery(recordType: "UserProfile", predicate: NSPredicate(value: true))
        query.sortDescriptors = [NSSortDescriptor(key: "createdAt", ascending: false)]

        do {
            let result = try await privateDB.records(matching: query, resultsLimit: 1)
            if let (_, recordResult) = result.matchResults.first,
               case .success(let record) = recordResult,
               let profile = UserProfile(from: record) {
                lastError = nil
                return profile
            }
            return nil
        } catch let ckError as CKError {
            throw map(ckError)
        }
    }

    func savePrivateProfile(username: String, points: Int? = nil, displayName: String? = nil) async throws {
        guard let privateDB, !isLocalOnly, iCloudStatus == .available else { return }

        let query = CKQuery(recordType: "UserProfile", predicate: NSPredicate(value: true))
        let result = try? await privateDB.records(matching: query, resultsLimit: 1)
        var record: CKRecord

        if let (_, res) = result?.matchResults.first,
           case .success(let existing) = res {
            record = existing
            if record["createdAt"] == nil {
                record["createdAt"] = Date() as CKRecordValue
            }
        } else {
            record = CKRecord(recordType: "UserProfile")
            record["createdAt"] = Date() as CKRecordValue
        }

        record["username"] = username.sanitizedUsername as CKRecordValue
        if let displayName = displayName, !displayName.isEmpty {
            record["displayName"] = displayName as CKRecordValue
        }
        if let points = points {
            record["points"] = points as CKRecordValue
        }
        record["deviceUUID"] = DeviceIdentityManager.deviceUUID as CKRecordValue
        record["updatedAt"] = Date() as CKRecordValue

        do {
            _ = try await privateDB.save(record)
            lastError = nil
        } catch let ckError as CKError {
            throw map(ckError)
        }
    }

    /// Salvează scorul recalculat în baza de date CloudKit (UserProfile privat și UserIdentity public)
    func saveUserScore(username: String, points: Int) async {
        guard !isLocalOnly, iCloudStatus == .available else { return }
        let clean = username.sanitizedUsername
        guard !clean.isEmpty else { return }

        // 1. Salvare în baza de date privată (UserProfile)
        try? await savePrivateProfile(username: clean, points: points)

        // 2. Salvare în baza de date publică (UserIdentity)
        if let publicDB {
            let recordID = CKRecord.ID(recordName: "user_\(clean)")
            do {
                let userRecord = try await publicDB.record(for: recordID)
                userRecord["score"] = points as CKRecordValue
                userRecord["updatedAt"] = Date() as CKRecordValue
                _ = try await publicDB.save(userRecord)
                print("☁️ Scor sincronizat în CloudKit: \(points) pct pentru @\(clean)")
            } catch {
                print("⚠️ Salvare scor UserIdentity opțională: \(error.localizedDescription)")
            }
        }
    }

    /// Șterge zonele duplicate din Private Database
    func deletePrivateZones(matching dates: [Date]) async {
        guard let privateDB, !isLocalOnly, !dates.isEmpty else { return }
        let query = CKQuery(recordType: "ScannedZone", predicate: NSPredicate(value: true))
        do {
            let result = try await privateDB.records(matching: query, resultsLimit: 300)
            var idsToDelete: [CKRecord.ID] = []
            for (id, res) in result.matchResults {
                if case .success(let record) = res, let date = record["date"] as? Date {
                    if dates.contains(where: { abs($0.timeIntervalSince(date)) < 2.5 }) {
                        idsToDelete.append(id)
                    }
                }
            }
            if !idsToDelete.isEmpty {
                _ = try? await privateDB.modifyRecords(saving: [], deleting: idsToDelete)
                print("☁️ CloudKit: șterse \(idsToDelete.count) zone duplicate din Private DB.")
            }
        } catch {
            print("⚠️ CloudKit deletePrivateZones: \(error.localizedDescription)")
        }
    }


    // MARK: - Private Database — ScannedZone

    func fetchPrivateZones() async throws -> [ScannedZone] {
        isSyncingPrivate = true
        defer { isSyncingPrivate = false }

        guard let privateDB, !isLocalOnly, iCloudStatus == .available else {
            return cachedZones()
        }

        let query = CKQuery(recordType: "ScannedZone", predicate: NSPredicate(value: true))
        query.sortDescriptors = [NSSortDescriptor(key: "date", ascending: false)]

        do {
            var zones: [ScannedZone] = []
            var cursor: CKQueryOperation.Cursor? = nil

            repeat {
                let result: (matchResults: [(CKRecord.ID, Result<CKRecord, Error>)], queryCursor: CKQueryOperation.Cursor?)
                if let c = cursor {
                    result = try await privateDB.records(continuingMatchFrom: c, resultsLimit: 100)
                } else {
                    result = try await privateDB.records(matching: query, resultsLimit: 100)
                }
                cursor = result.queryCursor
                let batch = result.matchResults.compactMap { _, res -> ScannedZone? in
                    guard case .success(let record) = res else { return nil }
                    return ScannedZone(from: record)
                }
                zones.append(contentsOf: batch)
            } while cursor != nil

            cacheZones(zones)
            lastError = nil
            return zones

        } catch let ckError as CKError {
            lastError = map(ckError)
            return cachedZones()
        }
    }


    // MARK: - Delete All Private User Data

    /// Șterge toate înregistrările private ale utilizatorului (UserProfile și ScannedZone).
    /// Apelat best-effort la ștergerea contului — erorile sunt tratate silently.
    func deletePrivateUserData() async {
        guard let privateDB, !isLocalOnly, iCloudStatus == .available else { return }

        let recordTypes = ["UserProfile", "ScannedZone"]
        for recordType in recordTypes {
            let query = CKQuery(recordType: recordType, predicate: NSPredicate(value: true))
            do {
                var cursor: CKQueryOperation.Cursor? = nil
                var idsToDelete: [CKRecord.ID] = []

                repeat {
                    let result: (matchResults: [(CKRecord.ID, Result<CKRecord, Error>)], queryCursor: CKQueryOperation.Cursor?)
                    if let c = cursor {
                        result = try await privateDB.records(continuingMatchFrom: c, resultsLimit: 100)
                    } else {
                        result = try await privateDB.records(matching: query, resultsLimit: 100)
                    }
                    cursor = result.queryCursor
                    let ids = result.matchResults.compactMap { id, res -> CKRecord.ID? in
                        if case .success = res { return id }
                        return nil
                    }
                    idsToDelete.append(contentsOf: ids)
                } while cursor != nil

                // Șterge în batch-uri de 400 (limita CKModifyRecordsOperation)
                for chunk in stride(from: 0, to: idsToDelete.count, by: 400) {
                    let batch = Array(idsToDelete[chunk ..< min(chunk + 400, idsToDelete.count)])
                    _ = try? await privateDB.modifyRecords(saving: [], deleting: batch)
                }

                print("☁️ CloudKit: șterse \(idsToDelete.count) înregistrări \(recordType)")
            } catch {
                print("⚠️ CloudKit deletePrivateUserData (\(recordType)): \(error.localizedDescription)")
            }
        }
    }

    func savePrivateZone(_ zone: ScannedZone) async throws {
        // Always update local cache
        var all = cachedZones()
        all.insert(zone, at: 0)
        cacheZones(all)

        guard let privateDB, !isLocalOnly, iCloudStatus == .available else { return }

        let record = CKRecord(recordType: "ScannedZone")
        record["name"]           = zone.name           as CKRecordValue
        record["pollutionScore"] = zone.pollutionScore as CKRecordValue
        record["date"]           = zone.date           as CKRecordValue
        record["points"]         = zone.points         as CKRecordValue

        do {
            _ = try await privateDB.save(record)
            lastError = nil
        } catch let ckError as CKError {
            lastError = map(ckError)
        }
    }

    // MARK: - Local Cache (UserDefaults JSON)

    private func cacheReports(_ reports: [EnvReport]) {
        let dicts = reports.map { r -> [String: Any] in
            ["lat": r.latitude, "lon": r.longitude,
             "score": r.pollutionScore, "result": r.detectionResult,
             "ts": r.timeStamp.timeIntervalSince1970, "user": r.username.safePublicUsername]
        }
        UserDefaults.standard.set(dicts, forKey: CacheKey.reports)
    }

    private func cachedReports() -> [EnvReport] {
        guard let dicts = UserDefaults.standard.array(forKey: CacheKey.reports) as? [[String: Any]]
        else { return [] }
        return dicts.compactMap { d -> EnvReport? in
            guard let lat    = d["lat"]    as? Double,
                  let lon    = d["lon"]    as? Double,
                  let score  = d["score"]  as? Int,
                  let result = d["result"] as? String,
                  let ts     = d["ts"]     as? Double,
                  let user   = d["user"]   as? String
            else { return nil }
            return EnvReport(
                latitude: lat, longitude: lon,
                pollutionScore: score, detectionResult: result,
                timeStamp: Date(timeIntervalSince1970: ts), username: user.safePublicUsername
            )
        }
    }

    private func cacheZones(_ zones: [ScannedZone]) {
        let dicts = zones.map { z -> [String: Any] in
            ["name": z.name, "score": z.pollutionScore, "date": z.date.timeIntervalSince1970,
             "points": z.points]
        }
        UserDefaults.standard.set(dicts, forKey: CacheKey.zones)
    }

    private func cachedZones() -> [ScannedZone] {
        guard let dicts = UserDefaults.standard.array(forKey: CacheKey.zones) as? [[String: Any]]
        else { return [] }
        return dicts.compactMap { d -> ScannedZone? in
            guard let name  = d["name"]  as? String,
                  let score = d["score"] as? Int,
                  let ts    = d["date"]  as? Double
            else { return nil }
            return ScannedZone(
                name: name, pollutionScore: score,
                date: Date(timeIntervalSince1970: ts),
                // Older cache entries did not store points. Do not invent a 15-point
                // reward for each scan when rebuilding the user's balance.
                points: d["points"] as? Int ?? 0
            )
        }
    }

    // MARK: - CKError Mapping

    private func map(_ error: CKError) -> CloudKitError {
        switch error.code {
        case .networkUnavailable, .networkFailure:
            return .networkUnavailable
        case .notAuthenticated, .permissionFailure:
            return .notAuthenticated
        case .unknownItem:
            return .recordNotFound
        default:
            return .serverError(error.localizedDescription)
        }
    }
}

// MARK: - CKRecord Initialisers

extension EnvReport {
    init?(from record: CKRecord) {
        guard let lat = record["latitude"] as? Double,
              let lon = record["longitude"] as? Double,
              let result = record["detectionResult"] as? String,
              let user = record["username"] as? String else { return nil }

        let score: Int
        if let ckScore = record["pollutionScore"] as? Int {
            score = ckScore
        } else if let ckScore = record["pollutionScore"] as? NSNumber {
            score = ckScore.intValue
        } else if let ckScore = record["score"] as? Int {
            score = ckScore
        } else if let ckScore = record["score"] as? NSNumber {
            score = ckScore.intValue
        } else {
            return nil
        }

        let ts: Date
        if let ckDate = record["timestamp"] as? Date {
            ts = ckDate
        } else if let ckTimestamp = record["timestamp"] as? NSNumber {
            ts = Date(timeIntervalSince1970: ckTimestamp.doubleValue / 1000.0)
        } else if let ckTimestamp = record["timestamp"] as? String,
                  let milliseconds = Double(ckTimestamp) {
            ts = Date(timeIntervalSince1970: milliseconds / 1000.0)
        } else if let ckTimestamp = record["timestamp"] as? String,
                  let parsed = ISO8601DateFormatter().date(from: ckTimestamp) {
            ts = parsed
        } else if let ckDate = record["createdAtMs"] as? NSNumber {
            ts = Date(timeIntervalSince1970: ckDate.doubleValue / 1000.0)
        } else {
            return nil
        }

        // Missing legacy awards are unknown; never invent points while importing history.
        let points = max(0, min((record["pointsEarned"] as? Int) ?? 0, 26))
        let fTitle = (record["frequencyTitle"] as? String) ?? "Zonă adăugată"
        let fDesc  = (record["frequencyDescription"] as? String) ?? "Zonă adăugată cu succes în activitatea ta"

        self.init(
            latitude: lat, longitude: lon,
            pollutionScore: score, detectionResult: result,
            timeStamp: ts, username: user.safePublicUsername,
            pointsEarned: points,
            frequencyTitle: fTitle,
            frequencyDescription: fDesc,
            cloudRecordName: record.recordID.recordName   // ← stocăm ID-ul CKRecord pentru ștergere ulterioară
        )
    }
}

extension ScannedZone {
    init?(from record: CKRecord) {
        guard
            let name  = record["name"]           as? String,
            let score = record["pollutionScore"] as? Int,
            let date  = record["date"]           as? Date
        else { return nil }
        // Legacy CloudKit records may not have an award value. Treat it as unknown
        // (zero) instead of fabricating 15 points per scan during score repair.
        let points = (record["points"] as? Int) ?? 0
        self.init(name: name, pollutionScore: score, date: date, points: points)
    }
}

// MARK: - UserProfile Model

struct UserProfile {
    let username: String
    let points: Int

    init?(from record: CKRecord) {
        guard let name = record["username"] as? String else { return nil }
        self.username = name
        self.points = (record["points"] as? Int) ?? 0
    }
}

// MARK: - Ephemeral Friend Request & Emoji Models (Fără stocare permanentă în CloudKit)

public struct EphemeralFriendRequest: Identifiable, Sendable {
    public let id: String
    public let fromUser: String
    public let toUser: String
    public let latitude: Double?
    public let longitude: Double?
    public let timestamp: Date
}

public struct EphemeralFriendEmoji: Identifiable, Sendable {
    public let id: String
    public let fromUser: String
    public let toUser: String
    public let emoji: String
    public let timestamp: Date
}

// MARK: - Ephemeral Social Interactions (Auto-Delete)

extension CloudKitService {

    /// Trimite o cerere de prietenie efemeră în CloudKit
    func sendFriendRequest(fromUser: String, toUser: String) async throws {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { throw CloudKitError.notAuthenticated }

        let cleanToUser = toUser.sanitizedUsername
        let cleanFromUser = fromUser.sanitizedUsername
        guard !cleanFromUser.isEmpty, !cleanToUser.isEmpty, cleanFromUser != cleanToUser else { return }
        let targetQuery = CKQuery(recordType: "UserIdentity", predicate: NSPredicate(format: "username == %@", cleanToUser))
        let target = try await publicDB.records(matching: targetQuery, resultsLimit: 1)
        guard !target.matchResults.isEmpty else { throw CloudKitError.recordNotFound }
        let duplicateQuery = CKQuery(recordType: "EphemeralFriendRequest", predicate: NSPredicate(format: "fromUser == %@ AND toUser == %@", cleanFromUser, cleanToUser))
        let pending = try await publicDB.records(matching: duplicateQuery, resultsLimit: 1)
        guard pending.matchResults.isEmpty else { return }

        let record = CKRecord(recordType: "EphemeralFriendRequest")
        record["fromUser"] = cleanFromUser as CKRecordValue
        record["toUser"] = cleanToUser as CKRecordValue
        record["timestamp"] = Date() as CKRecordValue
        _ = try await publicDB.save(record)
    }

    /// Verifică cererile de prietenie primite și le returnează
    func fetchIncomingFriendRequests(for username: String) async -> [EphemeralFriendRequest] {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return [] }
        let cleanUsername = username.sanitizedUsername
        guard !cleanUsername.isEmpty else { return [] }

        let predicate = NSPredicate(format: "toUser == %@", cleanUsername)
        let query = CKQuery(recordType: "EphemeralFriendRequest", predicate: predicate)

        do {
            let result = try await publicDB.records(matching: query, resultsLimit: 20)
            return result.matchResults.compactMap { id, res -> EphemeralFriendRequest? in
                guard case .success(let record) = res,
                      let fromUser = record["fromUser"] as? String,
                      let toUser = record["toUser"] as? String,
                      let ts = record["timestamp"] as? Date
                else { return nil }

                let lat = record["latitude"] as? Double
                let lon = record["longitude"] as? Double

                return EphemeralFriendRequest(
                    id: id.recordName,
                    fromUser: fromUser.sanitizedUsername,
                    toUser: toUser.sanitizedUsername,
                    latitude: lat,
                    longitude: lon,
                    timestamp: ts
                )
            }
        } catch {
            return []
        }
    }

    /// Șterge o înregistrare efemeră (cerere sau emoji) din CloudKit pentru a nu rămâne salvată
    func deleteEphemeralRecord(recordName: String) async {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return }
        let recordID = CKRecord.ID(recordName: recordName)
        _ = try? await publicDB.deleteRecord(withID: recordID)
    }

    /// Trimite o reacție cu emoji efemeră către un prieten
    func sendEphemeralEmoji(fromUser: String, toUser: String, emoji: String) async throws {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return }

        let cleanToUser = toUser.sanitizedUsername
        let cleanFromUser = fromUser.sanitizedUsername

        let record = CKRecord(recordType: "EphemeralFriendEmoji")
        record["fromUser"] = cleanFromUser as CKRecordValue
        record["toUser"] = cleanToUser as CKRecordValue
        record["emoji"] = emoji as CKRecordValue
        record["timestamp"] = Date() as CKRecordValue

        _ = try await publicDB.save(record)
    }

    /// Preia emoji-urile primite și le curăță imediat din CloudKit (ephemeral / zero residual storage)
    func fetchAndConsumeIncomingEmojis(for username: String) async -> [EphemeralFriendEmoji] {
        guard let publicDB, !isLocalOnly, iCloudStatus == .available else { return [] }
        let cleanUsername = username.sanitizedUsername
        guard !cleanUsername.isEmpty else { return [] }

        let predicate = NSPredicate(format: "toUser == %@", cleanUsername)
        let query = CKQuery(recordType: "EphemeralFriendEmoji", predicate: predicate)

        do {
            let result = try await publicDB.records(matching: query, resultsLimit: 20)
            var emojis: [EphemeralFriendEmoji] = []
            var idsToDelete: [CKRecord.ID] = []

            for (id, res) in result.matchResults {
                guard case .success(let record) = res,
                      let fromUser = record["fromUser"] as? String,
                      let toUser = record["toUser"] as? String,
                      let emoji = record["emoji"] as? String,
                      let ts = record["timestamp"] as? Date
                else { continue }

                emojis.append(EphemeralFriendEmoji(
                    id: id.recordName,
                    fromUser: fromUser,
                    toUser: toUser,
                    emoji: emoji,
                    timestamp: ts
                ))
                idsToDelete.append(id)
            }

            // Ștergem imediat din CloudKit pentru a nu rămâne salvate!
            if !idsToDelete.isEmpty {
                for id in idsToDelete {
                    _ = try? await publicDB.deleteRecord(withID: id)
                }
            }

            return emojis
        } catch {
            return []
        }
    }
}
