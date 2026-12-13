//
//  PasskeyManager.swift
//  blob
//
//  Autentificare biometrică locală (Face ID / Touch ID / Passcode)
//  folosind LocalAuthentication — fără server, fără domeniu asociat.
//
//  API public păstrat identic cu varianta anterioară (Passkey/WebAuthn)
//  astfel încât LoginView nu necesită modificări.
//


import Foundation
import Combine
import LocalAuthentication

// MARK: - Biometric Storage Keys
private enum BiometricStore {
    static let isRegistered = "biometric_isRegistered"
    static let username     = "biometric_username"
}

// MARK: - PasskeyError
enum PasskeyError: LocalizedError {
    case notRegistered
    case registrationFailed(String)
    case authenticationFailed(String)

    var errorDescription: String? {
        switch self {
        case .notRegistered:               return "Nu există o metodă biometrică înregistrată."
        case .registrationFailed(let m):   return "Înregistrare eșuată: \(m)"
        case .authenticationFailed(let m): return "Autentificare eșuată: \(m)"
        }
    }
}

// MARK: - PasskeyManager
@MainActor
final class PasskeyManager: NSObject, ObservableObject {

    static let shared = PasskeyManager()

    @Published var isRegistered: Bool = false
    @Published var isProcessing: Bool = false
    @Published var lastError: String? = nil

    private override init() {
        super.init()
        isRegistered = UserDefaults.standard.bool(forKey: BiometricStore.isRegistered)
    }

    // MARK: - Register
    /// Verifică disponibilitatea biometriei și marchează utilizatorul ca înregistrat.
    /// `presentationAnchor` este ignorat — păstrat pentru compatibilitate API cu LoginView.
    func register(
        username: String,
        displayName: String,
        presentationAnchor: AnyObject? = nil
    ) async throws {
        isProcessing = true
        lastError    = nil
        defer { isProcessing = false }

        let context = LAContext()
        var policyError: NSError?

        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &policyError) else {
            let msg = policyError?.localizedDescription ?? "Biometria nu este disponibilă pe acest dispozitiv."
            throw PasskeyError.registrationFailed(msg)
        }

        let reason = "Confirmă identitatea pentru a activa autentificarea biometrică."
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

        UserDefaults.standard.set(true,     forKey: BiometricStore.isRegistered)
        UserDefaults.standard.set(username, forKey: BiometricStore.username)
        isRegistered = true
    }

    // MARK: - Authenticate
    /// Autentifică utilizatorul cu Face ID / Touch ID / Passcode.
    /// `presentationAnchor` este ignorat — păstrat pentru compatibilitate API cu LoginView.
    func authenticate(presentationAnchor: AnyObject? = nil) async throws {
        guard isRegistered else { throw PasskeyError.notRegistered }

        isProcessing = true
        lastError    = nil
        defer { isProcessing = false }

        let context = LAContext()
        let reason  = "Autentifică-te în cont."

        do {
            let success = try await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)
            guard success else {
                throw PasskeyError.authenticationFailed("Verificarea biometrică nu a reușit.")
            }
        } catch let laError as LAError {
            if laError.code == .userCancel || laError.code == .appCancel {
                throw CancellationError()
            }
            let wrapped = PasskeyError.authenticationFailed(laError.localizedDescription)
            lastError = wrapped.localizedDescription
            throw wrapped
        }
    }

    // MARK: - Remove
    func removePasskey() {
        UserDefaults.standard.removeObject(forKey: BiometricStore.isRegistered)
        UserDefaults.standard.removeObject(forKey: BiometricStore.username)
        isRegistered = false
    }
}
