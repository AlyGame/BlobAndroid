//
//  PasskeyManager.swift
//  blob
//
//  Blocare biometrică locală (Face ID / Touch ID / Cod dispozitiv) susținută de
//  cheie criptografică stocată în Keychain (this-device-only) și verificare
//  semnătură pe nonce aleatoriu.
//
//  NOTĂ DE ARHITECTURĂ: Aceasta oferă protecție biometrică locală pe dispozitiv.
//  Passkey-uri WebAuthn multi-dispozitiv necesită domeniu asociat (AASA) și
//  verificare challenge/attestation pe un backend dedicat.
//

import Foundation
import Combine
import CryptoKit
import LocalAuthentication
import Security

// MARK: - Keychain Keys
private enum BiometricKeychain {
    static let signingKeyAccount = "com.sebastian.blob.biometric.signingKey"
    static let usernameAccount   = "com.sebastian.blob.biometric.username"
    static let legacyFlagKey     = "biometric_isRegistered"
    static let legacyUserKey     = "biometric_username"
}

// MARK: - PasskeyError
enum PasskeyError: LocalizedError {
    case notRegistered
    case identityMismatch
    case registrationFailed(String)
    case authenticationFailed(String)

    var errorDescription: String? {
        switch self {
        case .notRegistered:               return "Nu există o metodă biometrică înregistrată."
        case .identityMismatch:            return "Datele biometrice nu corespund profilului curent."
        case .registrationFailed(let m):   return "Înregistrare eșuată: \(m)"
        case .authenticationFailed(let m): return "Autentificare eșuată: \(m)"
        }
    }
}

// MARK: - PasskeyManager
@MainActor
final class PasskeyManager: NSObject, ObservableObject {

    static let shared = PasskeyManager()

    /// Indică explicit că acest manager oferă blocare locală pe dispozitiv (nu WebAuthn server-side).
    let isLocalBiometricOnly: Bool = true

    @Published var isRegistered: Bool = false
    @Published var isProcessing: Bool = false
    @Published var lastError: String? = nil

    private override init() {
        super.init()
        // Șterge flag-ul nesigur din UserDefaults; sursa de adevăr este exclusiv Keychain.
        UserDefaults.standard.removeObject(forKey: BiometricKeychain.legacyFlagKey)
        UserDefaults.standard.removeObject(forKey: BiometricKeychain.legacyUserKey)
        isRegistered = hasKeychainBinding()
    }

    func isBound(to username: String) -> Bool {
        guard let stored = readKeychain(account: BiometricKeychain.usernameAccount),
              let boundUser = String(data: stored, encoding: .utf8),
              !boundUser.isEmpty else {
            return false
        }
        return boundUser == username
    }

    // MARK: - Register
    /// Solicită verificare biometrică reală și creează o cheie de semnare P-256 în Keychain
    /// (this-device-only) legată de username-ul curent.
    func register(
        username: String,
        displayName: String,
        presentationAnchor: AnyObject? = nil
    ) async throws {
        let trimmedUser = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedUser.isEmpty else {
            throw PasskeyError.registrationFailed("Numele de utilizator lipsește.")
        }

        isProcessing = true
        lastError    = nil
        defer { isProcessing = false }

        let context = LAContext()
        var policyError: NSError?

        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &policyError) else {
            let msg = policyError?.localizedDescription ?? "Biometria nu este disponibilă pe acest dispozitiv."
            throw PasskeyError.registrationFailed(msg)
        }

        let reason = "Confirmă identitatea pentru a activa blocarea biometrică."
        do {
            let success = try await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason)
            guard success else {
                throw PasskeyError.registrationFailed("Verificarea biometrică nu a reușit.")
            }
        } catch let laError as LAError {
            if laError.code == .userCancel || laError.code == .appCancel {
                throw CancellationError()
            }
            throw PasskeyError.registrationFailed(laError.localizedDescription)
        }

        let privateKey = P256.Signing.PrivateKey()
        guard let userData = trimmedUser.data(using: .utf8) else {
            throw PasskeyError.registrationFailed("Codare username invalidă.")
        }

        try saveKeychain(account: BiometricKeychain.signingKeyAccount, data: privateKey.rawRepresentation)
        try saveKeychain(account: BiometricKeychain.usernameAccount, data: userData)
        isRegistered = true
    }

    // MARK: - Authenticate
    /// Verifică biometria/codul dispozitivului, validează legătura cu username-ul din Keychain
    /// și semnează/verifică un challenge aleatoriu cu cheia Keychain.
    func authenticate(
        expectedUsername: String? = nil,
        presentationAnchor: AnyObject? = nil
    ) async throws {
        guard isRegistered,
              let keyData = readKeychain(account: BiometricKeychain.signingKeyAccount),
              let privateKey = try? P256.Signing.PrivateKey(rawRepresentation: keyData),
              let userData = readKeychain(account: BiometricKeychain.usernameAccount),
              let boundUser = String(data: userData, encoding: .utf8),
              !boundUser.isEmpty else {
            isRegistered = false
            throw PasskeyError.notRegistered
        }

        if let expectedUsername, boundUser != expectedUsername {
            throw PasskeyError.identityMismatch
        }

        isProcessing = true
        lastError    = nil
        defer { isProcessing = false }

        let context = LAContext()
        let reason  = "Autentifică-te în cont."

        do {
            let success = try await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)
            guard success else {
                throw PasskeyError.authenticationFailed("Verificarea dispozitivului nu a reușit.")
            }
        } catch let laError as LAError {
            if laError.code == .userCancel || laError.code == .appCancel {
                throw CancellationError()
            }
            let wrapped = PasskeyError.authenticationFailed(laError.localizedDescription)
            lastError = wrapped.localizedDescription
            throw wrapped
        }

        // Generează și verifică un challenge criptografic local
        var nonceBytes = [UInt8](repeating: 0, count: 32)
        let rngStatus = SecRandomCopyBytes(kSecRandomDefault, nonceBytes.count, &nonceBytes)
        guard rngStatus == errSecSuccess else {
            throw PasskeyError.authenticationFailed("Nu s-a putut genera challenge-ul criptografic.")
        }

        let challengeData = Data(nonceBytes) + userData
        let signature = try privateKey.signature(for: challengeData)
        guard privateKey.publicKey.isValidSignature(signature, for: challengeData) else {
            throw PasskeyError.authenticationFailed("Semnătura locală nu a putut fi verificată.")
        }
    }

    // MARK: - Remove
    func removePasskey() {
        deleteKeychain(account: BiometricKeychain.signingKeyAccount)
        deleteKeychain(account: BiometricKeychain.usernameAccount)
        UserDefaults.standard.removeObject(forKey: BiometricKeychain.legacyFlagKey)
        UserDefaults.standard.removeObject(forKey: BiometricKeychain.legacyUserKey)
        isRegistered = false
    }

    // MARK: - Keychain Helpers (This Device Only)
    private func hasKeychainBinding() -> Bool {
        readKeychain(account: BiometricKeychain.signingKeyAccount) != nil &&
        readKeychain(account: BiometricKeychain.usernameAccount) != nil
    }

    private func saveKeychain(account: String, data: Data) throws {
        deleteKeychain(account: account)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw PasskeyError.registrationFailed("Eroare Keychain (\(status)).")
        }
    }

    private func readKeychain(account: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return data
    }

    private func deleteKeychain(account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(query as CFDictionary)
    }
}
