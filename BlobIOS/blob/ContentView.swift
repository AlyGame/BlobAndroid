//
//  ContentView.swift
//  blob
//
//  Created by Sebastian on 10.07.2026.
//

import SwiftUI
import Observation
import Combine
import MapKit
import Charts
import AVFoundation
import AudioToolbox
import PassKit
import UIKit
import CoreHaptics
import CoreLocation
import PhotosUI
import CoreImage
import CoreImage.CIFilterBuiltins
import MultipeerConnectivity
import StoreKit

// MARK: - Design System
//
// Shared vocabulary for color, type, and spring physics.
// Glass/material rendering is delegated to the system via .glassEffect() / GlassEffectContainer.

enum Eco {

    // MARK: Color & Gradients
    enum Palette {
        static func forScore(_ value: Double) -> Color {
            switch value {
            case 8...: return Color(uiColor: .systemGreen)
            case 5..<8: return Color(uiColor: .systemYellow)
            default: return Color(uiColor: .systemRed)
            }
        }

        static func scoreGradient(_ value: Double) -> LinearGradient {
            let base = forScore(value)
            return LinearGradient(
                colors: [base, base.opacity(0.85)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        }

        static func scoreLabel(_ value: Double) -> String {
            let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"
            switch value {
            case 8...: return en ? "Excellent quality" : "Calitate excelentă"
            case 5..<8: return en ? "Good quality" : "Calitate bună"
            default: return en ? "Poor quality" : "Calitate slabă"
            }
        }

        static func forPollution(_ value: Int) -> Color {
            if value <= 10 {
                switch value {
                case ..<4: return Color(uiColor: .systemGreen)
                case 4...7: return Color(uiColor: .systemYellow)
                default: return Color(uiColor: .systemRed)
                }
            } else {
                switch value {
                case ..<30: return Color(uiColor: .systemGreen)
                case 30..<60: return Color(uiColor: .systemYellow)
                default: return Color(uiColor: .systemRed)
                }
            }
        }

        static func pollutionGradient(_ value: Int) -> LinearGradient {
            let base = forPollution(value)
            return LinearGradient(
                colors: [base, base.opacity(0.85)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        }

        static func pollutionLabel(_ value: Int) -> String {
            let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"
            if value <= 10 {
                switch value {
                case ..<4: return en ? "Clean area" : "Zonă curată"
                case 4...7: return en ? "Moderate pollution" : "Poluare moderată"
                default: return en ? "High pollution" : "Poluare ridicată"
                }
            } else {
                switch value {
                case ..<30: return en ? "Clean area" : "Zonă curată"
                case 30..<60: return en ? "Moderate pollution" : "Poluare moderată"
                default: return en ? "High pollution" : "Poluare ridicată"
                }
            }
        }
    }

    // MARK: Sync State
    enum CloudState {
        case idle
        case syncing
        case synced
        case offline
        case error

        var icon: String {
            switch self {
            case .idle:    return "cloud"
            case .syncing: return "arrow.triangle.2.circlepath.icloud"
            case .synced:  return "checkmark.icloud.fill"
            case .offline: return "icloud.slash"
            case .error:   return "exclamationmark.icloud"
            }
        }

        var color: Color {
            switch self {
            case .idle:    return .secondary
            case .syncing: return .blue
            case .synced:  return .green
            case .offline: return .orange
            case .error:   return .red
            }
        }

        var label: String {
            let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"
            switch self {
            case .idle:    return "Local"
            case .syncing: return en ? "Saving…"        : "Se salvează…"
            case .synced:  return en ? "Synced"          : "Sincronizat"
            case .offline: return en ? "Local storage"   : "Stocare locală"
            case .error:   return en ? "Error"           : "Eroare"
            }
        }
    }

    // MARK: Motion & Physics
    enum Motion {
        static var reduceMotion: Bool { UIAccessibility.isReduceMotionEnabled }

        static var standard: Animation {
            reduceMotion ? .easeInOut(duration: 0.2) : .spring(response: 0.35, dampingFraction: 1.0)
        }

        static var momentum: Animation {
            reduceMotion ? .easeInOut(duration: 0.2) : .spring(response: 0.4, dampingFraction: 0.8)
        }

        static var spring: Animation {
            standard
        }
    }

    enum Haptics {
        static func notification(_ type: UINotificationFeedbackGenerator.FeedbackType) {
            UINotificationFeedbackGenerator().notificationOccurred(type)
        }
        static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
        static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
        static func error() { UINotificationFeedbackGenerator().notificationOccurred(.error) }
        static func tap(_ style: UIImpactFeedbackGenerator.FeedbackStyle = .light) {
            UIImpactFeedbackGenerator(style: style).impactOccurred()
        }

        private static var paymentHapticEngine: CHHapticEngine?

        static func playPaymentSuccessFeedback() {
            // 1. Play native Apple Pay chime
            AudioServicesPlayAlertSound(1407)

            // 2. Immediate strong tactile punch right under the finger
            let instantImpact = UIImpactFeedbackGenerator(style: .rigid)
            instantImpact.prepare()
            instantImpact.impactOccurred(intensity: 1.0)

            // 3. Apple Pay high-fidelity tactile vibration pattern via CoreHaptics
            if supportsHaptics {
                do {
                    if paymentHapticEngine == nil {
                        paymentHapticEngine = try CHHapticEngine()
                        paymentHapticEngine?.resetHandler = {
                            try? paymentHapticEngine?.start()
                        }
                    }
                    try paymentHapticEngine?.start()

                    let events: [CHHapticEvent] = [
                        CHHapticEvent(
                            eventType: .hapticTransient,
                            parameters: [
                                CHHapticEventParameter(parameterID: .hapticIntensity, value: 1.0),
                                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.85)
                            ],
                            relativeTime: 0.0
                        ),
                        CHHapticEvent(
                            eventType: .hapticContinuous,
                            parameters: [
                                CHHapticEventParameter(parameterID: .hapticIntensity, value: 1.0),
                                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.5)
                            ],
                            relativeTime: 0.05,
                            duration: 0.20
                        ),
                        CHHapticEvent(
                            eventType: .hapticTransient,
                            parameters: [
                                CHHapticEventParameter(parameterID: .hapticIntensity, value: 1.0),
                                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.8)
                            ],
                            relativeTime: 0.18
                        )
                    ]

                    let pattern = try CHHapticPattern(events: events, parameters: [])
                    let player = try paymentHapticEngine?.makePlayer(with: pattern)
                    try player?.start(atTime: CHHapticTimeImmediate)
                } catch {
                    playPaymentFallbackSequence()
                }
            } else {
                playPaymentFallbackSequence()
            }

            // Also queue secondary impact sequence to ensure strong physical vibration across all device conditions
            playPaymentFallbackSequence()
        }

        private static func playPaymentFallbackSequence() {
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(60))
                let heavy = UIImpactFeedbackGenerator(style: .heavy)
                heavy.prepare()
                heavy.impactOccurred(intensity: 1.0)

                try? await Task.sleep(for: .milliseconds(90))
                let notif = UINotificationFeedbackGenerator()
                notif.prepare()
                notif.notificationOccurred(.success)
            }
        }

        private static var hapticEngine: CHHapticEngine?
        private static var activePlayer: CHHapticAdvancedPatternPlayer?
        private static var timerTask: Task<Void, Never>?

        private static var supportsHaptics: Bool {
            CHHapticEngine.capabilitiesForHardware().supportsHaptics
        }

        static func captureLong() {
            if supportsHaptics {
                let generator = UIImpactFeedbackGenerator(style: .heavy)
                generator.prepare()
                generator.impactOccurred(intensity: 1.0)
            } else {
                UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
            }
        }

        static func startRamping(duration: TimeInterval = 3.0) {
            stopRamping()

            // Immediate distinct shutter tactile confirmation
            let initialGen = UIImpactFeedbackGenerator(style: .medium)
            initialGen.prepare()
            initialGen.impactOccurred(intensity: 0.85)

            if supportsHaptics {
                do {
                    if hapticEngine == nil {
                        hapticEngine = try CHHapticEngine()
                        hapticEngine?.resetHandler = {
                            try? hapticEngine?.start()
                        }
                    }
                    try hapticEngine?.start()

                    var events: [CHHapticEvent] = []

                    // 1. Continuous robust ramping vibration
                    let initialIntensity = CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.35)
                    let initialSharpness = CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.30)
                    let continuous = CHHapticEvent(
                        eventType: .hapticContinuous,
                        parameters: [initialIntensity, initialSharpness],
                        relativeTime: 0.02,
                        duration: duration
                    )
                    events.append(continuous)

                    // 2. Accelerating transient pulse ticks for an intense tactile crescendo sensation
                    let tickTimes: [(TimeInterval, Float, Float)] = [
                        (0.12, 0.40, 0.40),
                        (0.40, 0.48, 0.48),
                        (0.70, 0.58, 0.58),
                        (0.98, 0.68, 0.68),
                        (1.24, 0.78, 0.78),
                        (1.48, 0.85, 0.85),
                        (1.70, 0.90, 0.90),
                        (1.90, 0.95, 0.95),
                        (2.08, 1.00, 1.00),
                        (2.24, 1.00, 1.00),
                        (2.38, 1.00, 1.00),
                        (2.50, 1.00, 1.00),
                        (2.61, 1.00, 1.00),
                        (2.71, 1.00, 1.00),
                        (2.80, 1.00, 1.00),
                        (2.88, 1.00, 1.00),
                        (2.95, 1.00, 1.00)
                    ]

                    for (time, intVal, sharpVal) in tickTimes {
                        if time < duration {
                            let pInt = CHHapticEventParameter(parameterID: .hapticIntensity, value: intVal)
                            let pSharp = CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpVal)
                            events.append(CHHapticEvent(eventType: .hapticTransient, parameters: [pInt, pSharp], relativeTime: time))
                        }
                    }

                    // 3. Dynamic intensity curve scaling to maximum output
                    let intensityCurve = CHHapticParameterCurve(
                        parameterID: .hapticIntensityControl,
                        controlPoints: [
                            CHHapticParameterCurve.ControlPoint(relativeTime: 0.0, value: 0.35),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.25, value: 0.55),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.50, value: 0.75),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.75, value: 0.90),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration, value: 1.0)
                        ],
                        relativeTime: 0
                    )

                    // 4. Dynamic sharpness curve
                    let sharpnessCurve = CHHapticParameterCurve(
                        parameterID: .hapticSharpnessControl,
                        controlPoints: [
                            CHHapticParameterCurve.ControlPoint(relativeTime: 0.0, value: 0.30),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.25, value: 0.50),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.50, value: 0.75),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration * 0.75, value: 0.90),
                            CHHapticParameterCurve.ControlPoint(relativeTime: duration, value: 1.0)
                        ],
                        relativeTime: 0
                    )

                    let pattern = try CHHapticPattern(events: events, parameterCurves: [intensityCurve, sharpnessCurve])
                    activePlayer = try hapticEngine?.makeAdvancedPlayer(with: pattern)
                    try activePlayer?.start(atTime: CHHapticTimeImmediate)
                } catch {
                    startPulseFallback(duration: duration)
                }
            } else {
                startPulseFallback(duration: duration)
            }
        }

        private static func startPulseFallback(duration: TimeInterval) {
            timerTask?.cancel()
            timerTask = Task { @MainActor in
                let steps = 18
                let baseInterval = duration / Double(steps)
                for step in 0..<steps {
                    if Task.isCancelled { return }
                    let progress = Double(step) / Double(steps)
                    let style: UIImpactFeedbackGenerator.FeedbackStyle = progress < 0.3 ? .medium : .heavy
                    let intensity = max(0.4, min(1.0, 0.4 + progress * 0.6))
                    UIImpactFeedbackGenerator(style: style).impactOccurred(intensity: intensity)
                    let interval = max(0.06, baseInterval * (1.0 - progress * 0.45))
                    try? await Task.sleep(for: .seconds(interval))
                }
            }
        }

        static func stopRampingWithFinish() {
            stopRamping()
            success()
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred(intensity: 1.0)

            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(75))
                UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: 1.0)
            }
        }

        static func stopRamping() {
            timerTask?.cancel()
            timerTask = nil
            try? activePlayer?.stop(atTime: CHHapticTimeImmediate)
            activePlayer = nil
            hapticEngine?.stop(completionHandler: nil)
            hapticEngine = nil
        }
    }

    // MARK: Layout Constants
    enum Spacing {
        static let xs: CGFloat = 4
        static let s: CGFloat = 8
        static let m: CGFloat = 12
        static let l: CGFloat = 16
        static let xl: CGFloat = 20
        static let xxl: CGFloat = 24
        static let xxxl: CGFloat = 32
    }
}

// MARK: - Liquid Glass vs Solid Card Modifier (iOS 17+ and Accessibility Compatible)

struct EcoCardModifier: ViewModifier {
    @AppStorage("useLiquidGlass") private var useLiquidGlass: Bool = true
    var cornerRadius: CGFloat = 20
    var tint: Color? = nil

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *), useLiquidGlass {
            if let tint = tint {
                content
                    .glassEffect(.regular.tint(tint), in: .rect(cornerRadius: cornerRadius, style: .continuous))
            } else {
                content
                    .glassEffect(.regular, in: .rect(cornerRadius: cornerRadius, style: .continuous))
            }
        } else {
            // Mod nativ Apple HIG cu materiale de sistem — arată impecabil și premium fără Liquid Glass
            content
                .background(
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .fill(tint != nil ? tint!.opacity(0.14) : Color(uiColor: .secondarySystemBackground).opacity(0.85))
                        .background(
                            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                                .fill(.ultraThinMaterial)
                        )
                )
                .overlay(
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.35),
                                    Color.white.opacity(0.10),
                                    Color.clear
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 1
                        )
                )
                .shadow(color: Color.black.opacity(0.08), radius: 10, x: 0, y: 4)
        }
    }
}

struct EcoCapsuleModifier: ViewModifier {
    @AppStorage("useLiquidGlass") private var useLiquidGlass: Bool = true
    var tint: Color? = nil

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *), useLiquidGlass {
            if let tint = tint {
                content
                    .glassEffect(.regular.tint(tint), in: .capsule)
            } else {
                content
                    .glassEffect(.regular, in: .capsule)
            }
        } else {
            content
                .background(
                    Capsule()
                        .fill(tint != nil ? tint!.opacity(0.14) : Color(uiColor: .secondarySystemBackground).opacity(0.85))
                        .background(
                            Capsule().fill(.ultraThinMaterial)
                        )
                )
                .overlay(
                    Capsule()
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.35),
                                    Color.white.opacity(0.10),
                                    Color.clear
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 1
                        )
                )
                .shadow(color: Color.black.opacity(0.08), radius: 8, x: 0, y: 3)
        }
    }
}

struct EcoCircleGlassModifier: ViewModifier {
    @AppStorage("useLiquidGlass") private var useLiquidGlass: Bool = true
    var tint: Color? = nil

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *), useLiquidGlass {
            if let tint = tint {
                content
                    .glassEffect(.regular.tint(tint), in: .circle)
            } else {
                content
                    .glassEffect(.regular, in: .circle)
            }
        } else {
            content
                .background(
                    Circle()
                        .fill(tint != nil ? tint!.opacity(0.15) : Color(uiColor: .secondarySystemBackground).opacity(0.85))
                        .background(
                            Circle().fill(.ultraThinMaterial)
                        )
                )
                .overlay(
                    Circle()
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.40),
                                    Color.white.opacity(0.12),
                                    Color.clear
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 1
                        )
                )
                .shadow(color: Color.black.opacity(0.10), radius: 8, x: 0, y: 3)
        }
    }
}

struct PressableScaleButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.90 : 1.0)
            .opacity(configuration.isPressed ? 0.85 : 1.0)
            .animation(.easeInOut(duration: 0.12), value: configuration.isPressed)
    }
}

struct MapLocationGlassButton: View {
    var isEnglish: Bool
    let action: () -> Void
    @AppStorage("useLiquidGlass") private var useLiquidGlass: Bool = true

    var body: some View {
        Button(action: action) {
            ZStack {
                if #available(iOS 26.0, *), useLiquidGlass {
                    // Liquid Glass (iOS 26+)
                    Circle()
                        .frame(width: 48, height: 48)
                        .glassEffect(.regular, in: .circle)
                        .overlay(
                            // Liquid specular sheen
                            Circle()
                                .strokeBorder(
                                    LinearGradient(
                                        colors: [
                                            Color.white.opacity(0.65),
                                            Color.white.opacity(0.15),
                                            Color.clear
                                        ],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    ),
                                    lineWidth: 1.2
                                )
                        )
                        .shadow(color: Color.black.opacity(0.15), radius: 10, x: 0, y: 5)
                } else {
                    // Substituent Apple Maps pentru iOS mai mic (< iOS 26) / Mod solid
                    Circle()
                        .fill(.ultraThinMaterial)
                        .frame(width: 48, height: 48)
                        .overlay(
                            Circle()
                                .strokeBorder(Color(uiColor: .separator).opacity(0.4), lineWidth: 0.8)
                        )
                        .shadow(color: Color.black.opacity(0.12), radius: 6, x: 0, y: 3)
                }

                Image(systemName: "location.fill")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Color.green)
            }
            .contentShape(Circle())
        }
        .buttonStyle(PressableScaleButtonStyle())
        .accessibilityLabel(isEnglish ? "Center on my location" : "Centrează pe locația mea")
    }
}

extension View {
    func ecoGlassCard(cornerRadius: CGFloat = 20, tint: Color? = nil) -> some View {
        self.modifier(EcoCardModifier(cornerRadius: cornerRadius, tint: tint))
    }

    func ecoGlassCapsule(tint: Color? = nil) -> some View {
        self.modifier(EcoCapsuleModifier(tint: tint))
    }

    func ecoGlassCircle(tint: Color? = nil) -> some View {
        self.modifier(EcoCircleGlassModifier(tint: tint))
    }
}

// MARK: - Nearby shake pairing

private struct NearbyPairingMessage: Codable, Sendable {
    enum Kind: String, Codable, Sendable { case hello, shake, accept }
    let kind: Kind
    let username: String
}

@MainActor
final class NearbyFriendPairing: NSObject, ObservableObject {
    private static let serviceType = "blob-pair"

    @Published private(set) var connected = false
    @Published private(set) var matchedUsername: String?
    @Published private(set) var localAccepted = false
    @Published private(set) var peerAccepted = false
    @Published private(set) var hasShaken = false
    @Published private(set) var isReadyToFinish = false
    @Published private(set) var errorMessage: String?

    private var username = ""
    private var session: MCSession?
    private var advertiser: MCNearbyServiceAdvertiser?
    private var browser: MCNearbyServiceBrowser?
    private var peerUsernames: [MCPeerID: String] = [:]
    private var invitedPeers = Set<MCPeerID>()
    private var remoteUsernameByPeer: [MCPeerID: String] = [:]
    private var matchedPeerID: MCPeerID?
    private var lastLocalShake: Date?
    private var lastRemoteShakeByPeer: [MCPeerID: Date] = [:]
    private var lastHandledShake: Date?
    private var isActive = false

    func start(username: String) {
        stop()
        let clean = username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !clean.isEmpty else {
            errorMessage = "Conectează-te la cont pentru a găsi prieteni din apropiere."
            return
        }
        self.username = clean
        isActive = true
        errorMessage = nil
        let peer = MCPeerID(displayName: "blob-\(UUID().uuidString.prefix(8))")
        let newSession = MCSession(peer: peer, securityIdentity: nil, encryptionPreference: .required)
        newSession.delegate = self
        session = newSession

        let newAdvertiser = MCNearbyServiceAdvertiser(
            peer: peer,
            discoveryInfo: ["username": clean],
            serviceType: Self.serviceType
        )
        newAdvertiser.delegate = self
        advertiser = newAdvertiser
        newAdvertiser.startAdvertisingPeer()

        let newBrowser = MCNearbyServiceBrowser(peer: peer, serviceType: Self.serviceType)
        newBrowser.delegate = self
        browser = newBrowser
        newBrowser.startBrowsingForPeers()
    }

    func stop() {
        isActive = false
        advertiser?.stopAdvertisingPeer()
        browser?.stopBrowsingForPeers()
        session?.disconnect()
        advertiser = nil
        browser = nil
        session = nil
        peerUsernames.removeAll()
        invitedPeers.removeAll()
        remoteUsernameByPeer.removeAll()
        matchedPeerID = nil
        lastLocalShake = nil
        lastRemoteShakeByPeer.removeAll()
        lastHandledShake = nil
        connected = false
        matchedUsername = nil
        localAccepted = false
        peerAccepted = false
        hasShaken = false
        isReadyToFinish = false
    }

    func registerShake() {
        guard isActive, matchedUsername == nil else { return }
        let now = Date()
        if let lastHandledShake, now.timeIntervalSince(lastHandledShake) < 1.5 { return }
        lastHandledShake = now
        lastLocalShake = now
        hasShaken = true
        send(.shake)
        confirmSimultaneousShakeIfReady()
    }

    func acceptPairing() {
        guard isActive, matchedUsername != nil, !localAccepted else { return }
        localAccepted = true
        send(.accept)
        updateCompletionState()
    }

    private func send(_ kind: NearbyPairingMessage.Kind) {
        guard let session, !session.connectedPeers.isEmpty,
              let data = try? JSONEncoder().encode(NearbyPairingMessage(kind: kind, username: username)) else { return }
        do { try session.send(data, toPeers: session.connectedPeers, with: .reliable) }
        catch { errorMessage = "Nu s-a putut transmite gestul. Țineți telefoanele aproape și încearcă din nou." }
    }

    private func confirmSimultaneousShakeIfReady() {
        guard let localShake = lastLocalShake,
              let match = lastRemoteShakeByPeer.first(where: { abs(localShake.timeIntervalSince($0.value)) <= 4 }),
              let peerUsername = remoteUsernameByPeer[match.key],
              !peerUsername.isEmpty, peerUsername != username else { return }
        matchedUsername = peerUsername
        matchedPeerID = match.key
    }

    private func handle(_ message: NearbyPairingMessage, from peer: MCPeerID) {
        guard isActive, !message.username.isEmpty, message.username != username else { return }
        remoteUsernameByPeer[peer] = message.username
        switch message.kind {
        case .hello:
            break
        case .shake:
            lastRemoteShakeByPeer[peer] = Date()
            confirmSimultaneousShakeIfReady()
        case .accept:
            guard matchedUsername == message.username else { return }
            peerAccepted = true
            updateCompletionState()
        }
    }

    private func updateCompletionState() {
        isReadyToFinish = localAccepted && peerAccepted
    }
}

extension NearbyFriendPairing: MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate, MCSessionDelegate {
    nonisolated func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID, withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void) {
        Task { @MainActor in invitationHandler(self.isActive, self.session) }
    }

    nonisolated func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) {
        Task { @MainActor in self.errorMessage = error.localizedDescription }
    }

    nonisolated func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        guard let remoteUsername = info?["username"]?.lowercased(), !remoteUsername.isEmpty else { return }
        Task { @MainActor in
            guard self.isActive, remoteUsername != self.username,
                  let session = self.session, let browser = self.browser else { return }
            self.peerUsernames[peerID] = remoteUsername
            // One device invites, avoiding a race where both sessions invite each other.
            guard self.username < remoteUsername, self.invitedPeers.insert(peerID).inserted else { return }
            browser.invitePeer(peerID, to: session, withContext: nil, timeout: 12)
        }
    }

    nonisolated func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        Task { @MainActor in self.peerUsernames.removeValue(forKey: peerID) }
        Task { @MainActor in self.invitedPeers.remove(peerID) }
    }

    nonisolated func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) {
        Task { @MainActor in self.errorMessage = error.localizedDescription }
    }

    nonisolated func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        Task { @MainActor in
            guard self.isActive else { return }
            self.connected = !session.connectedPeers.isEmpty
            if state == .connected {
                self.send(.hello)
            } else if state == .notConnected, self.matchedUsername == nil {
                self.lastRemoteShakeByPeer.removeValue(forKey: peerID)
                self.remoteUsernameByPeer.removeValue(forKey: peerID)
            } else if state == .notConnected, self.matchedPeerID == peerID {
                self.matchedPeerID = nil
                self.matchedUsername = nil
                self.localAccepted = false
                self.peerAccepted = false
                self.isReadyToFinish = false
                self.hasShaken = false
                self.lastLocalShake = nil
                self.lastRemoteShakeByPeer.removeValue(forKey: peerID)
                self.remoteUsernameByPeer.removeValue(forKey: peerID)
            }
        }
    }

    nonisolated func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        Task { @MainActor in
            guard let message = try? JSONDecoder().decode(NearbyPairingMessage.self, from: data) else { return }
            self.handle(message, from: peerID)
        }
    }

    nonisolated func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID) {}
    nonisolated func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress) {}
    nonisolated func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: Error?) {}
}

// MARK: - Shake Gesture Detection

extension NSNotification.Name {
    static let deviceDidShakeNotification = NSNotification.Name("blob.deviceDidShake")
}

extension UIWindow {
    open override func motionEnded(_ motion: UIEvent.EventSubtype, with event: UIEvent?) {
        super.motionEnded(motion, with: event)
        if motion == .motionShake {
            NotificationCenter.default.post(name: .deviceDidShakeNotification, object: nil)
        }
    }
}

struct DeviceShakeViewModifier: ViewModifier {
    let action: () -> Void

    func body(content: Content) -> some View {
        content
            .onReceive(NotificationCenter.default.publisher(for: .deviceDidShakeNotification)) { _ in
                action()
            }
    }
}

extension View {
    func onDeviceShake(perform action: @escaping () -> Void) -> some View {
        self.modifier(DeviceShakeViewModifier(action: action))
    }
}

// MARK: - Foldable & Dual-Screen Support (iPhone Duo / Tabletop / Book Posture)

enum DevicePosture: Equatable {
    case flat
    case folded(angle: Double)
    case tabletop
    case book
}

struct HingeLayoutGuide: ViewModifier {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    func body(content: Content) -> some View {
        if horizontalSizeClass == .regular {
            content
                .environment(\.dynamicTypeSize, .large)
        } else {
            content
        }
    }
}

extension View {
    func adaptiveHingeLayout() -> some View {
        self.modifier(HingeLayoutGuide())
    }
}

// MARK: - Clustered Map Report Pin Model

struct ClusteredReportPin: Identifiable {
    let id: String
    let coordinate: CLLocationCoordinate2D
    let averagePollutionScore: Int
    let reports: [EnvReport]
    let hasOwnReport: Bool

    var count: Int { reports.count }
    var isCluster: Bool { reports.count > 1 }

    var outerRadius: CLLocationDistance {
        let raw = 70 + averagePollutionScore * 2 + count * 10
        let clamped = max(90, min(320, raw))
        return Double(clamped)
    }

    var innerRadius: CLLocationDistance {
        let raw = 25 + averagePollutionScore + count * 4
        let clamped = max(35, min(120, raw))
        return Double(clamped)
    }

    static func isYellowScore(_ score: Int) -> Bool {
        if score <= 10 {
            return (4...7).contains(score)
        } else {
            return (30..<60).contains(score)
        }
    }

    /// Dacă sunt multe scanări galbene în zonă (poluare moderată cumulativă), transformăm semnalul în alertă roșie
    var isMultiYellowZone: Bool {
        let yellowReports = reports.filter { Self.isYellowScore($0.pollutionScore) }
        return yellowReports.count >= 2 || (isCluster && Self.isYellowScore(averagePollutionScore))
    }

    var zoneCircleColor: Color {
        if isMultiYellowZone {
            return Color(uiColor: .systemRed)
        }
        return Eco.Palette.forPollution(averagePollutionScore)
    }
}

// MARK: - Scan Rate Limiter & Anti-Spam (Max 10 scans / min -> 5 min cooldown)

@Observable
final class ScanRateLimiter {
    static let shared = ScanRateLimiter()

    private let maxScansPerMinute: Int = 10
    private let windowSeconds: TimeInterval = 60.0
    private let cooldownDuration: TimeInterval = 300.0 // 5 minute pauză

    private let timestampsKey = "blob.scanRateLimiter.timestamps"
    private let cooldownKey = "blob.scanRateLimiter.cooldownUntil"

    private(set) var cooldownUntil: Date?
    private(set) var remainingSeconds: Int = 0
    private var scanTimestamps: [Date] = []
    private var timer: Timer?

    private init() {
        loadPersistedState()
        updateCooldownState()
        startTimerIfNeeded()
    }

    var isLocked: Bool {
        remainingSeconds > 0
    }

    var formattedRemainingTime: String {
        let minutes = remainingSeconds / 60
        let seconds = remainingSeconds % 60
        return String(format: "%d:%02d min", minutes, seconds)
    }

    /// Verifică dacă utilizatorul poate efectua o scanare. Returnează true dacă este permis.
    func canScan() -> Bool {
        updateCooldownState()
        return !isLocked
    }

    /// Înregistrează o tentativă de scanare. Dacă s-au atins > 10 scanări în ultimul minut,
    /// activează automat cooldown-ul de 5 minute.
    @discardableResult
    func recordScan() -> Bool {
        updateCooldownState()
        if isLocked {
            return false
        }

        let now = Date()
        pruneOldTimestamps(now: now)
        scanTimestamps.append(now)
        persistTimestamps()

        if scanTimestamps.count > maxScansPerMinute {
            // Depășit pragul de 10 scanări / minut -> activează pauză de 5 minute
            let lockDate = now.addingTimeInterval(cooldownDuration)
            cooldownUntil = lockDate
            UserDefaults.standard.set(lockDate.timeIntervalSince1970, forKey: cooldownKey)
            updateCooldownState()
            startTimerIfNeeded()
            return false
        }
        return true
    }

    private func pruneOldTimestamps(now: Date = Date()) {
        let cutoff = now.addingTimeInterval(-windowSeconds)
        scanTimestamps = scanTimestamps.filter { $0 >= cutoff }
    }

    func updateCooldownState() {
        if let lock = cooldownUntil {
            let diff = Int(ceil(lock.timeIntervalSinceNow))
            if diff > 0 {
                remainingSeconds = diff
            } else {
                remainingSeconds = 0
                cooldownUntil = nil
                UserDefaults.standard.removeObject(forKey: cooldownKey)
                timer?.invalidate()
                timer = nil
            }
        } else {
            remainingSeconds = 0
        }
    }

    private func startTimerIfNeeded() {
        guard isLocked else { return }
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            DispatchQueue.main.async {
                self?.updateCooldownState()
            }
        }
    }

    private func loadPersistedState() {
        if let savedLock = UserDefaults.standard.object(forKey: cooldownKey) as? TimeInterval {
            let date = Date(timeIntervalSince1970: savedLock)
            if date > Date() {
                self.cooldownUntil = date
            } else {
                UserDefaults.standard.removeObject(forKey: cooldownKey)
            }
        }

        if let savedTimes = UserDefaults.standard.array(forKey: timestampsKey) as? [TimeInterval] {
            let cutoff = Date().addingTimeInterval(-windowSeconds).timeIntervalSince1970
            self.scanTimestamps = savedTimes.filter { $0 >= cutoff }.map { Date(timeIntervalSince1970: $0) }
        }
    }

    private func persistTimestamps() {
        let raw = scanTimestamps.map(\.timeIntervalSince1970)
        UserDefaults.standard.set(raw, forKey: timestampsKey)
    }
}

// MARK: - Feature Flags

/// Setează `true` pentru a arăta tab-ul Recompense, `false` pentru a-l ascunde
/// (dezactivează când nu există parteneri activi).
let showRewardsTab: Bool = false

// MARK: - Domain Model

enum Tabs: Hashable {
    case home, map, rewards, profil
}

enum RewardCategory: String, CaseIterable, Identifiable {
    case all = "Toate"
    case vouchers = "Vouchere"
    case eco = "Eco & Natură"
    case partners = "Parteneri"
    case donations = "Donații"

    var id: String { rawValue }

    var icon: String {
        switch self {
        case .all: return "sparkles"
        case .vouchers: return "ticket.fill"
        case .eco: return "leaf.fill"
        case .partners: return "bag.fill"
        case .donations: return "heart.fill"
        }
    }

    /// Localized display label (reads UserDefaults directly so it works from static/enum context).
    var displayName: String {
        let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"
        switch self {
        case .all:       return en ? "All"         : "Toate"
        case .vouchers:  return en ? "Vouchers"    : "Vouchere"
        case .eco:       return en ? "Eco & Nature": "Eco & Natură"
        case .partners:  return en ? "Partners"    : "Parteneri"
        case .donations: return en ? "Donations"   : "Donații"
        }
    }
}

struct RewardItem: Identifiable, Hashable {
    let id: UUID
    let title: String
    let partner: String
    let pointsCost: Int
    let category: RewardCategory
    let icon: String
    let tintColor: Color
    let description: String
    let terms: String
    let valueLabel: String
    let isFeatured: Bool

    init(
        id: UUID = UUID(),
        title: String,
        partner: String,
        pointsCost: Int,
        category: RewardCategory,
        icon: String,
        tintColor: Color = .green,
        description: String,
        terms: String,
        valueLabel: String,
        isFeatured: Bool = false
    ) {
        self.id = id
        self.title = title
        self.partner = partner
        self.pointsCost = pointsCost
        self.category = category
        self.icon = icon
        self.tintColor = tintColor
        self.description = description
        self.terms = terms
        self.valueLabel = valueLabel
        self.isFeatured = isFeatured
    }
}

struct RedeemedReward: Identifiable, Hashable, Codable {
    let id: UUID
    let rewardTitle: String
    let partner: String
    let pointsCost: Int
    let voucherCode: String
    let redeemedDate: Date
    var isUsed: Bool
    var isSavedToWallet: Bool
    let icon: String
    let categoryRaw: String
    let valueLabel: String

    init(
        id: UUID = UUID(),
        rewardTitle: String,
        partner: String,
        pointsCost: Int,
        voucherCode: String,
        redeemedDate: Date = .now,
        isUsed: Bool = false,
        isSavedToWallet: Bool = false,
        icon: String,
        categoryRaw: String,
        valueLabel: String
    ) {
        self.id = id
        self.rewardTitle = rewardTitle
        self.partner = partner
        self.pointsCost = pointsCost
        self.voucherCode = voucherCode
        self.redeemedDate = redeemedDate
        self.isUsed = isUsed
        self.isSavedToWallet = isSavedToWallet
        self.icon = icon
        self.categoryRaw = categoryRaw
        self.valueLabel = valueLabel
    }

    enum CodingKeys: String, CodingKey {
        case id, rewardTitle, partner, pointsCost, voucherCode, redeemedDate, isUsed, isSavedToWallet, icon, categoryRaw, valueLabel
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(UUID.self, forKey: .id)
        rewardTitle = try container.decode(String.self, forKey: .rewardTitle)
        partner = try container.decode(String.self, forKey: .partner)
        pointsCost = try container.decode(Int.self, forKey: .pointsCost)
        voucherCode = try container.decode(String.self, forKey: .voucherCode)
        redeemedDate = try container.decode(Date.self, forKey: .redeemedDate)
        isUsed = try container.decode(Bool.self, forKey: .isUsed)
        isSavedToWallet = try container.decodeIfPresent(Bool.self, forKey: .isSavedToWallet) ?? false
        icon = try container.decode(String.self, forKey: .icon)
        categoryRaw = try container.decode(String.self, forKey: .categoryRaw)
        valueLabel = try container.decode(String.self, forKey: .valueLabel)
    }
}

enum RewardCatalogue {
    static var items: [RewardItem] {
        let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"
        return [
            RewardItem(
                title: en ? "Plant a Tree in the Community Forest" : "Plantează un Copac în Pădurea Comunitară",
                partner: en ? "Planting Good Deeds" : "Plantăm Fapte Bune",
                pointsCost: 150,
                category: .eco,
                icon: "leaf.circle.fill",
                tintColor: .green,
                description: en
                    ? "Plant and care for a native tree in your name in an underprivileged area of Romania. You receive an official digital certificate with GPS coordinates and quarterly monitoring."
                    : "Plantează și îngrijește un arbore nativ în numele tău într-o zonă defavorizată a României. Primești certificat digital oficial cu coordonate GPS și monitorizare trimestrială.",
                terms: en
                    ? "The tree will be planted in the national reforestation campaign. The digital certificate is instantly available in the app."
                    : "Arborele va fi plantat în campania națională de împădurire. Certificatul digital este disponibil instant în aplicație.",
                valueLabel: en ? "1 Tree" : "1 Arbore",
                isFeatured: true
            ),
            RewardItem(
                title: en ? "20% Discount Voucher for Books & Guides" : "Voucher 20% Reducere la Cărți & Ghiduri",
                partner: "Cărturești",
                pointsCost: 90,
                category: .vouchers,
                icon: "book.fill",
                tintColor: .orange,
                description: en
                    ? "20% discount applicable to any ecology, environment, flora & fauna or sustainable development title online and in bookstores."
                    : "Reducere de 20% aplicabilă la orice titlu de ecologie, mediu, floră și faună sau dezvoltare durabilă online și în librării.",
                terms: en
                    ? "Valid for 30 days from redemption. Applies to online shopping cart or at the checkout counter."
                    : "Valabil 30 de zile de la data revendicării. Se aplică la coșul de cumpărături online sau la casa de marcat.",
                valueLabel: "-20%"
            ),
            RewardItem(
                title: en ? "Free Coffee in Your Own Cup" : "Cafea Gratuită în Recipient Propriu",
                partner: "5 to go",
                pointsCost: 50,
                category: .partners,
                icon: "cup.and.saucer.fill",
                tintColor: .brown,
                description: en
                    ? "Enjoy your favorite complimentary coffee or hot drink by bringing your own reusable cup or tumbler to any 5 to go coffee shop."
                    : "Bucură-te de o cafea sau băutură caldă preferată gratuită aducând propria cană sau termos reutilizabil în oricare cafenea 5 to go.",
                terms: en
                    ? "Show the QR code to the barista before ordering. Valid for 14 days after activation."
                    : "Prezintă codul QR barista înainte de prepararea comenzii. Valabil 14 zile de la activare.",
                valueLabel: en ? "Free" : "Gratuit"
            ),
            RewardItem(
                title: en ? "Integrated Urban Transit 2-Ride Ticket" : "Bilet 2 Călătorii Transport Urban Integrat",
                partner: en ? "STB & Metro" : "STB & Metrou",
                pointsCost: 65,
                category: .eco,
                icon: "tram.fill",
                tintColor: .blue,
                description: en
                    ? "Choose green transit and help cut urban emissions with a 2-ride pass integrated across the public transit network."
                    : "Alege transportul ecologic și contribuie la reducerea emisiilor urbane cu un abonament de 2 călătorii integrate în rețeaua publică.",
                terms: en
                    ? "The unique code can be loaded onto your transit card or directly via the partner app."
                    : "Codul unic se poate încărca pe cardul de transport sau direct prin aplicația parteneră.",
                valueLabel: en ? "2 Rides" : "2 Călătorii"
            ),
            RewardItem(
                title: en ? "15 RON Donation - Nature Conservation" : "Donație 15 RON - Protecția Naturii",
                partner: en ? "WWF Romania" : "WWF România",
                pointsCost: 110,
                category: .donations,
                icon: "heart.circle.fill",
                tintColor: .red,
                description: en
                    ? "Turn points earned by cleaning nature into a direct 15 RON donation to protect Carpathian biodiversity."
                    : "Transformă punctele obținute prin curățarea naturii într-o donație directă de 15 RON pentru protejarea biodiversității carpatine.",
                terms: en
                    ? "Donations are transferred monthly directly to active conservation projects."
                    : "Donațiile sunt virate lunar direct către proiectele active de conservare ale organizației.",
                valueLabel: "15 RON"
            ),
            RewardItem(
                title: en ? "30 RON Zero Waste Store Voucher" : "Voucher 30 RON Magazin Zero Waste",
                partner: en ? "EcoMarket Romania" : "EcoMarket România",
                pointsCost: 130,
                category: .vouchers,
                icon: "bag.circle.fill",
                tintColor: .teal,
                description: en
                    ? "30 RON discount on organic bulk foods, refillable eco detergents, and plastic-free cosmetics."
                    : "Reducere de 30 RON la alimente bio în vrac, detergenți ecologici reumplibili și cosmetice fără ambalaj plastic.",
                terms: en
                    ? "Valid on orders over 60 RON. Valid for 60 days."
                    : "Valabil pentru comenzi de minimum 60 RON. Valabilitate 60 de zile.",
                valueLabel: "30 RON"
            ),
            RewardItem(
                title: en ? "Set of 3 Organic Cotton Reusable Bags" : "Kit 3 Săculeți Reutilizabili din Bumbac Organic",
                partner: "Blob Community",
                pointsCost: 80,
                category: .eco,
                icon: "tshirt.fill",
                tintColor: .indigo,
                description: en
                    ? "Durable set of 3 GOTS-certified organic cotton bags for grocery shopping without single-use plastic bags."
                    : "Set durabil de 3 săculeți din bumbac organic certificat GOTS pentru cumpărături fără pungi de plastic de unică folosință.",
                terms: en
                    ? "Free delivery via Easybox locker or pickup at local Blob community events."
                    : "Livrare gratuită prin locker Easybox sau ridicare la evenimentele locale Blob.",
                valueLabel: en ? "3-Bag Kit" : "Kit 3 Buc"
            ),
            RewardItem(
                title: en ? "20 RON Donation - Urban Micro-Forests" : "Donație 20 RON - Mini-Păduri Urbane",
                partner: en ? "Urban Parks Association" : "Asociația Parcuri Urbane",
                pointsCost: 140,
                category: .donations,
                icon: "tree.fill",
                tintColor: .green,
                description: en
                    ? "Fund dense micro-forest planting (Miyawaki method) to clean air in congested city neighborhoods."
                    : "Finanțează plantarea de micro-păduri urbane compacte (metoda Miyawaki) pentru purificarea aerului în cartiere aglomerate.",
                terms: en
                    ? "You will receive an email photo update when your batch of saplings is planted."
                    : "Primești actualizare foto pe email când lotul respectiv de arbori este plantat.",
                valueLabel: "20 RON"
            )
        ]
    }
}

struct User {
    var id: UUID
    var username: String
    var name: String
    var points: Int
    var profileImage: Image
}

struct EnvReport: Identifiable, Hashable, Codable {
    let id: UUID
    let latitude: Double
    let longitude: Double
    let pollutionScore: Int
    let detectionResult: String
    let timeStamp: Date
    let username: String
    var pointsEarned: Int
    var frequencyTitle: String
    var frequencyDescription: String
    var imageFileName: String?
    var detectedItems: [MLAnalysisResult.DetectedItem]?
    /// CKRecord.ID.recordName — stocat după save/fetch din CloudKit pentru a permite ştergerea din cloud
    var cloudRecordName: String?

    init(
        id: UUID = UUID(),
        latitude: Double,
        longitude: Double,
        pollutionScore: Int,
        detectionResult: String,
        timeStamp: Date,
        username: String,
        pointsEarned: Int = 0,
        frequencyTitle: String = "",
        frequencyDescription: String = "",
        imageFileName: String? = nil,
        detectedItems: [MLAnalysisResult.DetectedItem]? = nil,
        cloudRecordName: String? = nil
    ) {
        self.id = id
        self.latitude = latitude
        self.longitude = longitude
        self.pollutionScore = pollutionScore
        self.detectionResult = detectionResult
        self.timeStamp = timeStamp
        self.username = username
        self.pointsEarned = pointsEarned
        self.frequencyTitle = frequencyTitle
        self.frequencyDescription = frequencyDescription
        self.imageFileName = imageFileName
        self.detectedItems = detectedItems
        self.cloudRecordName = cloudRecordName
    }

    enum CodingKeys: String, CodingKey {
        case id, latitude, longitude, pollutionScore, detectionResult, timeStamp, username, pointsEarned, frequencyTitle, frequencyDescription, imageFileName, detectedItems, cloudRecordName
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        latitude = try container.decode(Double.self, forKey: .latitude)
        longitude = try container.decode(Double.self, forKey: .longitude)
        pollutionScore = try container.decode(Int.self, forKey: .pollutionScore)
        detectionResult = try container.decode(String.self, forKey: .detectionResult)
        timeStamp = try container.decode(Date.self, forKey: .timeStamp)
        username = try container.decodeIfPresent(String.self, forKey: .username) ?? "eu"
        pointsEarned = try container.decodeIfPresent(Int.self, forKey: .pointsEarned) ?? 0
        frequencyTitle = try container.decodeIfPresent(String.self, forKey: .frequencyTitle) ?? ""
        frequencyDescription = try container.decodeIfPresent(String.self, forKey: .frequencyDescription) ?? ""
        imageFileName = try container.decodeIfPresent(String.self, forKey: .imageFileName)
        detectedItems = try container.decodeIfPresent([MLAnalysisResult.DetectedItem].self, forKey: .detectedItems)
        cloudRecordName = try container.decodeIfPresent(String.self, forKey: .cloudRecordName)
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(latitude, forKey: .latitude)
        try container.encode(longitude, forKey: .longitude)
        try container.encode(pollutionScore, forKey: .pollutionScore)
        try container.encode(detectionResult, forKey: .detectionResult)
        try container.encode(timeStamp, forKey: .timeStamp)
        try container.encode(username, forKey: .username)
        try container.encode(pointsEarned, forKey: .pointsEarned)
        try container.encode(frequencyTitle, forKey: .frequencyTitle)
        try container.encode(frequencyDescription, forKey: .frequencyDescription)
        try container.encodeIfPresent(imageFileName, forKey: .imageFileName)
        try container.encodeIfPresent(detectedItems, forKey: .detectedItems)
        try container.encodeIfPresent(cloudRecordName, forKey: .cloudRecordName)
    }

    var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }
}

struct ScannedZone: Identifiable, Hashable, Codable {
    let id: UUID
    let name: String
    let pollutionScore: Int
    let date: Date
    var points: Int

    init(id: UUID = UUID(), name: String, pollutionScore: Int, date: Date, points: Int = 0) {
        self.id = id
        self.name = name
        self.pollutionScore = pollutionScore
        self.date = date
        self.points = points
    }

    enum CodingKeys: String, CodingKey {
        case id, name, pollutionScore, date, points
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        name = try container.decode(String.self, forKey: .name)
        pollutionScore = try container.decode(Int.self, forKey: .pollutionScore)
        date = try container.decode(Date.self, forKey: .date)
        points = try container.decodeIfPresent(Int.self, forKey: .points) ?? 0
    }
}

/// Scan lifecycle
enum ScanFlow: Equatable {
    case idle
    case capturing
    case analyzing
    case result(EnvReport)
    case noDetection(String)
}

// MARK: - Local Persistence (UserDefaults)

enum LocalStore {
    private static let zonesKey = "blob.scannedZones"
    private static let reportsKey = "blob.reports"
    private static let pointsKey = "blob.userPoints"
    private static let highWaterMarkKey = "blob.pointsHighWaterMark"
    private static let profileImageKey = "blob.profileImageData"
    private static let redeemedRewardsKey = "blob.redeemedRewards"

    static func loadZones() -> [ScannedZone] {
        guard let data = UserDefaults.standard.data(forKey: zonesKey),
              let decoded = try? JSONDecoder().decode([ScannedZone].self, from: data)
        else { return [] }
        return decoded
    }

    static func saveZones(_ zones: [ScannedZone]) {
        if let data = try? JSONEncoder().encode(zones) {
            UserDefaults.standard.set(data, forKey: zonesKey)
        }
    }

    private static func sanitizeReports(_ reports: [EnvReport]) -> (reports: [EnvReport], changed: Bool) {
        var changed = false
        let sanitized = reports.map { r -> EnvReport in
            let safeUser = r.username.safePublicUsername
            if safeUser != r.username {
                changed = true
                return EnvReport(
                    id: r.id,
                    latitude: r.latitude,
                    longitude: r.longitude,
                    pollutionScore: r.pollutionScore,
                    detectionResult: r.detectionResult,
                    timeStamp: r.timeStamp,
                    username: safeUser,
                    pointsEarned: r.pointsEarned,
                    frequencyTitle: r.frequencyTitle,
                    frequencyDescription: r.frequencyDescription,
                    imageFileName: r.imageFileName,
                    detectedItems: r.detectedItems,
                    cloudRecordName: r.cloudRecordName
                )
            }
            return r
        }
        return (sanitized, changed)
    }

    static func loadReports() -> [EnvReport] {
        guard let data = UserDefaults.standard.data(forKey: reportsKey),
              let decoded = try? JSONDecoder().decode([EnvReport].self, from: data)
        else { return [] }
        let result = sanitizeReports(decoded)
        if result.changed {
            saveReports(result.reports)
        }
        return result.reports
    }

    static func saveReports(_ reports: [EnvReport]) {
        let cleaned = sanitizeReports(reports).reports
        if let data = try? JSONEncoder().encode(cleaned) {
            UserDefaults.standard.set(data, forKey: reportsKey)
        }
    }

    static func loadPoints() -> Int {
        if UserDefaults.standard.object(forKey: pointsKey) == nil {
            return 0
        }
        return UserDefaults.standard.integer(forKey: pointsKey)
    }

    static func savePoints(_ points: Int) {
        UserDefaults.standard.set(points, forKey: pointsKey)
        // Actualizează automat high-water mark dacă scorul a crescut
        let current = loadHighWaterMark()
        if points > current {
            UserDefaults.standard.set(points, forKey: highWaterMarkKey)
        }
    }

    /// Scorul maxim atins vreodată. Recalcularea administrativă îl poate reduce odată cu scorul curent.
    static func loadHighWaterMark() -> Int {
        if UserDefaults.standard.object(forKey: highWaterMarkKey) == nil {
            // Prima rulare: initializăm cu scorul curent
            let current = loadPoints()
            UserDefaults.standard.set(current, forKey: highWaterMarkKey)
            return current
        }
        return UserDefaults.standard.integer(forKey: highWaterMarkKey)
    }

    static func saveHighWaterMark(_ mark: Int) {
        UserDefaults.standard.set(mark, forKey: highWaterMarkKey)
    }

    static func loadProfileImageData() -> Data? {
        UserDefaults.standard.data(forKey: profileImageKey)
    }

    static func saveProfileImageData(_ data: Data?) {
        if let data {
            UserDefaults.standard.set(data, forKey: profileImageKey)
        } else {
            UserDefaults.standard.removeObject(forKey: profileImageKey)
        }
    }

    static func loadRedeemedRewards() -> [RedeemedReward] {
        guard let data = UserDefaults.standard.data(forKey: redeemedRewardsKey),
              let decoded = try? JSONDecoder().decode([RedeemedReward].self, from: data)
        else { return [] }
        return decoded
    }

    static func saveRedeemedRewards(_ rewards: [RedeemedReward]) {
        if let data = try? JSONEncoder().encode(rewards) {
            UserDefaults.standard.set(data, forKey: redeemedRewardsKey)
        }
    }

    private static let invitedFriendsKey = "blob.invitedFriends"

    static func loadInvitedFriends() -> [String] {
        UserDefaults.standard.stringArray(forKey: invitedFriendsKey) ?? []
    }

    static func saveInvitedFriends(_ friends: [String]) {
        UserDefaults.standard.set(friends, forKey: invitedFriendsKey)
    }

    private static let friendsKey = "blob.friendsList.v2"

    static func loadFriends() -> [FriendProfile] {
        guard let data = UserDefaults.standard.data(forKey: friendsKey),
              let decoded = try? JSONDecoder().decode([FriendProfile].self, from: data)
        else { return [] }
        return decoded
    }

    static func saveFriends(_ friends: [FriendProfile]) {
        if let data = try? JSONEncoder().encode(friends) {
            UserDefaults.standard.set(data, forKey: friendsKey)
        }
    }


    private static let legacySyncDoneKey = "blob.hasSyncedLegacyReports"

    static var hasSyncedLegacyReports: Bool {
        get { UserDefaults.standard.bool(forKey: legacySyncDoneKey) }
        set { UserDefaults.standard.set(newValue, forKey: legacySyncDoneKey) }
    }

    // One-time score resync after update — keyed by a version tag so it fires once per update
    private static let scoreResyncDoneKey = "blob.didResyncScoreOnUpdate.v1"
    private static let scoreRepairDoneKey = "blob.didRepairDuplicateScore.v1"
    // v4 also removes fabricated legacy awards and repairs cross-user report matching.
    private static let fraudScanRepairDoneKey = "blob.didRepairFraudScans.v4"

    static var didResyncScoreOnUpdate: Bool {
        get { UserDefaults.standard.bool(forKey: scoreResyncDoneKey) }
        set { UserDefaults.standard.set(newValue, forKey: scoreResyncDoneKey) }
    }

    static var didRepairDuplicateScore: Bool {
        get { UserDefaults.standard.bool(forKey: scoreRepairDoneKey) }
        set { UserDefaults.standard.set(newValue, forKey: scoreRepairDoneKey) }
    }

    static var didRepairFraudScans: Bool {
        get { UserDefaults.standard.bool(forKey: fraudScanRepairDoneKey) }
        set { UserDefaults.standard.set(newValue, forKey: fraudScanRepairDoneKey) }
    }

    static func clearAll() {
        UserDefaults.standard.removeObject(forKey: zonesKey)
        UserDefaults.standard.removeObject(forKey: reportsKey)
        UserDefaults.standard.removeObject(forKey: pointsKey)
        UserDefaults.standard.removeObject(forKey: highWaterMarkKey)
        UserDefaults.standard.removeObject(forKey: scoreRepairDoneKey)
        UserDefaults.standard.removeObject(forKey: fraudScanRepairDoneKey)
        UserDefaults.standard.removeObject(forKey: profileImageKey)
        UserDefaults.standard.removeObject(forKey: redeemedRewardsKey)
        UserDefaults.standard.removeObject(forKey: legacySyncDoneKey)
        UserDefaults.standard.removeObject(forKey: friendsKey)
        UserDefaults.standard.removeObject(forKey: "firstName")
    }
}

// MARK: - FriendProfile Model

struct FriendProfile: Identifiable, Codable, Hashable {
    var id: String { username.lowercased() }
    let username: String
    var addedDate: Date
    var lastKnownLat: Double?
    var lastKnownLon: Double?
    var lastActive: Date?
}

// MARK: - Dataset Manager (Salvare poze pentru antrenare ML & Export)

enum DatasetManager {
    private static var datasetDirectory: URL {
        let paths = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)
        let dir = paths[0].appendingPathComponent("dataset_images", isDirectory: true)
        if !FileManager.default.fileExists(atPath: dir.path) {
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        return dir
    }

    /// Salvează o imagine capturată pe disk în directorul dataset_images.
    /// Imaginea este redimensionată la max 1024px și comprimată la 0.75
    /// pentru a rămâne sub limita practică de ~1 MB a CloudKit Public DB Assets.
    static func saveImage(_ image: UIImage, id: UUID) -> (fileName: String, fileURL: URL)? {
        let resized = image.resizedForCloudKit(maxDimension: 1024)
        guard let data = resized.jpegData(compressionQuality: 0.75) else { return nil }
        let fileName = "\(id.uuidString).jpg"
        let fileURL = datasetDirectory.appendingPathComponent(fileName)
        do {
            try data.write(to: fileURL)
            print("📸 Imagine salvată: \(fileName) — \(data.count / 1024) KB")
            return (fileName, fileURL)
        } catch {
            print("⚠️ Nu s-a putut salva imaginea dataset: \(error)")
            return nil
        }
    }

    /// Returnează URL-ul local al unei imagini din dataset
    static func urlForImage(fileName: String) -> URL {
        datasetDirectory.appendingPathComponent(fileName)
    }

    /// Încarcă un UIImage pe baza numelui de fișier
    static func loadImage(fileName: String) -> UIImage? {
        let url = urlForImage(fileName: fileName)
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return UIImage(contentsOfFile: url.path)
    }

    /// Șterge o imagine dacă raportul este eliminat
    static func deleteImage(fileName: String) {
        let url = urlForImage(fileName: fileName)
        try? FileManager.default.removeItem(at: url)
    }

    /// Generează un folder sau pachet de export cu toate imaginile și fișierul de adnotări (dataset.json)
    static func prepareExportPackage(reports: [EnvReport]) -> URL? {
        let exportDir = FileManager.default.temporaryDirectory.appendingPathComponent("blob_dataset_\(Int(Date().timeIntervalSince1970))", isDirectory: true)
        try? FileManager.default.createDirectory(at: exportDir, withIntermediateDirectories: true)

        let imagesSubdir = exportDir.appendingPathComponent("images", isDirectory: true)
        try? FileManager.default.createDirectory(at: imagesSubdir, withIntermediateDirectories: true)

        var annotations: [[String: Any]] = []

        for report in reports {
            var itemDict: [String: Any] = [
                "id": report.id.uuidString,
                "timestamp": ISO8601DateFormatter().string(from: report.timeStamp),
                "latitude": report.latitude,
                "longitude": report.longitude,
                "pollutionScore": report.pollutionScore,
                "detectionResult": report.detectionResult,
                "username": report.username
            ]

            if let fileName = report.imageFileName {
                let srcURL = urlForImage(fileName: fileName)
                let dstURL = imagesSubdir.appendingPathComponent(fileName)
                if FileManager.default.fileExists(atPath: srcURL.path) {
                    try? FileManager.default.copyItem(at: srcURL, to: dstURL)
                    itemDict["image"] = "images/\(fileName)"
                }
            }

            if let detected = report.detectedItems {
                itemDict["annotations"] = detected.map { item -> [String: Any] in
                    [
                        "label": item.label,
                        "confidence": item.confidence,
                        "coordinates": [
                            "x": item.boundingBox.origin.x,
                            "y": item.boundingBox.origin.y,
                            "width": item.boundingBox.size.width,
                            "height": item.boundingBox.size.height
                        ]
                    ]
                }
            }

            annotations.append(itemDict)
        }

        let datasetInfo: [String: Any] = [
            "dataset_name": "Blob Environmental Real-World Dataset",
            "export_date": ISO8601DateFormatter().string(from: Date()),
            "total_samples": annotations.count,
            "samples": annotations
        ]

        if let jsonData = try? JSONSerialization.data(withJSONObject: datasetInfo, options: [.prettyPrinted]) {
            let jsonURL = exportDir.appendingPathComponent("dataset.json")
            try? jsonData.write(to: jsonURL)
        }

        return exportDir
    }
}

// MARK: - UIImage CloudKit helpers

private extension UIImage {
    /// Redimensionează imaginea proporțional astfel încât latura cea mai lungă
    /// să nu depășească `maxDimension` pixeli. Dacă imaginea e deja mai mică, o returnează nemodificată.
    /// Necesar pentru a ține pozele sub ~1 MB înainte de upload ca CKAsset.
    func resizedForCloudKit(maxDimension: CGFloat = 1024) -> UIImage {
        let longest = max(size.width, size.height)
        guard longest > maxDimension else { return self }
        let scale = maxDimension / longest
        let newSize = CGSize(width: (size.width * scale).rounded(),
                             height: (size.height * scale).rounded())
        let renderer = UIGraphicsImageRenderer(size: newSize)
        return renderer.image { _ in
            draw(in: CGRect(origin: .zero, size: newSize))
        }
    }
}

// MARK: - App Model (Live local database)

@Observable
final class AppModel {

    var points: Int {
        didSet { LocalStore.savePoints(points) }
    }

    var firstName: String {
        didSet { UserDefaults.standard.set(firstName, forKey: "firstName") }
    }

    var username: String {
        didSet {
            let clean = username.sanitizedUsername
            if clean != username {
                username = clean
            } else {
                UserDefaults.standard.set(username, forKey: "username")
            }
        }
    }

    var profileImageData: Data? {
        didSet { LocalStore.saveProfileImageData(profileImageData) }
    }

    func reloadUser() {
        self.firstName = UserDefaults.standard.string(forKey: "firstName") ?? ""
        let rawUser = UserDefaults.standard.string(forKey: "username") ?? ""
        self.username = rawUser.sanitizedUsername
        self.friends = LocalStore.loadFriends()
        self.invitedFriends = LocalStore.loadInvitedFriends()
        self.incomingFriendRequests = []
        self.friendLocations = [:]
        self.isSharingLocation = UserDefaults.standard.bool(forKey: "blob.shareFriendLocation")
        self.sanitizeAndMigrateUsernameIfNeeded()
    }

    func sanitizeAndMigrateUsernameIfNeeded() {
        let current = self.username
        let clean = current.sanitizedUsername
        if current != clean || current.contains(" ") {
            print("🔄 Migrare automată username cu spații: '\(current)' -> '\(clean)'")
            self.username = clean
            UserDefaults.standard.set(clean, forKey: "username")
            if !clean.isEmpty {
                Task {
                    await CloudKitService.shared.registerUserIdentity(username: clean, displayName: self.firstName)
                }
            }
        }

        // Curățăm și lista locală de prieteni dacă vreunul conținea spații
        let currentFriends = self.friends
        var updatedFriends: [FriendProfile] = []
        var changed = false
        for f in currentFriends {
            let cleanF = f.username.sanitizedUsername
            if cleanF != f.username {
                updatedFriends.append(FriendProfile(username: cleanF, addedDate: f.addedDate))
                changed = true
            } else {
                updatedFriends.append(f)
            }
        }
        if changed {
            self.friends = updatedFriends
            LocalStore.saveFriends(updatedFriends)
        }
    }

    @MainActor
    func renameExistingUsername(to newUsernameRaw: String) async {
        let oldClean = self.username.sanitizedUsername
        let newClean = newUsernameRaw.sanitizedUsername
        guard !newClean.isEmpty, !newClean.isProhibitedUsername else { return }

        self.username = newClean
        UserDefaults.standard.set(newClean, forKey: "username")
        UserDefaults.standard.synchronize()

        let oldAlias = oldClean.safePublicUsername
        let updatedReports = self.reports.map { r -> EnvReport in
            let rClean = r.username.sanitizedUsername
            if rClean == oldClean || rClean == oldAlias {
                return EnvReport(
                    id: r.id,
                    latitude: r.latitude,
                    longitude: r.longitude,
                    pollutionScore: r.pollutionScore,
                    detectionResult: r.detectionResult,
                    timeStamp: r.timeStamp,
                    username: newClean,
                    pointsEarned: r.pointsEarned,
                    frequencyTitle: r.frequencyTitle,
                    frequencyDescription: r.frequencyDescription,
                    imageFileName: r.imageFileName,
                    detectedItems: r.detectedItems,
                    cloudRecordName: r.cloudRecordName
                )
            }
            return r
        }
        self.reports = updatedReports
        LocalStore.saveReports(updatedReports)

        let display = self.firstName.trimmingCharacters(in: .whitespacesAndNewlines)
        await CloudKitService.shared.renameProhibitedIdentity(
            oldUsername: oldClean,
            newUsername: newClean,
            displayName: display.isEmpty ? newClean : display,
            points: self.points
        )
    }

    var showOnboardingCallback: (() -> Void)?

    private(set) var scannedZones: [ScannedZone] = []
    private(set) var reports: [EnvReport] = []
    private(set) var redeemedRewards: [RedeemedReward] = []

    /// Numarul real de scanari din luna curenta (sau diferenta de scanari/puncte realizate)
    var monthlyDelta: Int {
        let calendar = Calendar.current
        let now = Date()
        guard let currentMonthStart = calendar.date(from: calendar.dateComponents([.year, .month], from: now)) else {
            return scannedZones.count
        }
        let thisMonthScans = scannedZones.filter { $0.date >= currentMonthStart }.count
        return thisMonthScans
    }

    var activeRedeemedRewards: [RedeemedReward] {
        redeemedRewards.filter { !$0.isUsed }
    }

    var usedRedeemedRewards: [RedeemedReward] {
        redeemedRewards.filter { $0.isUsed }
    }

    private(set) var cloudState: Eco.CloudState = .idle
    private(set) var isLoadingPublicMap: Bool = false
    private(set) var isLoadingPrivate: Bool = false
    private(set) var cloudErrorMessage: String? = nil
    private(set) var isLocalOnly: Bool = true
    private(set) var invitedFriends: [String] = []
    private(set) var friends: [FriendProfile] = []
    var incomingFriendRequests: [EphemeralFriendRequest] = []
    var newFriendRequestBanner: EphemeralFriendRequest? = nil
    private var seenFriendRequestIDs = Set<String>()
    private(set) var friendLocations: [String: (coordinate: CLLocationCoordinate2D, updatedAt: Date?)] = [:]
    var friendsErrorMessage: String?
    var isSharingLocation: Bool {
        didSet { UserDefaults.standard.set(isSharingLocation, forKey: "blob.shareFriendLocation") }
    }
    var activeFriendEmojis: [String: (emoji: String, timestamp: Date)] = [:]

    var ecoScore: Double {
        guard !scannedZones.isEmpty else { return 10 }
        let averagePollution = Double(scannedZones.map(\.pollutionScore).reduce(0, +)) / Double(scannedZones.count)
        return max(0, min(10, (100 - averagePollution) / 10))
    }

    var currentLocationEcoScore: (score: Double, nearbyReportsCount: Int, isClean: Bool) {
        guard let userLoc = LocationManager.shared.userLocation?.coordinate else {
            return (score: 10.0, nearbyReportsCount: 0, isClean: true)
        }
        let currentCLLoc = CLLocation(latitude: userLoc.latitude, longitude: userLoc.longitude)
        let nearby = reports.filter { report in
            let rLoc = CLLocation(latitude: report.latitude, longitude: report.longitude)
            return currentCLLoc.distance(from: rLoc) <= 500
        }
        if nearby.isEmpty {
            return (score: 10.0, nearbyReportsCount: 0, isClean: true)
        }
        let avgPollution = Double(nearby.map(\.pollutionScore).reduce(0, +)) / Double(nearby.count)
        let score = max(0.0, min(10.0, (100.0 - avgPollution) / 10.0))
        return (score: score, nearbyReportsCount: nearby.count, isClean: false)
    }

    @MainActor
    func syncReferralRewards() async {
        guard !username.isEmpty else { return }
        let friends = await CloudKitService.shared.fetchPendingReferrals(for: username)
        var credited = LocalStore.loadInvitedFriends()
        var newBonus = 0
        for friend in friends where !credited.contains(friend) {
            newBonus += 5
            credited.append(friend)
        }
        self.invitedFriends = credited
        if newBonus > 0 {
            LocalStore.saveInvitedFriends(credited)
            self.points += newBonus
            LocalStore.savePoints(self.points)
        }
    }

    init() {
        self.firstName = UserDefaults.standard.string(forKey: "firstName") ?? ""
        let rawUser = UserDefaults.standard.string(forKey: "username") ?? ""
        self.username = rawUser.sanitizedUsername
        self.points = LocalStore.loadPoints()
        self.profileImageData = LocalStore.loadProfileImageData()
        self.redeemedRewards = LocalStore.loadRedeemedRewards()
        self.invitedFriends = LocalStore.loadInvitedFriends()
        self.friends = LocalStore.loadFriends()
        self.isSharingLocation = UserDefaults.standard.bool(forKey: "blob.shareFriendLocation")
        self.sanitizeAndMigrateUsernameIfNeeded()

        // Clean out legacy sample demo reports if any exist in storage
        let rawReports = LocalStore.loadReports()
        let filteredReports = rawReports.filter { report in
            !(report.username == "ana" || report.username == "mihai" || report.username == "elena")
        }
        let rawZones = LocalStore.loadZones()
        let filteredZones = rawZones.filter { zone in
            !(zone.name == "Cișmigiu" || zone.name == "Calea Victoriei" || zone.name == "Piața Unirii" || zone.name == "Parcul Herăstrău")
        }

        self.reports = filteredReports
        self.scannedZones = filteredZones

        LocalStore.saveReports(filteredReports)
        LocalStore.saveZones(filteredZones)

        Task { await bootstrap() }
    }

    // MARK: - Score Recalculation & Duplicate Elimination

    /// Recalculează scorul eliminând DOAR punctele din scanările duplicate,
    /// fără să adauge nimic în plus la scorul inițial, și actualizează baza de date.
    @discardableResult
    func recalculateScore() -> (deletedCount: Int, deductedPoints: Int) {
        let myUsername = self.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        // 1. Identificare rapoarte duplicate (< 45s în același punct <= 15m, sau < 3s rapid)
        let sortedReports = self.reports.sorted { $0.timeStamp < $1.timeStamp }
        var validReports: [EnvReport] = []
        var duplicateReports: [EnvReport] = []

        for report in sortedReports {
            let loc = CLLocation(latitude: report.latitude, longitude: report.longitude)
            let reportUser = report.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

            let isDuplicate = validReports.contains { valid in
                guard valid.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == reportUser else {
                    return false
                }
                let validLoc = CLLocation(latitude: valid.latitude, longitude: valid.longitude)
                let distance = loc.distance(from: validLoc)
                let timeDiff = abs(report.timeStamp.timeIntervalSince(valid.timeStamp))
                return (distance <= 15.0 && timeDiff <= 45.0) || timeDiff <= 3.0
            }

            if isDuplicate {
                duplicateReports.append(report)
            } else {
                validReports.append(report)
            }
        }

        // 2. Identificare zone duplicate în scannedZones doar când sunt apropiate spațial
        // și temporal, sau corespund unui raport duplicat.
        let sortedZones = self.scannedZones.sorted { $0.date < $1.date }
        var validZones: [ScannedZone] = []
        var duplicateZones: [ScannedZone] = []
        var validZoneReports: [EnvReport] = []

        for zone in sortedZones {
            let matchedZoneReport = reports.first(where: {
                let reportUser = $0.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let belongsToUser = reportUser == myUsername || (reportUser == "eu" && (myUsername.isEmpty || myUsername == "eu"))
                return belongsToUser && abs($0.timeStamp.timeIntervalSince(zone.date)) <= 5.0 &&
                    $0.pollutionScore == zone.pollutionScore
            })
            let fraudDuplicate = duplicateReports.contains { dup in
                guard abs(dup.timeStamp.timeIntervalSince(zone.date)) <= 5.0,
                      dup.pollutionScore == zone.pollutionScore else { return false }
                guard let matchedZoneReport else { return true }
                return CLLocation(latitude: dup.latitude, longitude: dup.longitude)
                    .distance(from: CLLocation(latitude: matchedZoneReport.latitude, longitude: matchedZoneReport.longitude)) <= 70.0
            }
            let isRapidDuplicateZone = validZones.contains { valid in
                guard abs(zone.date.timeIntervalSince(valid.date)) <= 45.0 else { return false }
                let priorReport = validZoneReports.first(where: {
                    abs($0.timeStamp.timeIntervalSince(valid.date)) <= 5.0
                })
                guard let matchedZoneReport, let priorReport else { return false }
                return CLLocation(latitude: matchedZoneReport.latitude, longitude: matchedZoneReport.longitude)
                    .distance(from: CLLocation(latitude: priorReport.latitude, longitude: priorReport.longitude)) <= 70.0
            }

            if fraudDuplicate || isRapidDuplicateZone {
                duplicateZones.append(zone)
            } else {
                validZones.append(zone)
                if let matchedZoneReport { validZoneReports.append(matchedZoneReport) }
            }
        }

        // ScannedZone și EnvReport sunt două reprezentări ale aceleiași scanări;
        // eliminarea unei scanări frauduloase trebuie să scoată punctele doar o dată.
        let myDuplicateReports = duplicateReports.filter {
            let u = $0.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            return u == myUsername || (u == "eu" && (myUsername.isEmpty || myUsername == "eu"))
        }
        let zoneDuplicatePoints = duplicateZones.map(\.points).reduce(0, +)
        let reportDuplicatePoints = myDuplicateReports.reduce(0) { total, report in
            // Nu număra a doua oară punctele dacă zona locală corespunzătoare există.
            let hasZone = duplicateZones.contains {
                abs($0.date.timeIntervalSince(report.timeStamp)) <= 5.0 &&
                $0.pollutionScore == report.pollutionScore
            }
            return total + (hasZone ? 0 : report.pointsEarned)
        }
        let duplicatePoints = zoneDuplicatePoints + reportDuplicatePoints

        let totalDeletedScans = max(duplicateReports.count, duplicateZones.count)
        let hadDuplicateZones = !duplicateZones.isEmpty

        // 4. Actualizăm colecțiile locale dacă au fost găsite duplicate
        if !duplicateReports.isEmpty {
            self.reports = validReports
            LocalStore.saveReports(validReports)
        }
        if !duplicateZones.isEmpty {
            self.scannedZones = validZones
            LocalStore.saveZones(validZones)
        }

        // 5. Scorul este recalculat: se elimină DOAR punctele din scanările duplicate,
        // fără să se adauge nimic în plus la scorul inițial.
        if duplicatePoints > 0 || hadDuplicateZones {
            // Reconstruiește din punctele scanărilor rămase; nu scade din nou
            // aceeași penalizare la următoarea recalculare.
            let newScore: Int
            if !self.scannedZones.isEmpty {
                newScore = self.scannedZones.reduce(0) { $0 + max(0, $1.points) }
            } else {
                // Rapoartele pot exista fără înregistrări private ScannedZone;
                // în acest caz aplică deducerea o dată, după scoaterea raportelor duplicate.
                newScore = max(0, self.points - duplicatePoints)
            }
            self.points = newScore
            LocalStore.saveHighWaterMark(newScore)
            print("🎯 [Recalculare Scor] Eliminate \(totalDeletedScans) scanări duplicate. Scor recalculat din scanările păstrate: \(newScore) pct.")
        } else {
            // Asigurăm că high water mark este sincronizat cu scorul curent
            LocalStore.saveHighWaterMark(self.points)
        }

        // 6. Actualizare sigură în baza de date CloudKit
        let cloudNamesToDelete = duplicateReports.compactMap(\.cloudRecordName)
        let duplicateDates = duplicateZones.map(\.date)
        let currentPoints = self.points
        let currentUsername = self.username

        Task {
            if !cloudNamesToDelete.isEmpty {
                await CloudKitService.shared.deletePublicReports(recordNames: cloudNamesToDelete)
            }
            if !duplicateDates.isEmpty {
                await CloudKitService.shared.deletePrivateZones(matching: duplicateDates)
            }
            await CloudKitService.shared.saveUserScore(username: currentUsername, points: currentPoints)
        }

        return (totalDeletedScans, duplicatePoints)
    }

    // MARK: - Friends & Social Interaction

    func locationForFriend(_ friend: FriendProfile) -> CLLocationCoordinate2D? {
        if let lat = friend.lastKnownLat, let lon = friend.lastKnownLon {
            return CLLocationCoordinate2D(latitude: lat, longitude: lon)
        }
        let cleanName = friend.username.lowercased()
        if let latest = reports.first(where: { $0.username.lowercased() == cleanName }) {
            return CLLocationCoordinate2D(latitude: latest.latitude, longitude: latest.longitude)
        }
        return nil
    }

    func addFriend(username: String, coordinate: CLLocationCoordinate2D? = nil) {
        let clean = username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !clean.isEmpty && clean != self.username.lowercased() else { return }
        if !friends.contains(where: { $0.username.lowercased() == clean }) {
            let newFriend = FriendProfile(
                username: clean,
                addedDate: Date(),
                lastKnownLat: coordinate?.latitude,
                lastKnownLon: coordinate?.longitude,
                lastActive: Date()
            )
            friends.append(newFriend)
            LocalStore.saveFriends(friends)
        }
    }

    /// Deduplică înregistrările private vechi și reconstruiește scorul o singură dată
    /// din scanările păstrate, cu maximum o recompensă per serie rapidă din aceeași zonă.
    func repairLegacyFraudScans() {
        guard !LocalStore.didRepairFraudScans else { return }

        // Recover each scan's recorded award from its matching report. A zone without
        // a report has no verifiable award (zero-point scans intentionally have none).
        let myUsername = username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        var usedReportIDs = Set<UUID>()
        var reportByZoneID: [UUID: EnvReport] = [:]
        let normalizedZones = scannedZones.map { zone -> ScannedZone in
            let matchingReport = reports
                .filter {
                    let reportUser = $0.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                    let belongsToUser = reportUser == myUsername || (reportUser == "eu" && (myUsername.isEmpty || myUsername == "eu"))
                    return belongsToUser && !usedReportIDs.contains($0.id) &&
                        abs($0.timeStamp.timeIntervalSince(zone.date)) <= 5.0 &&
                        $0.pollutionScore == zone.pollutionScore
                }
                .min { abs($0.timeStamp.timeIntervalSince(zone.date)) < abs($1.timeStamp.timeIntervalSince(zone.date)) }
            if let matchingReport {
                usedReportIDs.insert(matchingReport.id)
                reportByZoneID[zone.id] = matchingReport
            }
            var normalized = zone
            normalized.points = max(0, min(matchingReport?.pointsEarned ?? 0, 26))
            return normalized
        }
        let ordered = normalizedZones.sorted { $0.date < $1.date }
        var retained: [ScannedZone] = []
        var removed: [ScannedZone] = []
        var retainedReports: [EnvReport] = []

        for zone in ordered {
            let report = reportByZoneID[zone.id]
            let repeated = retained.contains { previous in
                guard abs(zone.date.timeIntervalSince(previous.date)) <= 45.0 else { return false }
                let previousReport = retainedReports.first(where: {
                    abs($0.timeStamp.timeIntervalSince(previous.date)) <= 5.0
                })
                guard let report, let previousReport else { return false }
                let currentLocation = CLLocation(latitude: report.latitude, longitude: report.longitude)
                let previousLocation = CLLocation(latitude: previousReport.latitude, longitude: previousReport.longitude)
                return currentLocation.distance(from: previousLocation) <= 70.0
            }
            if repeated {
                removed.append(zone)
            } else {
                retained.append(zone)
                if let report { retainedReports.append(report) }
            }
        }

        let correctedPoints = retained.reduce(0) { $0 + max(0, $1.points) }
        let awardsChanged = normalizedZones.contains { zone in
            scannedZones.first(where: { $0.id == zone.id })?.points != zone.points
        }

        if !removed.isEmpty || awardsChanged {
            let remainingPoints = correctedPoints
            scannedZones = retained
            points = remainingPoints
            LocalStore.saveZones(retained)
            LocalStore.saveHighWaterMark(remainingPoints)
            let removedDates = removed.map(\.date)
            let username = self.username
            Task {
                await CloudKitService.shared.deletePrivateZones(matching: removedDates)
                await CloudKitService.shared.saveUserScore(username: username, points: remainingPoints)
            }
            print("✅ Reparare scanări vechi: păstrate \(retained.count), eliminate \(removed.count), scor \(remainingPoints) pct.")
        } else if points == 0 {
            // Scorul vechi putea ajunge la zero chiar dacă istoricul nu mai conține duplicate.
            let restoredPoints = retained.reduce(0) { $0 + max(0, $1.points) }
            if restoredPoints > 0 {
                points = restoredPoints
                LocalStore.saveHighWaterMark(restoredPoints)
                let username = self.username
                Task { await CloudKitService.shared.saveUserScore(username: username, points: restoredPoints) }
            }
        }

    }

    func removeFriend(username: String) {
        let clean = username.sanitizedUsername
        friends.removeAll { $0.username.sanitizedUsername == clean }
        LocalStore.saveFriends(friends)
    }

    func sendFriendRequest(to targetUser: String) async -> Bool {
        let target = targetUser.sanitizedUsername
        guard !self.username.isEmpty, !target.isEmpty, target != username.sanitizedUsername,
              !friends.contains(where: { $0.username.sanitizedUsername == target }) else {
            friendsErrorMessage = "Verifică numele de utilizator și lista de prieteni."
            return false
        }
        do {
            await CloudKitService.shared.checkAccountStatus()
            try await CloudKitService.shared.sendFriendRequest(
                fromUser: self.username,
                toUser: target
            )
            friendsErrorMessage = nil
            return true
        } catch let error as LocalizedError {
            friendsErrorMessage = error.errorDescription ?? error.localizedDescription
            return false
        } catch {
            friendsErrorMessage = error.localizedDescription
            return false
        }
    }

    func checkIncomingFriendRequests() async {
        guard !self.username.isEmpty else { return }
        await CloudKitService.shared.checkAccountStatus()
        let requests = await CloudKitService.shared.fetchIncomingFriendRequests(for: self.username)
        let known = Set(friends.map { $0.username.sanitizedUsername })
        let filtered = requests.filter {
            $0.fromUser.sanitizedUsername != username.sanitizedUsername && !known.contains($0.fromUser.sanitizedUsername)
        }

        // Detectăm cereri noi pentru notificare imediată
        for req in filtered {
            if !seenFriendRequestIDs.contains(req.id) {
                seenFriendRequestIDs.insert(req.id)
                withAnimation(.spring(response: 0.45, dampingFraction: 0.75)) {
                    self.newFriendRequestBanner = req
                }
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                AudioServicesPlaySystemSound(1007)
                NotificationManager.shared.sendFriendRequestNotification(fromUser: req.fromUser)
            }
        }
        self.incomingFriendRequests = filtered
    }

    func respondToFriendRequest(_ request: EphemeralFriendRequest, accept: Bool) async {
        let cleanFromUser = request.fromUser.sanitizedUsername
        if accept {
            do {
                try await CloudKitService.shared.saveFriendConnection(between: username, and: cleanFromUser)
                addFriend(username: cleanFromUser)
                friendsErrorMessage = nil
            } catch {
                print("⚠️ Notă salvare CloudKit prietenie: \(error.localizedDescription)")
                // Acceptăm prietenul pe plan local chiar dacă serverul încă nu are schema propagată
                addFriend(username: cleanFromUser)
                friendsErrorMessage = nil
            }
        }
        await CloudKitService.shared.deleteEphemeralRecord(recordName: request.id)
        self.incomingFriendRequests.removeAll { $0.id == request.id }
        if self.newFriendRequestBanner?.id == request.id {
            withAnimation {
                self.newFriendRequestBanner = nil
            }
        }
    }

    func refreshFriendData() async {
        guard !username.isEmpty else { return }
        await CloudKitService.shared.checkAccountStatus()
        let cloudFriends = await CloudKitService.shared.fetchFriendUsernames(for: username)
        for name in cloudFriends { addFriend(username: name) }
        await checkIncomingFriendRequests()
        friendLocations = await CloudKitService.shared.fetchFriendLocations(usernames: friends.map(\.username))
        if isSharingLocation, let coordinate = LocationManager.shared.userLocation?.coordinate {
            do { try await CloudKitService.shared.publishFriendLocation(username: username, coordinate: coordinate) }
            catch { friendsErrorMessage = error.localizedDescription }
        }
    }

    func setLocationSharing(_ enabled: Bool) async {
        if enabled {
            LocationManager.shared.requestPermission()
            for _ in 0..<10 where LocationManager.shared.userLocation == nil {
                try? await Task.sleep(for: .milliseconds(300))
            }
            guard let location = LocationManager.shared.userLocation,
                  Date().timeIntervalSince(location.timestamp) < 120,
                  location.horizontalAccuracy >= 0 else {
                friendsErrorMessage = "Activează accesul la locație și încearcă din nou."
                isSharingLocation = false
                return
            }
            do {
                await CloudKitService.shared.checkAccountStatus()
                try await CloudKitService.shared.publishFriendLocation(username: username, coordinate: location.coordinate)
                isSharingLocation = true
                friendsErrorMessage = nil
            } catch {
                friendsErrorMessage = error.localizedDescription
                isSharingLocation = false
            }
        } else {
            isSharingLocation = false
            do { try await CloudKitService.shared.publishFriendLocation(username: username, coordinate: nil) }
            catch { friendsErrorMessage = error.localizedDescription }
            friendLocations.removeAll()
        }
    }

    func addNearbyFriend(username friendUsername: String) async -> Bool {
        let clean = friendUsername.sanitizedUsername
        guard !clean.isEmpty, clean != username.sanitizedUsername else { return false }
        guard !friends.contains(where: { $0.username.sanitizedUsername == clean }) else { return true }
        await CloudKitService.shared.checkAccountStatus()
        do {
            try await CloudKitService.shared.saveFriendConnection(between: username, and: clean)
            addFriend(username: clean)
            friendsErrorMessage = nil
            return true
        } catch {
            print("⚠️ Notă CloudKit adăugare prieten apropiat: \(error.localizedDescription)")
            addFriend(username: clean)
            friendsErrorMessage = nil
            return true
        }
    }

    func sendEmoji(to friendUser: String, emoji: String) async {
        guard !self.username.isEmpty else { return }
        triggerEmojiAnimation(for: friendUser, emoji: emoji)
        try? await CloudKitService.shared.sendEphemeralEmoji(fromUser: self.username, toUser: friendUser, emoji: emoji)
    }

    func checkIncomingEmojis() async {
        guard !self.username.isEmpty else { return }
        let incoming = await CloudKitService.shared.fetchAndConsumeIncomingEmojis(for: self.username)
        for item in incoming {
            triggerEmojiAnimation(for: item.fromUser, emoji: item.emoji)
        }
    }

    func triggerEmojiAnimation(for user: String, emoji: String) {
        let cleanUser = user.lowercased()
        self.activeFriendEmojis[cleanUser] = (emoji: emoji, timestamp: Date())
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 3_500_000_000)
            if let current = self.activeFriendEmojis[cleanUser], abs(current.timestamp.timeIntervalSinceNow) >= 3.0 {
                self.activeFriendEmojis.removeValue(forKey: cleanUser)
            }
        }
    }

    // MARK: - Bootstrap

    @MainActor
    private func bootstrap() async {
        isLoadingPublicMap = true
        isLoadingPrivate = true
        cloudState = .syncing

        // Inițializăm starea din stocarea locală mai întâi
        let zones = LocalStore.loadZones()
        let reportsLocal = LocalStore.loadReports()
        self.scannedZones = zones
        self.reports = reportsLocal

        // Verificăm dacă serviciul CloudKit este disponibil
        await CloudKitService.shared.checkAccountStatus()
        let status = CloudKitService.shared.iCloudStatus
        self.isLocalOnly = CloudKitService.shared.isLocalOnly

        if status == .available {
            if !username.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                await CloudKitService.shared.registerUserIdentity(username: username, displayName: firstName)
            }
            do {
                // Recover a positive cloud score if an earlier patch persisted zero locally.
                if let cloudProfile = try? await CloudKitService.shared.fetchPrivateProfile(),
                   points == 0,
                   cloudProfile.points > 0 {
                    points = cloudProfile.points
                    LocalStore.saveHighWaterMark(cloudProfile.points)
                }

                // Sincronizăm rapoartele comunitare din CloudKit
                let remoteReports = try await CloudKitService.shared.fetchPublicReports()
                
                // 1. Sincronizăm o singură dată rapoartele vechi locale create în timpul erorilor CloudKit
                if !LocalStore.hasSyncedLegacyReports {
                    var allReportsUploadedSuccessfully = true

                    for localReport in self.reports {
                        let alreadyInCloud = remoteReports.contains { remote in
                            remote.id == localReport.id ||
                            (remote.latitude == localReport.latitude &&
                             remote.longitude == localReport.longitude &&
                             abs(remote.timeStamp.timeIntervalSince(localReport.timeStamp)) < 2.0)
                        }
                        if !alreadyInCloud {
                            do {
                                let saved = try await CloudKitService.shared.savePublicReport(localReport)
                                if saved != nil {
                                    print("☁️ Raport local vechi sincronizat cu succes în CloudKit: \(localReport.username)")
                                } else {
                                    allReportsUploadedSuccessfully = false
                                }
                            } catch {
                                allReportsUploadedSuccessfully = false
                                print("⚠️ Nu s-a putut sincroniza raportul local în CloudKit: \(error)")
                            }
                        }
                    }

                    // Sincronizăm zonele locale ce nu se găsesc încă în contul privat CloudKit
                    let remoteZones = try await CloudKitService.shared.fetchPrivateZones()
                    for localZone in self.scannedZones {
                        let alreadyInCloud = remoteZones.contains { remote in
                            remote.name == localZone.name && abs(remote.date.timeIntervalSince(localZone.date)) < 2.0
                        }
                        if !alreadyInCloud {
                            do {
                                try await CloudKitService.shared.savePrivateZone(localZone)
                                print("☁️ Zonă privată locală veche sincronizată în CloudKit: \(localZone.name)")
                            } catch {
                                allReportsUploadedSuccessfully = false
                                print("⚠️ Nu s-a putut sincroniza zona privată în CloudKit: \(error)")
                            }
                        }
                    }

                    if allReportsUploadedSuccessfully {
                        LocalStore.hasSyncedLegacyReports = true
                        print("☁️ Sincronizarea inițială a rapoartelor vechi a fost finalizată și marcată definitiv.")
                    }
                }

                // 2. Îmbinăm rapoartele din CloudKit cu cele locale
                if !remoteReports.isEmpty {
                    var combined = self.reports
                    for r in remoteReports {
                        if !combined.contains(where: { $0.id == r.id || ($0.latitude == r.latitude && $0.longitude == r.longitude && abs($0.timeStamp.timeIntervalSince(r.timeStamp)) < 2.0) }) {
                            combined.append(r)
                        }
                    }
                    combined.sort { $0.timeStamp > $1.timeStamp }
                    self.reports = combined
                    LocalStore.saveReports(combined)
                }

                // Sincronizăm zonele scanate personale
                let remoteZones = try await CloudKitService.shared.fetchPrivateZones()

                if !remoteZones.isEmpty {
                    var combinedZones = self.scannedZones
                    for z in remoteZones {
                        if !combinedZones.contains(where: { $0.name == z.name && abs($0.date.timeIntervalSince(z.date)) < 2.0 }) {
                            combinedZones.append(z)
                        }
                    }
                    combinedZones.sort { $0.date > $1.date }
                    self.scannedZones = combinedZones
                    LocalStore.saveZones(combinedZones)
                }

                // Repară duplicatele legacy din dataset-ul complet înaintea recalculării normale.
                self.repairLegacyFraudScans()
                LocalStore.didRepairFraudScans = true

                cloudState = .synced
            } catch {
                print("Eroare la sincronizarea CloudKit inițială: \(error)")
                cloudState = .offline
            }
        } else {
            cloudState = .offline
        }

        if status != .available {
            // Offline: așteaptă primul bootstrap cu CloudKit disponibil pentru conturile
            // cu scor zero, deoarece istoricul privat poate conține scanările necesare.
            if points > 0 || LocalStore.didRepairFraudScans {
                self.repairLegacyFraudScans()
            }
        }

        // One-time cloud refresh after app update (runs once per version bump)
        if !LocalStore.didResyncScoreOnUpdate {
            if status == .available {
                Task {
                    await self.refreshPublicMap()
                }
            }
            LocalStore.didResyncScoreOnUpdate = true
            print("✅ One-time score resync after update completed.")
        }

        await refreshFriendData()
        await checkIncomingEmojis()
        await syncReferralRewards()
        await CloudKitService.shared.subscribeToFriendRequests(for: self.username)
        isLoadingPublicMap = false
        isLoadingPrivate = false
    }

    // MARK: - Location Frequency & Reward Calculation

    struct ScanReward {
        let points: Int
        let title: String
        let description: String
    }

    func calculateScanReward(
        at coordinate: CLLocationCoordinate2D,
        itemCount: Int = 1,
        items: [MLAnalysisResult.DetectedItem] = []
    ) -> ScanReward {
        let currentLoc = CLLocation(latitude: coordinate.latitude, longitude: coordinate.longitude)
        let en = UserDefaults.standard.string(forKey: "appLanguage") == "en"

        // Scans within 300 meters
        let nearbyReports = reports.filter { report in
            let scanLoc = CLLocation(latitude: report.latitude, longitude: report.longitude)
            return currentLoc.distance(from: scanLoc) <= 300.0
        }

        let nearbyCount = nearbyReports.count
        let recentNearbyCount = nearbyReports.filter {
            abs($0.timeStamp.timeIntervalSinceNow) < 86400
        }.count

        // 1. Calcul punctaj de bază în funcție de cantitatea și prioritatea deșeurilor
        // Cerință: la cantități mici (1-2) să fie sub 5 puncte (1 - 4 pct)
        let count = max(1, itemCount)
        var basePoints = 0
        var bonusNote = ""

        let hasHazardous = items.contains { item in
            let l = item.label.lowercased()
            return l.contains("battery") || l.contains("broken glass") || l.contains("chemical") || l.contains("aerosol")
        }
        let hasPersistentPlastic = items.contains { item in
            let l = item.label.lowercased()
            return l.contains("bottle") || l.contains("bag") || l.contains("styrofoam") || l.contains("can")
        }

        switch count {
        case 1:
            if hasHazardous {
                basePoints = 4
                bonusNote = en ? "Hazardous item noted" : "Deșeu periculos notat"
            } else if hasPersistentPlastic {
                basePoints = 3
                bonusNote = en ? "Recyclable item noted" : "Deșeu reciclabil notat"
            } else {
                basePoints = 2
                bonusNote = en ? "Single litter item" : "Deșeu individual mic"
            }
        case 2:
            if hasHazardous {
                basePoints = 4
                bonusNote = en ? "Priority items noted" : "Deșeuri prioritare notate"
            } else {
                basePoints = 3
                bonusNote = en ? "Small litter cluster" : "Grup mic de deșeuri"
            }
        case 3...5:
            basePoints = hasHazardous ? 8 : 6
            bonusNote = en ? "Moderate waste cluster" : "Grup moderat de deșeuri"
        case 6...10:
            basePoints = hasHazardous ? 14 : 11
            bonusNote = en ? "Significant litter zone" : "Zonă cu acumulare de deșeuri"
        default:
            basePoints = hasHazardous ? 22 : 18
            bonusNote = en ? "Major waste deposit" : "Depozit masiv de deșeuri"
        }

        // 2. Scanare repetată a aceleiași zone / sticle (se aplică tot timpul):
        // Nu se acordă puncte dacă zona respectivă a fost deja raportată anterior.
        var finalPoints = basePoints
        var areaTitle = ""
        var areaDescription = ""

        // Verificăm dacă există deja o scanare în acest loc exact / apropiat (sub 70 metri)
        let sameSpotReports = reports.filter { report in
            let scanLoc = CLLocation(latitude: report.latitude, longitude: report.longitude)
            return currentLoc.distance(from: scanLoc) <= 70.0
        }

        // Dacă locul sau obiectul a fost deja raportat anterior, punctajul este STRICT 0!
        if !sameSpotReports.isEmpty {
            let zeroTitle = en ? "Area already reported" : "Zonă deja raportată"
            let zeroDesc = en
                ? "0 pts: Please scan another area, because this area has already been reported."
                : "0 pct: Te rugăm să scanezi o altă zonă, deoarece această zonă a fost deja raportată anterior."
            return ScanReward(
                points: 0,
                title: zeroTitle,
                description: zeroDesc
            )
        }

        // Dacă în zona de 250m există deja 4 sau mai multe scanări, zona e considerată complet acoperită
        if nearbyCount >= 4 {
            let zeroTitle = en ? "Area already reported" : "Zonă deja raportată"
            let zeroDesc = en
                ? "0 pts: Please scan another area, because this area has already been reported."
                : "0 pct: Te rugăm să scanezi o altă zonă, deoarece această zonă a fost deja raportată anterior."
            return ScanReward(
                points: 0,
                title: zeroTitle,
                description: zeroDesc
            )
        }

        if nearbyCount == 0 {
            let explorationBonus = (count <= 2) ? 1 : 4
            finalPoints = basePoints + explorationBonus
            areaTitle = en ? "New area discovered!" : "Zonă nouă descoperită!"
            areaDescription = en
                ? "+\(finalPoints) pts: \(bonusNote) in a newly documented area."
                : "+\(finalPoints) pct: \(bonusNote) într-o zonă complet nouă."
        } else if recentNearbyCount >= 3 || nearbyCount >= 7 {
            finalPoints = max(1, basePoints - 1)
            areaTitle = en ? "Frequently scanned location" : "Locație scanată foarte des"
            areaDescription = en
                ? "+\(finalPoints) pts: \(bonusNote). Repeated scans yield fewer points."
                : "+\(finalPoints) pct: \(bonusNote). Scanările repetate aici aduc mai puține puncte."
        } else if recentNearbyCount >= 1 || nearbyCount >= 4 {
            finalPoints = max(2, basePoints)
            areaTitle = en ? "Frequent area" : "Zonă frecventă"
            areaDescription = en
                ? "+\(finalPoints) pts: \(bonusNote). Explore new spots for higher multipliers!"
                : "+\(finalPoints) pct: \(bonusNote). Explorează locuri noi pentru multiplicatori mai mari!"
        } else {
            areaTitle = en ? "Monitored area" : "Zonă monitorizată"
            areaDescription = en
                ? "+\(finalPoints) pts: \(bonusNote). Periodic monitoring documented."
                : "+\(finalPoints) pct: \(bonusNote). Monitorizare periodică înregistrată."
        }

        // Asigurăm că pentru 1-2 bucăți rămâne strict sub 5 puncte
        if count <= 2 {
            finalPoints = min(4, max(1, finalPoints))
        }

        return ScanReward(
            points: finalPoints,
            title: areaTitle,
            description: areaDescription
        )
    }

    // MARK: - Record a new scan (Real-time local persist)

    @discardableResult
    func recordScan(
        pollution: Int,
        detectionResult: String,
        at coordinate: CLLocationCoordinate2D,
        detectedItemCount: Int = 1,
        detectedItems: [MLAnalysisResult.DetectedItem] = [],
        capturedImage: UIImage? = nil
    ) -> EnvReport {
        let reward = calculateScanReward(at: coordinate, itemCount: detectedItemCount, items: detectedItems)

        // Dacă scanarea este detectată drept spam (zonă deja raportată → 0 puncte),
        // NU se salvează imaginea pe disc și NU se trimite nimic în CloudKit.
        // Raportul nu este adăugat în lista publică de pe hartă pentru a nu crea pini extra.
        let isSpamScan = (reward.points == 0)

        let reportId = UUID()
        var savedFileName: String? = nil
        var savedFileURL: URL? = nil

        // Salvează întotdeauna imaginea capturată pe disc pentru dataset și CloudKit
        if let image = capturedImage {
            if let saved = DatasetManager.saveImage(image, id: reportId) {
                savedFileName = saved.fileName
                savedFileURL = saved.fileURL
            }
        }

        let report = EnvReport(
            id: reportId,
            latitude: coordinate.latitude,
            longitude: coordinate.longitude,
            pollutionScore: pollution,
            detectionResult: detectionResult,
            timeStamp: .now,
            username: username.isEmpty ? "eu" : username.safePublicUsername,
            pointsEarned: reward.points,
            frequencyTitle: reward.title,
            frequencyDescription: reward.description,
            imageFileName: savedFileName,
            detectedItems: detectedItems
        )
        let zoneName = "Scan #\(scannedZones.count + 1)"
        let zone = ScannedZone(name: zoneName, pollutionScore: pollution, date: .now, points: reward.points)

        // Rapoartele spam (0 pct) nu sunt inserate în lista reports (nu apar ca pini pe hartă)
        if !isSpamScan {
            reports.insert(report, at: 0)
        }
        scannedZones.insert(zone, at: 0)
        points += reward.points

        if !isSpamScan {
            LocalStore.saveReports(reports)
        }
        LocalStore.saveZones(scannedZones)
        LocalStore.savePoints(points)

        // Trimite notificare locală dacă utilizatorul a activat notificările
        NotificationManager.shared.sendScanSuccessNotification(zoneName: zoneName, points: reward.points)

        // Upload CloudKit: Salvează raportul ecologic și poza ca CKAsset
        Task { @MainActor in
            cloudState = .syncing
            do {
                await CloudKitService.shared.checkAccountStatus()
                // Salvăm public raportul ecologic împreună cu poza ca CKAsset
                let saved = try await CloudKitService.shared.savePublicReport(report, imageURL: savedFileURL)
                if saved != nil {
                    print("📸 Raport și imagine scanată încărcate cu succes în CloudKit!")
                }
                // Salvăm privat zona în profilul utilizatorului
                try await CloudKitService.shared.savePrivateZone(zone)
                cloudState = .synced
            } catch {
                print("⚠️ Eroare la salvarea raportului/imaginii în CloudKit: \(error.localizedDescription)")
                cloudState = .offline
            }
        }

        return report
    }

    // MARK: - Sign out

    func signOut() {
        let formerUsername = username
        Task {
            await CloudKitService.shared.checkAccountStatus()
            try? await CloudKitService.shared.publishFriendLocation(username: formerUsername, coordinate: nil)
        }
        isSharingLocation = false
        firstName = ""
        username = ""
        scannedZones = []
        reports = []
        redeemedRewards = []
        points = 0
        profileImageData = nil
        LocalStore.clearAll()
        cloudState = .idle
        cloudErrorMessage = nil
        friends = []
        incomingFriendRequests = []
        friendLocations = [:]

        UserDefaults.standard.removeObject(forKey: "firstName")
        UserDefaults.standard.removeObject(forKey: "username")
        UserDefaults.standard.set(false, forKey: "didFinishOnboarding")
        NSUbiquitousKeyValueStore.default.removeObject(forKey: "blob_username")
        NSUbiquitousKeyValueStore.default.removeObject(forKey: "blob_displayName")
        NSUbiquitousKeyValueStore.default.synchronize()
        showOnboardingCallback?()
    }

    /// Șterge permanent contul: date locale + înregistrările din CloudKit privat.
    func deleteAccount() {
        let formerUsername = username
        Task {
            await CloudKitService.shared.checkAccountStatus()
            try? await CloudKitService.shared.publishFriendLocation(username: formerUsername, coordinate: nil)
            await CloudKitService.shared.deletePrivateUserData()
        }
        isSharingLocation = false
        // 1. Șterge date locale
        firstName = ""
        username = ""
        scannedZones = []
        reports = []
        redeemedRewards = []
        points = 0
        profileImageData = nil
        LocalStore.clearAll()
        cloudState = .idle
        cloudErrorMessage = nil
        friends = []
        incomingFriendRequests = []
        friendLocations = [:]

        // Curăță toate cheile UserDefaults cunoscute
        let keys = ["firstName", "username",
                    "ck_cached_reports", "ck_cached_zones",
                    "didFinishOnboarding"]
        keys.forEach { UserDefaults.standard.removeObject(forKey: $0) }
        NSUbiquitousKeyValueStore.default.removeObject(forKey: "blob_username")
        NSUbiquitousKeyValueStore.default.removeObject(forKey: "blob_displayName")
        NSUbiquitousKeyValueStore.default.synchronize()

        showOnboardingCallback?()
    }

    // MARK: - Rewards Redemption

    @discardableResult
    func redeemReward(_ reward: RewardItem) -> RedeemedReward? {
        guard points >= reward.pointsCost else { return nil }

        points -= reward.pointsCost
        LocalStore.savePoints(points)

        let prefix: String
        switch reward.category {
        case .eco: prefix = "ECO"
        case .vouchers: prefix = "VCH"
        case .partners: prefix = "PRT"
        case .donations: prefix = "DON"
        case .all: prefix = "REW"
        }
        let randomSuffix = String(format: "%04d", Int.random(in: 1000...9999))
        let code = "BLOB-\(prefix)-\(randomSuffix)"

        let redeemed = RedeemedReward(
            rewardTitle: reward.title,
            partner: reward.partner,
            pointsCost: reward.pointsCost,
            voucherCode: code,
            redeemedDate: .now,
            isUsed: false,
            icon: reward.icon,
            categoryRaw: reward.category.rawValue,
            valueLabel: reward.valueLabel
        )

        redeemedRewards.insert(redeemed, at: 0)
        LocalStore.saveRedeemedRewards(redeemedRewards)

        Eco.Haptics.stopRampingWithFinish()
        return redeemed
    }

    func markRewardAsUsed(id: UUID) {
        if let idx = redeemedRewards.firstIndex(where: { $0.id == id }) {
            redeemedRewards[idx].isUsed = true
            LocalStore.saveRedeemedRewards(redeemedRewards)
            Eco.Haptics.tap(.medium)
        }
    }

    func toggleSaveToWallet(id: UUID) {
        if let idx = redeemedRewards.firstIndex(where: { $0.id == id }) {
            redeemedRewards[idx].isSavedToWallet.toggle()
            LocalStore.saveRedeemedRewards(redeemedRewards)
            if redeemedRewards[idx].isSavedToWallet {
                Eco.Haptics.playPaymentSuccessFeedback()
            } else {
                Eco.Haptics.tap(.medium)
            }
        }
    }

    // MARK: - Refresh

    func refreshPublicMap() async {
        isLoadingPublicMap = true
        cloudState = .syncing

        await CloudKitService.shared.checkAccountStatus()
        if CloudKitService.shared.iCloudStatus == .available {
            do {
                let remoteReports = try await CloudKitService.shared.fetchPublicReports()
                var combined = LocalStore.loadReports()
                for r in remoteReports {
                    if !combined.contains(where: { $0.id == r.id || ($0.latitude == r.latitude && $0.longitude == r.longitude && abs($0.timeStamp.timeIntervalSince(r.timeStamp)) < 2.0) }) {
                        combined.append(r)
                    }
                }
                combined.sort { $0.timeStamp > $1.timeStamp }
                self.reports = combined
                LocalStore.saveReports(combined)
                cloudState = .synced
            } catch {
                print("Eroare la refresh-ul hărții CloudKit: \(error)")
                self.reports = LocalStore.loadReports()
                cloudState = .offline
            }
        } else {
            self.reports = LocalStore.loadReports()
            cloudState = .offline
        }

        await syncReferralRewards()
        isLoadingPublicMap = false
    }

    func clearCloudError() {
        cloudErrorMessage = nil
    }

    func deleteZones(withIDs ids: [UUID]) {
        scannedZones.removeAll { ids.contains($0.id) }
        LocalStore.saveZones(scannedZones)
    }
}

// MARK: - Reusable Pieces

struct StatusPill: View {
    let systemImage: String
    let text: String
    let tint: Color

    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: systemImage)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(tint)

            Text(text)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.primary)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 7)
        .background(Color(uiColor: .secondarySystemFill), in: Capsule())
    }
}

struct ActivityRow: View {
    let icon: String
    let title: String
    let value: String
    var valueColor: Color = .secondary
    var isLoading: Bool = false

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(.green)
                .symbolRenderingMode(.hierarchical)
                .frame(width: 36, height: 36)
                .accessibilityHidden(true)
                .background(
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .fill(Color.green.opacity(0.10))
                )

            Text(title)
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.primary)

            Spacer(minLength: 8)

            if isLoading {
                ProgressView()
                    .controlSize(.mini)
            } else if !value.isEmpty {
                Text(value)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(valueColor)
                    .monospacedDigit()
                    .contentTransition(.numericText())
            }

            Image(systemName: "chevron.right")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(.tertiary)
                .accessibilityHidden(true)
        }
        .padding(.horizontal, Eco.Spacing.l)
        .padding(.vertical, 13)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

struct CloudErrorBanner: View {
    let message: String
    var onDismiss: () -> Void = {}
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "exclamationmark.icloud.fill")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(.orange)
                .symbolRenderingMode(.hierarchical)

            Text(message)
                .font(.caption.weight(.medium))
                .foregroundStyle(.primary)
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)

            Spacer(minLength: 4)

            Button(role: .cancel) {
                onDismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 11, weight: .bold))
                    .frame(width: 24, height: 24)
            }
            .buttonStyle(.plain)
            .background(
                Circle().fill(Color.secondary.opacity(0.12))
            )
            .clipShape(Circle())
            .accessibilityLabel(isEnglish ? "Close" : "Închide")
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .ecoGlassCard(cornerRadius: 16, tint: .orange.opacity(0.1))
        .padding(.horizontal, Eco.Spacing.xl)
        .transition(.move(edge: .top).combined(with: .opacity))
    }
}

// MARK: - Home

struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.requestReview) private var requestReview
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @AppStorage("lastReviewPromptVersion") private var lastReviewPromptVersion: String = ""
    private var isEnglish: Bool { storedLanguage == "en" }

    @State private var flow: ScanFlow = .idle
    @State private var showCooldownAlert: Bool = false

    @State private var analyzeTask: Task<Void, Never>? = nil

    @ScaledMetric(relativeTo: .largeTitle) private var scoreNumberSize: CGFloat = 46
    @ScaledMetric(relativeTo: .title) private var nameSize: CGFloat = 30

    private var isCapturing: Binding<Bool> {
        Binding(get: { flow == .capturing }, set: { if !$0 { flow = .idle } })
    }

    private var resultReport: Binding<EnvReport?> {
        Binding(
            get: { if case .result(let report) = flow { return report }; return nil },
            set: { if $0 == nil { flow = .idle } }
        )
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 22) {
                    if let errorMsg = model.cloudErrorMessage {
                        CloudErrorBanner(message: errorMsg) {
                            model.clearCloudError()
                        }
                        .padding(.top, 4)
                    }

                    greeting
                    scoreCard
                    scanButton
                    activitySection
                }
                .padding(.top, 18)
                .padding(.bottom, 32)
            }
            .background(Color(uiColor: .systemBackground).ignoresSafeArea())
            .scrollIndicators(.hidden)
            .refreshable {
                await model.refreshPublicMap()
            }
            .overlay(alignment: .bottom) {
                if flow == .analyzing {
                    HStack(spacing: 8) {
                        ProgressView()
                            .controlSize(.small)
                            .tint(.green)
                        Text(isEnglish ? "Analyzing area…" : "Se analizează zona…")
                            .font(.subheadline.weight(.semibold))
                        Divider()
                            .frame(height: 16)
                        Button(isEnglish ? "Cancel" : "Anulează") {
                            Eco.Haptics.tap(.light)
                            analyzeTask?.cancel()
                            Eco.Haptics.stopRamping()
                            withAnimation(Eco.Motion.standard) { flow = .idle }
                        }
                        .font(.caption.weight(.semibold))
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .ecoGlassCapsule()
                    .padding(.bottom, 28)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(Eco.Motion.standard, value: flow)
            .animation(Eco.Motion.standard, value: model.cloudErrorMessage)
            .sheet(isPresented: isCapturing) {
                CameraView { mlResult, capturedImage in
                    flow = .analyzing
                    analyze(mlResult, image: capturedImage)
                }
            }
            .sheet(item: resultReport, onDismiss: {
                checkAndRequestReviewAfterScan()
            }) { report in
                ScanResultSheet(report: report) { flow = .idle }
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
                    .presentationCornerRadius(28)
            }
            .sheet(isPresented: Binding(
                get: {
                    if case .noDetection = flow { return true }
                    return false
                },
                set: { if !$0 { flow = .idle } }
            )) {
                if case .noDetection(let msg) = flow {
                    NoDetectionSheet(message: msg) { flow = .idle }
                        .presentationDetents([.medium])
                        .presentationDragIndicator(.visible)
                        .presentationCornerRadius(28)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .onAppear {
                LocationManager.shared.requestPermission()
            }
            .onChange(of: flow) { _, newValue in
                switch newValue {
                case .capturing, .analyzing:
                    break
                case .result:
                    Eco.Haptics.stopRampingWithFinish()
                case .noDetection:
                    Eco.Haptics.stopRamping()
                case .idle:
                    Eco.Haptics.stopRamping()
                }
            }
        }
    }

    private func analyze(_ analysisResult: MLAnalysisResult, image: UIImage? = nil) {
        analyzeTask?.cancel()
        analyzeTask = Task { @MainActor in
            try? await Task.sleep(for: .seconds(0.8))
            if Task.isCancelled {
                Eco.Haptics.stopRamping()
                return
            }

            let rawResult = analysisResult.summary
            let hasDetection = !analysisResult.detectedObjects.isEmpty ||
                rawResult.starts(with: "Detectat:") || rawResult.starts(with: "Clasificat:") ||
                rawResult.starts(with: "Detected:") || rawResult.starts(with: "Classified:")

            guard hasDetection else {
                Eco.Haptics.stopRamping()
                Eco.Haptics.notification(.warning)
                flow = .noDetection(rawResult)
                return
            }

            // Folosim scorul de poluare calculat științific din obiectele reale detectate
            let pollution = analysisResult.estimatedPollutionScore
            let detectionSummary = rawResult

            let coordinate: CLLocationCoordinate2D
            if let userLoc = LocationManager.shared.userLocation?.coordinate {
                coordinate = userLoc
            } else {
                coordinate = CLLocationCoordinate2D(latitude: 44.4323, longitude: 26.1063)
            }

            // Verificare Rate Limiter: max 10 scanări / minut -> 5 min pauză
            let canProceed = ScanRateLimiter.shared.recordScan()
            guard canProceed else {
                Eco.Haptics.stopRamping()
                Eco.Haptics.notification(.warning)
                flow = .idle
                showCooldownAlert = true
                return
            }

            let report = model.recordScan(
                pollution: pollution,
                detectionResult: detectionSummary,
                at: coordinate,
                detectedItemCount: analysisResult.detectedObjects.count,
                detectedItems: analysisResult.detectedObjects,
                capturedImage: image
            )
            Eco.Haptics.stopRampingWithFinish()
            flow = .result(report)
        }
    }

    // MARK: Review Prompt

    private func checkAndRequestReviewAfterScan() {
        let currentVersion = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
            + "-"
            + (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "")
        guard lastReviewPromptVersion != currentVersion else { return }
        lastReviewPromptVersion = currentVersion
        // Mică întârziere ca sheet-ul să se închidă complet înainte de dialog
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
            requestReview()
        }
    }

    // MARK: Greeting

    private var greeting: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 2) {
                Text(isEnglish ? "Hello," : "Salut,")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)

                Text(!model.firstName.isEmpty ? model.firstName : (!model.username.isEmpty ? model.username : (isEnglish ? "User" : "Utilizator")))
                    .font(.system(size: nameSize, weight: .bold, design: .rounded))
                    .tracking(-0.4)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }

            Spacer(minLength: 12)

            NavigationLink {
                PointsHistoryView()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "star.circle.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(Color.green)

                    Text("\(model.points) \(isEnglish ? "pts" : "puncte")")
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)

                    Image(systemName: "chevron.right")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(.secondary)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(
                    Capsule(style: .continuous)
                        .fill(Color(uiColor: .secondarySystemFill))
                        .overlay(
                            Capsule(style: .continuous)
                                .strokeBorder(Color(uiColor: .separator).opacity(0.4), lineWidth: 1)
                        )
                )
                .contentShape(Capsule())
                .accessibilityAddTraits(.isButton)
                .accessibilityLabel("\(model.points) \(isEnglish ? "points" : "puncte")")
            }
        }
        .padding(.horizontal, 24)
        .accessibilityElement(children: .contain)
    }

    // MARK: Score Card

    private var scoreCard: some View {
        VStack(spacing: 20) {
            Text("ECO SCORE")
                .font(.system(size: 14, weight: .bold, design: .rounded))
                .foregroundStyle(.secondary)
                .tracking(0.8)

            let currentArea = model.currentLocationEcoScore


            if model.isLoadingPrivate && model.scannedZones.isEmpty {
                ZStack {
                    Circle()
                        .stroke(Color.secondary.opacity(0.12), lineWidth: 12)
                        .frame(width: 168, height: 168)
                    ProgressView()
                        .controlSize(.large)
                }
                .frame(height: 168)
            } else {
                ZStack {
                    Circle()
                        .stroke(Color(uiColor: .tertiarySystemFill), lineWidth: 13)

                    Circle()
                        .trim(from: 0, to: currentArea.score / 10)
                        .stroke(
                            Eco.Palette.forScore(currentArea.score),
                            style: StrokeStyle(lineWidth: 13, lineCap: .round)
                        )
                        .rotationEffect(.degrees(-90))
                        .animation(Eco.Motion.standard, value: currentArea.score)

                    VStack(spacing: 1) {
                        Text(String(format: "%.1f", currentArea.score))
                            .font(.system(size: scoreNumberSize, weight: .bold, design: .rounded))
                            .contentTransition(.numericText(value: currentArea.score))
                            .foregroundStyle(.primary)
                            .monospacedDigit()

                        Text(isEnglish ? "out of 10" : "din 10")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(width: 206, height: 206)
                .accessibilityLabel("Eco score \(String(format: "%.1f", currentArea.score)) \(isEnglish ? "out of 10" : "din 10")")
            }

            StatusPill(
                systemImage: currentArea.nearbyReportsCount > 0 ? "exclamationmark.triangle.fill" : "leaf.fill",
                text: currentArea.nearbyReportsCount > 0
                    ? (currentArea.nearbyReportsCount == 1
                        ? (isEnglish ? "1 scan in the area" : "1 scanare în zonă")
                        : (isEnglish ? "\(currentArea.nearbyReportsCount) scans in the area" : "\(currentArea.nearbyReportsCount) scanări în zonă"))
                    : (isEnglish ? "Clean area (No waste reported)" : "Zonă curată (Fără deșeuri raportate)"),
                tint: Eco.Palette.forScore(currentArea.score)
            )

            VStack(spacing: 4) {
                if currentArea.nearbyReportsCount == 0 {
                    Text(isEnglish ? "No waste reported within 500m. Explore and scan to keep the map updated." : "Nicio scanare în perimetrul de 500m. Explorează și scanează pentru a menține datele actualizate.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .lineSpacing(2)
                } else {
                    Text(isEnglish ? "Live score calculated from public scans around where you stand right now." : "Scor calculat în timp real din scanările publice din zona în care te afli în prezent.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .lineSpacing(2)
                }


            }
        }
        .padding(.vertical, 28)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity)
        .ecoGlassCard(cornerRadius: 30, tint: Color.green.opacity(0.025))
        .padding(.horizontal, Eco.Spacing.xl)
        .animation(Eco.Motion.standard, value: model.cloudState)
        .animation(Eco.Motion.standard, value: model.isLoadingPrivate)
    }

    // MARK: Scan Button

    @ViewBuilder
    private var scanButton: some View {
        let limiter = ScanRateLimiter.shared
        Button {
            if limiter.isLocked {
                Eco.Haptics.notification(.warning)
                showCooldownAlert = true
            } else {
                Eco.Haptics.tap(.medium)
                flow = .capturing
            }
        } label: {
            if limiter.isLocked {
                Label(
                    isEnglish ? "Cooldown active (\(limiter.formattedRemainingTime))" : "Pauză obligatorie (\(limiter.formattedRemainingTime))",
                    systemImage: "clock.badge.exclamationmark"
                )
                .font(.body.weight(.semibold))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 6)
            } else {
                Label(isEnglish ? "Scan a new area" : "Scanează o zonă nouă", systemImage: "viewfinder")
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
        }
        .buttonStyle(.borderedProminent)
        .tint(limiter.isLocked ? .orange : .green)
        .buttonBorderShape(.capsule)
        .controlSize(.large)
        .font(.system(size: 18, weight: .semibold, design: .rounded))
        .padding(.horizontal, Eco.Spacing.xl)
        .accessibilityHint(isEnglish ? "Open camera to scan an area" : "Deschide camera pentru a scana o zonă")
        .alert(
            isEnglish ? "Scan limit reached" : "Limită de scanare atinsă",
            isPresented: $showCooldownAlert
        ) {
            Button("OK", role: .cancel) { }
        } message: {
            Text(isEnglish
                ? "You have performed more than 10 scans in one minute. To prevent spam and abuse, please wait 5 minutes before scanning again (remaining: \(limiter.formattedRemainingTime))."
                : "Ai efectuat mai mult de 10 scanări într-un minut. Pentru a preveni spam-ul, te rugăm să aștepți 5 minute înainte de o nouă scanare (rămas: \(limiter.formattedRemainingTime))."
            )
        }
    }

    // MARK: Activity Section

    private var activitySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(isEnglish ? "Activity" : "Activitate")
                .font(.title3.weight(.bold))
                .padding(.horizontal, Eco.Spacing.xxl)

            VStack(spacing: 0) {
                NavigationLink {
                    ZoneListView(zones: model.scannedZones)
                } label: {
                    ActivityRow(
                        icon: "mappin.and.ellipse",
                        title: isEnglish ? "Scanned zones" : "Zone scanate",
                        value: "\(model.scannedZones.count)",
                        isLoading: model.isLoadingPrivate && model.scannedZones.isEmpty
                    )
                }
                .buttonStyle(.plain)

                Divider()
                    .padding(.leading, 62)

                NavigationLink {
                    MonthlyTrendView(zones: model.scannedZones, delta: model.monthlyDelta)
                } label: {
                    ActivityRow(
                        icon: "chart.line.uptrend.xyaxis",
                        title: isEnglish ? "Monthly trend" : "Evoluție lunară",
                        value: model.monthlyDelta >= 0 ? "+\(model.monthlyDelta)" : "\(model.monthlyDelta)",
                        valueColor: model.monthlyDelta >= 0 ? .green : .red
                    )
                }
                .buttonStyle(.plain)
            }
            .ecoGlassCard(cornerRadius: 24, tint: Color.green.opacity(0.025))
            .padding(.horizontal, Eco.Spacing.xl)
        }
    }
}

// MARK: - Scan Result Sheet

struct ScanResultSheet: View {
    let report: EnvReport
    let onDone: () -> Void

    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    /// Extrage sfaturile de reciclare corespunzătoare pentru deșeurile detectate în acest raport
    private var recyclingAdvices: [RecyclingAdvice] {
        let text = report.detectionResult
        var items: [RecyclingAdvice] = []

        // Căutăm printre toate cele 59 de clase antrenate în CoreModel
        for key in MachineLearning.allKnownClasses {
            let roName = MachineLearning.shared.localizedTrashName(key)
            if text.localizedCaseInsensitiveContains(key) || text.localizedCaseInsensitiveContains(roName) {
                if let advice = MachineLearning.shared.adviceForTrash(key), !items.contains(where: { $0.wasteType == advice.wasteType }) {
                    items.append(advice)
                }
            }
        }

        if items.isEmpty {
            // Sfaturi generale de bază dacă raportul are un text generic
            if let generic = MachineLearning.shared.adviceForTrash("Clear plastic bottle") {
                items.append(generic)
            }
        }

        return items
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    // Pollution Badge
                    ZStack {
                        Circle()
                            .fill(Eco.Palette.pollutionGradient(report.pollutionScore).opacity(0.12))
                            .frame(width: 96, height: 96)
                            .blur(radius: 10)

                        Circle()
                            .strokeBorder(Eco.Palette.pollutionGradient(report.pollutionScore), lineWidth: 3.5)
                            .frame(width: 86, height: 86)

                        Text("\(report.pollutionScore)")
                            .font(.system(size: 36, weight: .bold, design: .rounded))
                            .foregroundStyle(Eco.Palette.forPollution(report.pollutionScore))
                            .monospacedDigit()
                    }
                    .padding(.top, 16)
                    .accessibilityLabel(isEnglish ? "Pollution level \(report.pollutionScore)" : "Nivel poluare \(report.pollutionScore)")

                    VStack(spacing: 6) {
                        Text(Eco.Palette.pollutionLabel(report.pollutionScore))
                            .font(.title2.weight(.bold))

                        HStack(spacing: 6) {
                            Image(systemName: report.pointsEarned >= 25 ? "sparkles" : (report.pointsEarned <= 8 ? "arrow.down.circle.fill" : "plus.circle.fill"))
                                .foregroundStyle(report.pointsEarned >= 25 ? .yellow : (report.pointsEarned <= 8 ? .orange : .green))

                            Text("+\(report.pointsEarned) \(isEnglish ? "points" : "puncte")")
                                .font(.headline.weight(.bold))
                                .foregroundStyle(.green)
                        }

                        Text(report.frequencyDescription)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 24)
                    }

                    // Eco Score Card
                    HStack(spacing: 12) {
                        ZStack {
                            Circle()
                                .stroke(Color(uiColor: .tertiarySystemFill), lineWidth: 4)
                                .frame(width: 48, height: 48)
                            Circle()
                                .trim(from: 0, to: CGFloat(model.ecoScore / 10))
                                .stroke(
                                    Eco.Palette.forScore(model.ecoScore),
                                    style: StrokeStyle(lineWidth: 4, lineCap: .round)
                                )
                                .rotationEffect(.degrees(-90))
                                .frame(width: 48, height: 48)
                                .animation(Eco.Motion.standard, value: model.ecoScore)
                            Text(String(format: "%.1f", model.ecoScore))
                                .font(.system(size: 13, weight: .bold, design: .rounded))
                                .foregroundStyle(Eco.Palette.forScore(model.ecoScore))
                        }
                        .accessibilityHidden(true)

                        VStack(alignment: .leading, spacing: 2) {
                            Text("Eco Score")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            Text(String(format: "%.1f / 10 — ", model.ecoScore) + Eco.Palette.scoreLabel(model.ecoScore))
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Eco.Palette.forScore(model.ecoScore))
                        }

                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 12)
                    .ecoGlassCard(cornerRadius: 16, tint: Eco.Palette.forScore(model.ecoScore).opacity(0.1))
                    .padding(.horizontal, Eco.Spacing.xl)

                    // MARK: - Ghid de Reciclare Corectă
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 8) {
                            Image(systemName: "arrow.3.trianglepath")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(.green)
                            Text(isEnglish ? "Proper Recycling Guide" : "Ghid Reciclare Corectă")
                                .font(.headline.weight(.bold))
                            Spacer()
                        }
                        .padding(.horizontal, Eco.Spacing.xl)

                        ForEach(recyclingAdvices) { advice in
                            RecyclingAdviceCard(advice: advice)
                                .padding(.horizontal, Eco.Spacing.xl)
                        }
                    }
                    .padding(.top, 4)

                    Button(isEnglish ? "Got It" : "Am înțeles") {
                        Eco.Haptics.tap(.light)
                        onDone()
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.green)
                    .buttonBorderShape(.capsule)
                    .controlSize(.large)
                    .frame(maxWidth: .infinity)
                    .padding(.horizontal, Eco.Spacing.xl)
                    .padding(.top, 4)
                    .padding(.bottom, 28)
                }
            }
            .background(Color(uiColor: .systemBackground).ignoresSafeArea())
        }
    }
}

// MARK: - Card Sfat Reciclare Dedicat

struct RecyclingAdviceCard: View {
    let advice: RecyclingAdvice
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var binColor: Color {
        switch advice.binColorName {
        case "yellow": return Color.yellow
        case "blue": return Color.blue
        case "green": return Color.green
        case "red": return Color.red
        case "gray": return Color.secondary
        default: return Color.green
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(binColor.opacity(0.18))
                        .frame(width: 44, height: 44)

                    Image(systemName: advice.icon)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(binColor)
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text(advice.wasteType)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.primary)

                    Text(advice.binCategory)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(binColor)
                }

                Spacer()

                if advice.isHazardous {
                    Text(isEnglish ? "WARNING" : "ATENȚIE")
                        .font(.system(size: 10, weight: .heavy))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(Color.red, in: Capsule())
                }
            }

            Divider()

            VStack(alignment: .leading, spacing: 6) {
                Text(isEnglish ? "Disposal instructions:" : "Instrucțiuni de colectare:")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.secondary)

                ForEach(Array(advice.actionSteps.enumerated()), id: \.offset) { idx, step in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(idx + 1).")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(binColor)
                            .frame(width: 16, alignment: .leading)

                        Text(step)
                            .font(.caption)
                            .foregroundStyle(.primary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }

            HStack(alignment: .top, spacing: 8) {
                Image(systemName: "leaf.fill")
                    .font(.caption)
                    .foregroundStyle(.green)
                    .padding(.top, 1)

                Text(advice.ecologicalImpact)
                    .font(.system(size: 11, weight: .regular))
                    .foregroundStyle(.secondary)
                    .italic()
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(10)
            .background(Color.green.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
        }
        .padding(16)
        .ecoGlassCard(cornerRadius: 20)
    }
}

// MARK: - No Detection Sheet

struct NoDetectionSheet: View {
    let message: String
    let onDone: () -> Void
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        VStack(spacing: 20) {
            ZStack {
                Circle()
                    .fill(Color.orange.opacity(0.12))
                    .frame(width: 96, height: 96)
                    .blur(radius: 10)

                Circle()
                    .strokeBorder(Color.orange.opacity(0.4), lineWidth: 3.5)
                    .frame(width: 86, height: 86)

                Image(systemName: "eye.slash.fill")
                    .font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(.orange)
            }
            .padding(.top, 24)
            .accessibilityLabel(isEnglish ? "No detection" : "Nicio detecție")

            VStack(spacing: 6) {
                Text(isEnglish ? "No Detection" : "Nicio detecție")
                    .font(.title2.weight(.bold))

                HStack(spacing: 6) {
                    Image(systemName: "info.circle.fill")
                        .foregroundStyle(.secondary)

                    Text("+0 \(isEnglish ? "points" : "puncte")")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.secondary)
                }

                Text(isEnglish ? "The AI model did not detect relevant items in this photo. Your map and points remain unchanged." : "Modelul AI nu a detectat elemente relevante în această imagine. Harta și punctele tale au rămas neschimbate.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 24)
            }

            HStack(spacing: 12) {
                Image(systemName: "exclamationmark.triangle")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.orange)
                    .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 2) {
                    Text(isEnglish ? "ML Result" : "Rezultat ML")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(message.isEmpty ? (isEnglish ? "No objects detected." : "Nu s-au detectat obiecte.") : message)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(2)
                }

                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .ecoGlassCard(cornerRadius: 16, tint: .orange.opacity(0.08))
            .padding(.horizontal, Eco.Spacing.xxl)

            Spacer(minLength: 0)

            Button(isEnglish ? "Got It" : "Am înțeles") {
                Eco.Haptics.tap(.light)
                onDone()
            }
            .buttonStyle(.borderedProminent)
            .tint(.orange)
            .buttonBorderShape(.capsule)
            .controlSize(.large)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, Eco.Spacing.xxl)
            .padding(.bottom, 24)
        }
        .padding(.top, 4)
        .background(Color(uiColor: .systemBackground).ignoresSafeArea())
    }
}

// MARK: - Activity Detail Screens

struct ZoneListView: View {
    let zones: [ScannedZone]

    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var dateFormatter: RelativeDateTimeFormatter {
        let f = RelativeDateTimeFormatter()
        f.unitsStyle = .short
        f.locale = Locale(identifier: isEnglish ? "en" : "ro")
        return f
    }

    var body: some View {
        List {
            ForEach(model.scannedZones) { zone in
                HStack(spacing: 14) {
                    Circle()
                        .fill(Eco.Palette.pollutionGradient(zone.pollutionScore))
                        .frame(width: 11, height: 11)
                        .accessibilityHidden(true)

                    VStack(alignment: .leading, spacing: 2) {
                        Text(zone.name)
                            .font(.subheadline.weight(.semibold))
                        Text(dateFormatter.localizedString(for: zone.date, relativeTo: .now))
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Spacer()

                    VStack(alignment: .trailing, spacing: 2) {
                        Text("\(zone.pollutionScore)")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Eco.Palette.forPollution(zone.pollutionScore))
                            .monospacedDigit()

                        Text("+\(zone.points) \(isEnglish ? "pts" : "pct")")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.green)
                    }
                }
                .padding(.vertical, 3)
                .accessibilityElement(children: .combine)
            }
            .onDelete { indexSet in
                let ids = indexSet.compactMap { model.scannedZones[$0].id }
                model.deleteZones(withIDs: ids)
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Scanned Zones" : "Zone scanate")
        .navigationBarTitleDisplayMode(.large)
        .toolbar { EditButton() }
        .overlay {
            if model.scannedZones.isEmpty {
                ContentUnavailableView(
                    isEnglish ? "No scans yet" : "Niciun scan încă",
                    systemImage: "mappin.slash",
                    description: Text(isEnglish ? "Scan an area from the main screen to see it here." : "Scanează o zonă din ecranul principal ca să apară aici.")
                )
            }
        }
    }
}

struct MonthlyTrendView: View {
    let zones: [ScannedZone]
    let delta: Int
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var chronological: [ScannedZone] {
        zones.sorted { $0.date < $1.date }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(isEnglish ? "Monthly Trend" : "Evoluție lunară")
                        .font(.title2.weight(.bold))
                    if zones.isEmpty {
                        Text(isEnglish ? "No scans recorded yet this month" : "Nu ai nicio scanare înregistrată încă luna aceasta")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    } else {
                        let totalPointsThisMonth = zones.reduce(0) { $0 + $1.points }
                        Text(isEnglish
                            ? "\(delta) scans completed this month • +\(totalPointsThisMonth) points accumulated"
                            : "\(delta) scanări realizate luna aceasta • +\(totalPointsThisMonth) puncte acumulate")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }

                if chronological.count >= 2 {
                    Chart(chronological) { zone in
                        LineMark(
                            x: .value(isEnglish ? "Date" : "Dată", zone.date),
                            y: .value(isEnglish ? "Pollution" : "Poluare", zone.pollutionScore)
                        )
                        .interpolationMethod(.catmullRom)
                        .foregroundStyle(
                            LinearGradient(colors: [.green, .teal], startPoint: .leading, endPoint: .trailing)
                        )
                        .lineStyle(StrokeStyle(lineWidth: 2.5))

                        PointMark(
                            x: .value(isEnglish ? "Date" : "Dată", zone.date),
                            y: .value(isEnglish ? "Pollution" : "Poluare", zone.pollutionScore)
                        )
                        .foregroundStyle(Eco.Palette.forPollution(zone.pollutionScore))
                        .symbolSize(48)
                    }
                    .chartYScale(domain: 0...100)
                    .frame(height: 220)
                    .padding(18)
                    .ecoGlassCard(cornerRadius: 22)
                } else {
                    ContentUnavailableView(
                        isEnglish ? "Insufficient Data" : "Date insuficiente",
                        systemImage: "chart.line.uptrend.xyaxis",
                        description: Text(isEnglish ? "Scan a few areas throughout the month to see a trend." : "Scanează câteva zone pe parcursul lunii pentru a vedea un trend.")
                    )
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 40)
                }
            }
            .padding(Eco.Spacing.xl)
        }
        .navigationTitle(isEnglish ? "Evolution" : "Evoluție")
        .navigationBarTitleDisplayMode(.inline)
        .background(Color(uiColor: .systemBackground).ignoresSafeArea())
    }
}

// MARK: - Map with Heatmap

// MARK: - Map with Heatmap, Friends & Search

struct MapView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var colorScheme
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    @State private var position: MapCameraPosition = .automatic
    @State private var selectedPinID: String?
    @State private var selectedReport: EnvReport?
    @State private var selectedCluster: ClusteredReportPin?
    @State private var mapCameraDistance: Double = 3500
    @State private var cachedPins: [ClusteredReportPin] = []
    @State private var hasCenteredInitially: Bool = false

    // Căutare pe hartă (internă, nu afișată utilizatorului)
    @State private var searchText: String = ""
    @State private var isSearching: Bool = false
    @State private var searchResults: [MKMapItem] = []

    // Filtru hartă
    enum MapFilter: String, CaseIterable {
        case all = "all"
        case mine = "mine"
        case community = "community"

        func title(isEnglish: Bool) -> String {
            switch self {
            case .all: return isEnglish ? "All" : "Toate"
            case .mine: return isEnglish ? "Yours" : "Ale tale"
            case .community: return isEnglish ? "Community" : "Comunitate"
            }
        }
    }
    @State private var activeFilter: MapFilter = .all

    private var hasCallout: Bool {
        selectedReport != nil || selectedCluster != nil
    }

    private func isOwnReport(
        _ report: EnvReport,
        normalizedUser: String,
        normalizedSafeUser: String
    ) -> Bool {
        let rU = report.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if normalizedUser.isEmpty {
            return rU == "eu" || rU.isEmpty
        }
        return rU == normalizedUser || (!normalizedSafeUser.isEmpty && rU == normalizedSafeUser)
    }

    // Clusterizare adaptivă deterministă — recalculată doar când se schimbă datele, filtrul sau zoom-ul semnificativ
    private func computeClusteredPins() -> [ClusteredReportPin] {
        var pins: [ClusteredReportPin] = []
        let effectiveDistance = max(400.0, mapCameraDistance)
        let clusterRadius: Double = max(60.0, min(100_000.0, effectiveDistance * 0.12))

        let normalizedUser = model.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let normalizedSafeUser = model.username.safePublicUsername.lowercased()

        let sourceReports: [EnvReport]
        switch activeFilter {
        case .mine:
            sourceReports = model.reports.filter {
                isOwnReport($0, normalizedUser: normalizedUser, normalizedSafeUser: normalizedSafeUser)
            }
        case .community:
            sourceReports = model.reports.filter {
                !isOwnReport($0, normalizedUser: normalizedUser, normalizedSafeUser: normalizedSafeUser)
            }
        case .all:
            sourceReports = model.reports
        }

        let latitudeCellSize = max(0.0005, clusterRadius / 111_000.0)
        var grid: [String: [EnvReport]] = [:]
        grid.reserveCapacity(sourceReports.count)

        for report in sourceReports {
            guard report.latitude.isFinite, report.longitude.isFinite,
                  abs(report.latitude) <= 90, abs(report.longitude) <= 180 else { continue }
            let latitudeCell = Int(floor(report.latitude / latitudeCellSize))
            let longitudeScale = max(0.01, abs(cos(report.latitude * .pi / 180)))
            let longitudeCellSize = latitudeCellSize / longitudeScale
            let longitudeCell = Int(floor(report.longitude / longitudeCellSize))
            let key = "\(latitudeCell):\(longitudeCell)"
            grid[key, default: []].append(report)
        }

        pins.reserveCapacity(grid.count)
        for key in grid.keys.sorted() {
            guard let rawGroup = grid[key], !rawGroup.isEmpty else { continue }
            let group = rawGroup.sorted { $0.id.uuidString < $1.id.uuidString }
            guard let firstReport = group.first else { continue }

            var latSum = 0.0
            var lonSum = 0.0
            var scoreSum = 0.0
            var hasOwn = false
            for report in group {
                latSum += report.latitude
                lonSum += report.longitude
                scoreSum += Double(report.pollutionScore)
                if !hasOwn && isOwnReport(report, normalizedUser: normalizedUser, normalizedSafeUser: normalizedSafeUser) {
                    hasOwn = true
                }
            }
            let countDouble = Double(group.count)
            let avgLat = latSum / countDouble
            let avgLon = lonSum / countDouble
            let avgScore = Int((scoreSum / countDouble).rounded())

            pins.append(ClusteredReportPin(
                id: group.count > 1 ? "cluster-\(firstReport.id.uuidString)-\(group.count)" : firstReport.id.uuidString,
                coordinate: CLLocationCoordinate2D(latitude: avgLat, longitude: avgLon),
                averagePollutionScore: avgScore,
                reports: group,
                hasOwnReport: hasOwn
            ))
        }
        return pins
    }

    private func rebuildClusteredPins() {
        let updated = computeClusteredPins()
        cachedPins = updated

        if let pinID = selectedPinID, !updated.contains(where: { $0.id == pinID }) {
            selectedPinID = nil
            selectedReport = nil
            selectedCluster = nil
        }
    }

    private var interactiveMap: some View {
        Map(position: $position, interactionModes: .all) {
            UserAnnotation()

            ForEach(model.friendLocations.keys.sorted(), id: \.self) { username in
                if let location = model.friendLocations[username] {
                    Annotation("@\(username)", coordinate: location.coordinate, anchor: .bottom) {
                        FriendPin(username: username)
                    }
                }
            }

            ForEach(cachedPins.filter(\.isCluster)) { pin in
                MapCircle(center: pin.coordinate, radius: pin.outerRadius)
                    .foregroundStyle(pin.zoneCircleColor.opacity(0.35))
                    .mapOverlayLevel(level: .aboveRoads)
            }

            ForEach(cachedPins) { pin in
                Annotation("", coordinate: pin.coordinate, anchor: .bottom) {
                    Group {
                        if pin.isCluster {
                            ClusterWastePin(
                                score: pin.averagePollutionScore,
                                count: pin.count,
                                isSelected: selectedCluster?.id == pin.id,
                                hasOwnReport: pin.hasOwnReport,
                                isEscalatedToRed: pin.isMultiYellowZone
                            )
                        } else {
                            WastePin(
                                score: pin.averagePollutionScore,
                                isSelected: selectedReport?.id == pin.reports.first?.id,
                                isOwn: pin.hasOwnReport
                            )
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture {
                        selectPin(pin)
                    }
                }
            }
        }
        .mapStyle(.standard(emphasis: .muted))
        .mapControlVisibility(.visible)
        .mapControls {
            MapCompass()
        }
        .contentMargins(.bottom, 96, for: .automatic)
        .onMapCameraChange(frequency: .onEnd) { context in
            guard context.camera.distance.isFinite else { return }
            let nextDistance = max(200.0, min(500_000.0, context.camera.distance))
            guard abs(nextDistance - mapCameraDistance) / max(mapCameraDistance, 1.0) > 0.15 else {
                return
            }
            mapCameraDistance = nextDistance
            rebuildClusteredPins()
        }
    }

    private func selectPin(_ pin: ClusteredReportPin) {
        Eco.Haptics.tap(.light)
        withAnimation(Eco.Motion.standard) {
            selectedPinID = pin.id
            if pin.isCluster {
                selectedReport = nil
                selectedCluster = pin
            } else {
                selectedCluster = nil
                selectedReport = pin.reports.first
            }
        }
    }

    var body: some View {
        ZStack(alignment: .top) {
            interactiveMap
                .ignoresSafeArea()
                .clipped()

            HStack {
                filterAndLegendCapsule
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .zIndex(20)
        }
        .overlay(alignment: .bottom) {
            if let report = selectedReport {
                ReportCallout(
                    report: report,
                    currentUsername: model.username
                ) {
                    withAnimation(Eco.Motion.standard) {
                        selectedReport = nil
                        selectedPinID = nil
                    }
                }
                .padding(.horizontal, Eco.Spacing.xl)
                .padding(.bottom, 94)
                .transition(.asymmetric(
                    insertion: .scale(scale: 0.88).combined(with: .opacity).combined(with: .move(edge: .bottom)),
                    removal: .scale(scale: 0.92).combined(with: .opacity)
                ))
            } else if let cluster = selectedCluster {
                ClusterCallout(
                    pin: cluster,
                    currentUsername: model.username
                ) {
                    withAnimation(Eco.Motion.standard) {
                        selectedCluster = nil
                        selectedPinID = nil
                    }
                } onExpand: { report in
                    withAnimation(Eco.Motion.standard) {
                        selectedCluster = nil
                        selectedReport = report
                    }
                }
                .padding(.horizontal, Eco.Spacing.xl)
                .padding(.bottom, 94)
                .transition(.asymmetric(
                    insertion: .scale(scale: 0.88).combined(with: .opacity).combined(with: .move(edge: .bottom)),
                    removal: .scale(scale: 0.92).combined(with: .opacity)
                ))
            }
        }
        .overlay(alignment: .bottomTrailing) {
            MapLocationGlassButton(
                isEnglish: isEnglish,
                action: {
                    Eco.Haptics.tap(.light)
                    withAnimation(Eco.Motion.standard) {
                        if let userCoord = LocationManager.shared.userLocation?.coordinate {
                            position = .camera(MapCamera(centerCoordinate: userCoord, distance: 2200))
                        } else {
                            position = .userLocation(fallback: .automatic)
                        }
                    }
                }
            )
            .padding(.trailing, 18)
            .padding(.bottom, hasCallout ? 300 : 100)
            .animation(.spring(response: 0.38, dampingFraction: 0.78), value: hasCallout)
        }
        .onChange(of: activeFilter) { _, _ in
            rebuildClusteredPins()
        }
        .onChange(of: model.reports) { _, _ in
            rebuildClusteredPins()
        }
        .onChange(of: model.username) { _, _ in
            rebuildClusteredPins()
        }
        .onAppear {
            rebuildClusteredPins()
            LocationManager.shared.requestPermission()
            if !hasCenteredInitially, let userCoord = LocationManager.shared.userLocation?.coordinate {
                hasCenteredInitially = true
                position = .camera(MapCamera(centerCoordinate: userCoord, distance: 3200))
            }
        }
    }

    // MARK: - Search Bar & Dropdown

    private var searchBarView: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(.secondary)

            TextField(
                isEnglish ? "Search places…" : "Caută locuri…",
                text: $searchText
            )
            .font(.subheadline)
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .onChange(of: searchText) { _, newValue in
                isSearching = !newValue.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                performSearch(query: newValue)
            }

            if !searchText.isEmpty {
                Button {
                    searchText = ""
                    searchResults = []
                    isSearching = false
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 15))
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .ecoGlassCard(cornerRadius: 18, tint: nil)
        .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.35 : 0.08), radius: 8, y: 3)
    }

    private var searchDropdownView: some View {
        VStack(alignment: .leading, spacing: 6) {
            // Locații / Adrese găsite pe hartă
            if !searchResults.isEmpty {
                Text(isEnglish ? "Places & Addresses" : "Locuri & Adrese")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 12)
                    .padding(.top, 2)

                ForEach(searchResults.prefix(4), id: \.self) { item in
                    Button {
                        withAnimation(Eco.Motion.standard) {
                            position = .camera(MapCamera(centerCoordinate: item.placemark.coordinate, distance: 2000))
                            isSearching = false
                            searchText = ""
                        }
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "mappin.and.ellipse")
                                .font(.caption)
                                .foregroundStyle(Color.green)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(item.name ?? (isEnglish ? "Location" : "Locație"))
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(.primary)
                                    .lineLimit(1)
                                if let sub = item.placemark.title {
                                    Text(sub)
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                        .lineLimit(1)
                                }
                            }
                            Spacer()
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(.vertical, 8)
        .ecoGlassCard(cornerRadius: 18, tint: nil)
        .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.4 : 0.12), radius: 10, y: 5)
    }

    private func performSearch(query: String) {
        guard query.count >= 2 else {
            searchResults = []
            return
        }
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = query
        if let userCoord = LocationManager.shared.userLocation?.coordinate {
            request.region = MKCoordinateRegion(center: userCoord, latitudinalMeters: 50_000, longitudinalMeters: 50_000)
        }
        MKLocalSearch(request: request).start { response, _ in
            self.searchResults = response?.mapItems ?? []
        }
    }

    // MARK: - Filter & Legend Capsule

    private var filterAndLegendCapsule: some View {
        HStack(spacing: 5) {
            ForEach(MapFilter.allCases, id: \.self) { filter in
                Button {
                    Eco.Haptics.tap(.light)
                    withAnimation(Eco.Motion.standard) {
                        activeFilter = filter
                        selectedReport = nil
                        selectedCluster = nil
                        selectedPinID = nil
                    }
                } label: {
                    HStack(spacing: 5) {
                        switch filter {
                        case .all:
                            Circle().fill(Color.blue).frame(width: 7, height: 7)
                        case .mine:
                            Circle().fill(Color.green).frame(width: 7, height: 7)
                        case .community:
                            Circle().strokeBorder(Color.secondary, lineWidth: 1.5).frame(width: 7, height: 7)
                        }

                        Text(filter.title(isEnglish: isEnglish))
                            .font(.caption.weight(activeFilter == filter ? .bold : .medium))
                            .foregroundStyle(activeFilter == filter ? Color.primary : Color.secondary)
                    }
                    .padding(.horizontal, 11)
                    .padding(.vertical, 7)
                    .background(
                        Capsule().fill(activeFilter == filter ? Color(uiColor: .tertiarySystemFill) : Color.clear)
                    )
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 4)
        .ecoGlassCard(cornerRadius: 20, tint: nil)
        .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.35 : 0.08), radius: 6, y: 2)
        .allowsHitTesting(true)
    }
}

// MARK: - Friend Pin View (Păstrează 100% aspectul de pin fizic pe hartă)

struct FriendPin: View {
    let username: String
    var isSelected: Bool = false
    var activeEmoji: String? = nil

    private var headSize: CGFloat { isSelected ? 42 : 36 }

    var body: some View {
        ZStack(alignment: .bottom) {
            // Tija + Punctul de contact
            VStack(spacing: 0) {
                // Spațiu pentru emoji (dacă există) + cap circular
                VStack(spacing: 0) {
                    if let emoji = activeEmoji {
                        Text(emoji)
                            .font(.system(size: 28))
                            .shadow(radius: 4)
                            .transition(.scale.combined(with: .opacity).combined(with: .move(edge: .bottom)))
                            .padding(.bottom, 2)
                    }
                    Color.clear.frame(width: headSize, height: headSize)
                }

                // Tijă verticală continuă
                ZStack(alignment: .bottom) {
                    RoundedRectangle(cornerRadius: 1.5)
                        .fill(LinearGradient(colors: [Color.green, Color.teal], startPoint: .top, endPoint: .bottom))
                        .frame(width: 2.5, height: isSelected ? 12 : 9)
                        .shadow(color: .black.opacity(0.15), radius: 1, x: 0, y: 1)

                    Ellipse()
                        .fill(Color.black.opacity(0.20))
                        .frame(width: isSelected ? 10 : 8, height: isSelected ? 3.5 : 2.5)
                        .blur(radius: 0.6)
                        .offset(y: 1)
                }
            }

            // Cap circular (deasupra tijei)
            VStack(spacing: 0) {
                if let emoji = activeEmoji {
                    Text(emoji)
                        .font(.system(size: 28))
                        .shadow(radius: 4)
                        .transition(.scale.combined(with: .opacity).combined(with: .move(edge: .bottom)))
                        .padding(.bottom, 2)
                }

                ZStack(alignment: .center) {
                    Circle()
                        .strokeBorder(
                            LinearGradient(colors: [Color.green, Color.teal], startPoint: .topLeading, endPoint: .bottomTrailing),
                            lineWidth: isSelected ? 3.5 : 2.5
                        )
                        .shadow(color: Color.green.opacity(0.5), radius: isSelected ? 8 : 4, x: 0, y: 2)

                    Circle()
                        .fill(Color(uiColor: .systemBackground))
                        .padding(2.5)

                    Text(String(username.safePublicUsername.prefix(1)).uppercased())
                        .font(.system(size: isSelected ? 15 : 13, weight: .black, design: .rounded))
                        .foregroundStyle(Color.green)
                }
                .frame(width: headSize, height: headSize)
            }
            .offset(y: -(isSelected ? 12 : 9) - (isSelected ? 3.5 : 2.5) / 2)
        }
        .scaleEffect(isSelected ? 1.12 : 1.0, anchor: .bottom)
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: isSelected)
    }
}

// MARK: - Friend Callout View (Interacțiuni Live & Reacții Emoji Efemere)

struct FriendCallout: View {
    let friend: FriendProfile
    let onDismiss: () -> Void
    let onSendEmoji: (String) -> Void
    let onCenterMap: () -> Void

    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private let availableEmojis = ["👋", "🌿", "💚", "📍", "👏", "🎉"]

    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                // Avatar badge
                ZStack {
                    Circle()
                        .fill(LinearGradient(colors: [.green.opacity(0.2), .teal.opacity(0.2)], startPoint: .topLeading, endPoint: .bottomTrailing))
                        .frame(width: 44, height: 44)
                    Text(String(friend.username.safePublicUsername.prefix(1)).uppercased())
                        .font(.system(size: 18, weight: .black, design: .rounded))
                        .foregroundStyle(Color.green)
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text("@\(friend.username.safePublicUsername)")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.primary)

                    Text(isEnglish ? "Friend on Map • Active" : "Prieten pe hartă • Activ")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Spacer()

                Button {
                    Eco.Haptics.tap(.light)
                    onCenterMap()
                } label: {
                    Image(systemName: "location.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(Color.green)
                        .frame(width: 32, height: 32)
                        .background(Circle().fill(Color.green.opacity(0.12)))
                }

                Button {
                    Eco.Haptics.tap(.light)
                    onDismiss()
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.secondary)
                        .frame(width: 32, height: 32)
                        .background(Circle().fill(Color(uiColor: .tertiarySystemFill)))
                }
            }

            Divider()

            // Emoji reaction bar (ephemeral live reaction!)
            VStack(alignment: .leading, spacing: 6) {
                Text(isEnglish ? "Send quick reaction (live & ephemeral):" : "Trimite reacție rapidă (live & efemeră):")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)

                HStack(spacing: 8) {
                    ForEach(availableEmojis, id: \.self) { emoji in
                        Button {
                            Eco.Haptics.tap(.medium)
                            onSendEmoji(emoji)
                        } label: {
                            Text(emoji)
                                .font(.system(size: 22))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 6)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color(uiColor: .tertiarySystemFill)))
                        }
                        .buttonStyle(PressableScaleButtonStyle())
                    }
                }
            }
        }
        .padding(16)
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(Color(uiColor: .separator).opacity(0.35), lineWidth: 1)
                )
                .shadow(color: Color.black.opacity(0.18), radius: 16, x: 0, y: 8)
        }
    }
}

// MARK: - Waste Pin View (Apple Maps native style)

struct WastePin: View {
    let score: Int
    var isSelected: Bool = false
    var isOwn: Bool = false

    private var accent: Color { Eco.Palette.forPollution(score) }
    private var headSize: CGFloat { isSelected ? 40 : 34 }

    var body: some View {
        VStack(spacing: -1) {
            // Cap circular de pin
            ZStack(alignment: .center) {
                if isOwn {
                    Circle()
                        .strokeBorder(Color.white, lineWidth: isSelected ? 3 : 2.5)
                        .shadow(color: accent.opacity(0.6), radius: isSelected ? 9 : 5, x: 0, y: 2)

                    Circle()
                        .fill(accent)
                        .padding(3)
                } else {
                    Circle()
                        .strokeBorder(accent, lineWidth: isSelected ? 2.5 : 2)
                        .shadow(color: accent.opacity(0.35), radius: isSelected ? 7 : 3, x: 0, y: 1)

                    Circle()
                        .fill(accent.opacity(isSelected ? 0.22 : 0.14))
                        .padding(3)
                }

                Text("\(score)")
                    .font(.system(size: isSelected ? 13 : 11, weight: .bold, design: .rounded))
                    .foregroundStyle(isOwn ? .white : accent)
                    .monospacedDigit()
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
            }
            .frame(width: headSize, height: headSize)

            // Tijă verticală centrată continuu sub capul circular
            Rectangle()
                .fill(isOwn ? Color.white : accent)
                .frame(width: 2.2, height: isSelected ? 9 : 7)
                .shadow(color: .black.opacity(0.10), radius: 1, x: 0, y: 1)

            // Punct de contact la sol
            Ellipse()
                .fill(Color.black.opacity(0.15))
                .frame(width: isSelected ? 10 : 8, height: isSelected ? 4 : 3)
                .blur(radius: 0.8)
        }
        .frame(minWidth: 44, minHeight: 48, alignment: .bottom)
        .contentShape(Rectangle())
        .scaleEffect(isSelected ? 1.12 : 1.0, anchor: .bottom)
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: isSelected)
    }
}

// MARK: - Report Callout View

struct ReportCallout: View {
    let report: EnvReport
    let currentUsername: String
    let onDismiss: () -> Void
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var isOwn: Bool {
        let u = currentUsername.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let uSafe = currentUsername.safePublicUsername.lowercased()
        let rU = report.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if !u.isEmpty && (rU == u || (!uSafe.isEmpty && rU == uSafe)) { return true }
        if rU == "eu" || rU.isEmpty { return true }
        return false
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                // Poză scanată dacă există sau badge scor poluare
                if let fileName = report.imageFileName, let image = DatasetManager.loadImage(fileName: fileName) {
                    ZStack(alignment: .bottomTrailing) {
                        Image(uiImage: image)
                            .resizable()
                            .scaledToFill()
                            .frame(width: 54, height: 54)
                            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .strokeBorder(Color(uiColor: .separator).opacity(0.5), lineWidth: 1)
                            )

                        // Mini badge scor pe imagine
                        ZStack {
                            Circle()
                                .fill(Eco.Palette.forPollution(report.pollutionScore))
                                .frame(width: 22, height: 22)
                            Text("\(report.pollutionScore)")
                                .font(.system(size: 9, weight: .black, design: .rounded))
                                .foregroundStyle(.white)
                        }
                        .offset(x: 4, y: 4)
                    }
                } else {
                    ZStack {
                        Circle()
                            .fill(Eco.Palette.forPollution(report.pollutionScore).opacity(0.18))
                            .frame(width: 52, height: 52)

                        Circle()
                            .strokeBorder(Eco.Palette.forPollution(report.pollutionScore).opacity(0.4), lineWidth: 2)
                            .frame(width: 52, height: 52)

                        VStack(spacing: 1) {
                            Text("\(report.pollutionScore)")
                                .font(.system(size: 19, weight: .black, design: .rounded))
                                .foregroundStyle(Eco.Palette.forPollution(report.pollutionScore))
                                .monospacedDigit()
                            Text("AQI")
                                .font(.system(size: 8, weight: .bold))
                                .foregroundStyle(Eco.Palette.forPollution(report.pollutionScore).opacity(0.8))
                        }
                    }
                }

                // Detalii informații: Ce s-a scanat & Cine a scanat & Dată
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(Eco.Palette.pollutionLabel(report.pollutionScore))
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(Color(uiColor: .label))

                        Circle()
                            .fill(Eco.Palette.forPollution(report.pollutionScore))
                            .frame(width: 6, height: 6)
                    }

                    // Ce a scanat
                    HStack(alignment: .top, spacing: 4) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .font(.caption2)
                            .foregroundStyle(.orange)
                            .padding(.top, 2)
                        Text(report.detectionResult.isEmpty ? (isEnglish ? "Waste scan" : "Scanare deșeuri") : report.detectionResult)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Color(uiColor: .label).opacity(0.9))
                            .lineLimit(2)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    // Cine a scanat + Dată
                    HStack(spacing: 4) {
                        Image(systemName: isOwn ? "person.fill" : "person.circle.fill")
                            .font(.caption2)
                            .foregroundStyle(isOwn ? .green : .secondary)
                        let safeAuthor = report.username.safePublicUsername
                        Text(isOwn ? (isEnglish ? "Your scan" : "Scanarea ta") : (safeAuthor.isEmpty || safeAuthor == "eu" ? (isEnglish ? "Community scan" : "Scanare comunitate") : "@\(safeAuthor)"))
                            .font(.caption2)
                            .foregroundStyle(isOwn ? .green : .secondary)
                            .fontWeight(isOwn ? .semibold : .regular)

                        Text("•")
                            .font(.caption2)
                            .foregroundStyle(.secondary)

                        Text(report.timeStamp.formatted(date: .abbreviated, time: .shortened))
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                }

                Spacer(minLength: 4)

                // Buton închidere
                Button {
                    Eco.Haptics.tap(.medium)
                    onDismiss()
                } label: {
                    ZStack {
                        Circle()
                            .fill(Color(uiColor: .tertiarySystemFill))
                            .frame(width: 32, height: 32)

                        Image(systemName: "xmark")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Color(uiColor: .label))
                    }
                    .contentShape(Circle())
                    .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isEnglish ? "Close pollution details" : "Închide detaliu poluare")
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .overlay(
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .strokeBorder(Color(uiColor: .separator).opacity(0.4), lineWidth: 0.8)
                    )
                    .shadow(color: Color.black.opacity(0.18), radius: 16, x: 0, y: 8)
            }

            Image(systemName: "triangle.fill")
                .font(.system(size: 11))
                .rotationEffect(.degrees(180))
                .foregroundStyle(.ultraThinMaterial)
                .offset(y: -2)
                .shadow(color: Color.black.opacity(0.08), radius: 3, x: 0, y: 2)
        }
        .allowsHitTesting(true)
    }
}

// MARK: - Cluster Waste Pin (Aspect autentic de Pin cu tijă continuă centrată, fără linia separată '|')

struct ClusterWastePin: View {
    let score: Int
    let count: Int
    var isSelected: Bool = false
    var hasOwnReport: Bool = false
    var isEscalatedToRed: Bool = false

    private var accent: Color {
        if isEscalatedToRed {
            return Color(uiColor: .systemRed)
        }
        return Eco.Palette.forPollution(score)
    }

    private var headSize: CGFloat { isSelected ? 44 : 38 }

    var body: some View {
        ZStack(alignment: .bottom) {
            // Tija + Punctul de contact (sub capul circular)
            VStack(spacing: 0) {
                // Spațiu rezervat pentru capul circular
                Color.clear.frame(width: headSize, height: headSize)

                // Tijă verticală continuă — fără gap față de cerc
                ZStack(alignment: .bottom) {
                    RoundedRectangle(cornerRadius: 1.5)
                        .fill((hasOwnReport || isEscalatedToRed) ? Color.white : accent)
                        .frame(width: 2.5, height: isSelected ? 12 : 9)
                        .shadow(color: .black.opacity(0.15), radius: 1, x: 0, y: 1)

                    // Punct de contact la sol
                    Ellipse()
                        .fill(Color.black.opacity(0.20))
                        .frame(width: isSelected ? 10 : 8, height: isSelected ? 3.5 : 2.5)
                        .blur(radius: 0.6)
                        .offset(y: 1)
                }
            }

            // Capul circular (deasupra tijei)
            ZStack(alignment: .center) {
                Circle()
                    .strokeBorder(accent.opacity(isSelected ? 0.85 : 0.6), lineWidth: isSelected ? 3 : 2.5)
                    .shadow(color: accent.opacity(isSelected ? 0.6 : 0.35), radius: isSelected ? 10 : 5, x: 0, y: 2)

                Circle()
                    .fill(
                        hasOwnReport || isEscalatedToRed
                            ? LinearGradient(colors: [accent, accent.opacity(0.85)], startPoint: .topLeading, endPoint: .bottomTrailing)
                            : LinearGradient(colors: [accent.opacity(0.25), accent.opacity(0.15)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    )
                    .padding(3)

                Text("\(score)")
                    .font(.system(size: isSelected ? 14 : 12, weight: .black, design: .rounded))
                    .foregroundStyle((hasOwnReport || isEscalatedToRed) ? .white : accent)
                    .monospacedDigit()
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
            }
            .frame(width: headSize, height: headSize)
            .overlay(alignment: .topTrailing) {
                ZStack {
                    Circle()
                        .fill(Color(uiColor: .systemOrange))
                        .shadow(color: .black.opacity(0.3), radius: 2, x: 0, y: 1)

                    Text("\(count)")
                        .font(.system(size: isSelected ? 10 : 9, weight: .black, design: .rounded))
                        .foregroundStyle(.white)
                        .monospacedDigit()
                        .lineLimit(1)
                }
                .frame(width: isSelected ? 19 : 16, height: isSelected ? 19 : 16)
                .offset(x: 4, y: -4)
            }
            // Capul stă deasupra tijei; offset-ul aliniază baza cercului exact la vârful tijei
            .offset(y: -(isSelected ? 12 : 9) - (isSelected ? 3.5 : 2.5) / 2)
        }
        .frame(minWidth: 44, minHeight: 48, alignment: .bottom)
        .contentShape(Rectangle())
        .scaleEffect(isSelected ? 1.12 : 1.0, anchor: .bottom)
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: isSelected)
    }
}

// MARK: - Cluster Callout

struct ClusterCallout: View {
    let pin: ClusteredReportPin
    var currentUsername: String = ""
    let onDismiss: () -> Void
    let onExpand: (EnvReport) -> Void

    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private func isOwnReport(_ report: EnvReport) -> Bool {
        let u = currentUsername.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let uSafe = currentUsername.safePublicUsername.lowercased()
        let rU = report.username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if !u.isEmpty && (rU == u || (!uSafe.isEmpty && rU == uSafe)) { return true }
        if rU == "eu" || rU.isEmpty { return true }
        return false
    }

    var body: some View {
        VStack(spacing: 0) {
            // Header row
            HStack {
                // Cluster badge
                ZStack {
                    Circle()
                        .fill(Eco.Palette.forPollution(pin.averagePollutionScore).opacity(0.18))
                        .frame(width: 52, height: 52)
                    Circle()
                        .strokeBorder(Eco.Palette.forPollution(pin.averagePollutionScore).opacity(0.4), lineWidth: 2)
                        .frame(width: 52, height: 52)
                    VStack(spacing: 1) {
                        Text("\(pin.averagePollutionScore)")
                            .font(.system(size: 18, weight: .black, design: .rounded))
                            .foregroundStyle(Eco.Palette.forPollution(pin.averagePollutionScore))
                            .monospacedDigit()
                        Text(isEnglish ? "avg" : "med")
                            .font(.system(size: 8, weight: .bold))
                            .foregroundStyle(Eco.Palette.forPollution(pin.averagePollutionScore).opacity(0.8))
                    }
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text(isEnglish ? "\(pin.count) nearby scans" : "\(pin.count) scanări grupate")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(Color(uiColor: .label))
                    Text(isEnglish ? "Tap a scan to see what was scanned" : "Atinge o scanare pentru detalii complete")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Spacer(minLength: 8)

                // Close
                Button {
                    Eco.Haptics.tap(.medium)
                    onDismiss()
                } label: {
                    ZStack {
                        Circle()
                            .fill(Color(uiColor: .tertiarySystemFill))
                            .frame(width: 32, height: 32)
                        Image(systemName: "xmark")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Color(uiColor: .label))
                    }
                    .contentShape(Circle())
                    .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16)
            .padding(.top, 14)
            .padding(.bottom, 8)

            Divider().padding(.horizontal, 16)

            // Per-report rows (max 5 shown to keep callout compact)
            VStack(spacing: 0) {
                ForEach(Array(pin.reports.prefix(5))) { report in
                    Button {
                        Eco.Haptics.tap(.light)
                        onExpand(report)
                    } label: {
                        HStack(spacing: 10) {
                            // Mini thumbnail sau mini score badge
                            if let fileName = report.imageFileName, let image = DatasetManager.loadImage(fileName: fileName) {
                                Image(uiImage: image)
                                    .resizable()
                                    .scaledToFill()
                                    .frame(width: 32, height: 32)
                                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                            } else {
                                ZStack {
                                    Circle()
                                        .fill(Eco.Palette.forPollution(report.pollutionScore))
                                        .frame(width: 28, height: 28)
                                    Text("\(report.pollutionScore)")
                                        .font(.system(size: 10, weight: .black, design: .rounded))
                                        .foregroundStyle(.white)
                                        .monospacedDigit()
                                }
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text(report.detectionResult.isEmpty ? (isEnglish ? "Waste scan" : "Scanare deșeuri") : report.detectionResult)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(Color(uiColor: .label))
                                    .lineLimit(1)

                                HStack(spacing: 4) {
                                    let own = isOwnReport(report)
                                    let safeAuthor = report.username.safePublicUsername
                                    Text(own ? (isEnglish ? "Your scan" : "Scanarea ta") : (safeAuthor.isEmpty || safeAuthor == "eu" ? (isEnglish ? "Community" : "Comunitate") : "@\(safeAuthor)"))
                                        .font(.caption2)
                                        .foregroundStyle(own ? .green : .secondary)
                                        .fontWeight(own ? .semibold : .regular)

                                    Text("•")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)

                                    Text(report.timeStamp.formatted(date: .abbreviated, time: .shortened))
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .layoutPriority(1)

                            Spacer()

                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)

                    if report.id != pin.reports.prefix(5).last?.id {
                        Divider().padding(.leading, 54)
                    }
                }

                if pin.reports.count > 5 {
                    Text(isEnglish ? "+\(pin.reports.count - 5) more scans in this area" : "+\(pin.reports.count - 5) scanări în plus în zonă")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                }
            }
            .padding(.bottom, 8)
        }
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(Color(uiColor: .separator).opacity(0.4), lineWidth: 0.8)
                )
                .shadow(color: Color.black.opacity(0.18), radius: 16, x: 0, y: 8)
        }
        .allowsHitTesting(true)
    }
}

// MARK: - Profil

struct ProfilView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appTheme") private var storedTheme: String = AppTheme.system.rawValue
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"

    private var isEnglish: Bool { storedLanguage == "en" }
    @State private var showSignOutConfirm = false
    @State private var showDeleteAccountConfirm = false
    @State private var selectedPhotoItem: PhotosPickerItem? = nil
    @State private var showRemovePhotoConfirm = false
    @State private var showCopiedAlert = false
    @State private var showShakeModal = false
    @AppStorage("scoreRecalcVersion") private var scoreRecalcVersion: String = ""
    private var currentAppVersion: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
        + "." +
        (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "")
    }

    private var currentThemeDisplayName: String {
        (AppTheme(rawValue: storedTheme) ?? .system).displayName(isEnglish: isEnglish)
    }

    private var currentThemeIcon: String {
        (AppTheme(rawValue: storedTheme) ?? .system).icon
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    header
                    // TODO: Prieteni — ascuns temporar până când funcționalitatea e completă
//                    NavigationLink {
//                        FriendsView()
//                    } label: {
//                        HStack(spacing: 12) {
//                            Image(systemName: "person.2.fill")
//                                .font(.system(size: 17, weight: .semibold))
//                                .foregroundStyle(.green)
//                                .frame(width: 40, height: 40)
//                                .background(Color.green.opacity(0.12), in: RoundedRectangle(cornerRadius: 13))
//                            VStack(alignment: .leading, spacing: 3) {
//                                Text(isEnglish ? "Friends & location" : "Prieteni și locație")
//                                    .font(.subheadline.weight(.semibold))
//                                    .foregroundStyle(.primary)
//                                Text(isEnglish ? "\(model.friends.count) friends" : "\(model.friends.count) prieteni")
//                                    .font(.caption)
//                                    .foregroundStyle(.secondary)
//                            }
//                            Spacer()
//                            Image(systemName: "chevron.right")
//                                .font(.caption.weight(.bold))
//                                .foregroundStyle(.tertiary)
//                        }
//                        .padding(14)
//                        .contentShape(Rectangle())
//                    }
//                    .buttonStyle(.plain)
//                    .ecoGlassCard(cornerRadius: 20, tint: Color.green.opacity(0.04))
//                    .padding(.horizontal, Eco.Spacing.xl)
                    settingsSection
                    signOutButton
                    deleteAccountButton
                }
                .task {
                    // Recalculare automată la prima intrare după fiecare update
                    let ver = currentAppVersion
                    guard scoreRecalcVersion != ver else { return }
                    _ = model.recalculateScore()
                    scoreRecalcVersion = ver
                }
                .padding(.bottom, 28)
            }
            .scrollIndicators(.hidden)
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            .navigationTitle(isEnglish ? "Profile" : "Profil")

            .onChange(of: selectedPhotoItem) { _, newItem in
                Task {
                    guard let newItem else { return }
                    if let data = try? await newItem.loadTransferable(type: Data.self),
                       let uiImage = UIImage(data: data),
                       let compressed = uiImage.jpegData(compressionQuality: 0.85) {
                        await MainActor.run {
                            withAnimation(Eco.Motion.standard) {
                                model.profileImageData = compressed
                            }
                        }
                    }
                }
            }
            .confirmationDialog(
                isEnglish ? "Profile photo options" : "Opțiuni fotografie de profil",
                isPresented: $showRemovePhotoConfirm,
                titleVisibility: .visible
            ) {
                Button(isEnglish ? "Delete photo" : "Șterge fotografia", role: .destructive) {
                    withAnimation(Eco.Motion.standard) {
                        model.profileImageData = nil
                        selectedPhotoItem = nil
                    }
                }
                Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) {}
            }
            .sheet(isPresented: $showShakeModal) {
                NearbyFriendPairingView(username: model.username) { friend in
                    await model.addNearbyFriend(username: friend)
                }
            }
        }
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 16) {

            // ── Coloana stângă: Avatar (tappable) + Identitate ──
            PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                VStack(spacing: 10) {
                    ZStack(alignment: .bottomTrailing) {
                        Group {
                            if let data = model.profileImageData, let uiImage = UIImage(data: data) {
                                Image(uiImage: uiImage)
                                    .resizable()
                                    .scaledToFill()
                            } else {
                                ZStack {
                                    Circle()
                                        .fill(Color(uiColor: .systemGray6))
                                    Image(systemName: "person.fill")
                                        .font(.system(size: 34, weight: .medium))
                                        .foregroundStyle(Color(uiColor: .systemGray2))
                                        .symbolRenderingMode(.hierarchical)
                                }
                            }
                        }
                        .frame(width: 78, height: 78)
                        .clipShape(Circle())
                        .overlay(
                            Circle()
                                .stroke(Color(uiColor: .separator), lineWidth: 1)
                        )

                        // Badges cameră
                        ZStack {
                            Circle()
                                .fill(Color(uiColor: .systemGray4))
                                .frame(width: 26, height: 26)
                                .overlay(Circle().stroke(Color(uiColor: .systemGroupedBackground), lineWidth: 2))
                            Image(systemName: "camera.fill")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundStyle(Color(uiColor: .label))
                        }
                    }
                    .contextMenu {
                        if model.profileImageData != nil {
                            Button(role: .destructive) {
                                showRemovePhotoConfirm = true
                            } label: {
                                Label(isEnglish ? "Delete photo" : "Șterge poza", systemImage: "trash")
                            }
                        }
                    }

                    VStack(spacing: 3) {
                        Text(!model.firstName.isEmpty ? model.firstName : (!model.username.isEmpty ? model.username : (isEnglish ? "User" : "Utilizator")))
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(Color(uiColor: .label))
                            .multilineTextAlignment(.center)
                            .lineLimit(2)

                        if !model.username.isEmpty {
                            Text("@\(model.username)")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .buttonStyle(.plain)
            .frame(maxWidth: 110)

            // ── Coloana dreaptă: Grid de statistici 2×2 ──
            LazyVGrid(
                columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                spacing: 10
            ) {
                compactStatCell(
                    value: "\(model.scannedZones.count)",
                    label: isEnglish ? "Zones" : "Zone",
                    icon: "mappin.and.ellipse",
                    color: .green
                )
                compactStatCell(
                    value: String(format: "%.1f", model.ecoScore),
                    label: "Eco Score",
                    icon: "leaf.fill",
                    color: .mint
                )
                compactStatCell(
                    value: "\(model.points)",
                    label: isEnglish ? "Points" : "Puncte",
                    icon: "star.fill",
                    color: .orange
                )
                compactStatCell(
                    value: "\(model.monthlyDelta)",
                    label: isEnglish ? "This month" : "Luna aceasta",
                    icon: "calendar.badge.checkmark",
                    color: .blue
                )
            }
            .frame(maxWidth: .infinity)
        }
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, 8)
        .padding(.bottom, 4)
    }

    private func compactStatCell(value: String, label: String, icon: String, color: Color) -> some View {
        VStack(spacing: 6) {
            Image(systemName: icon)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(color)
                .symbolRenderingMode(.hierarchical)
                .frame(width: 30, height: 30)
                .background(Circle().fill(color.opacity(0.12)))

            Text(value)
                .font(.system(size: 18, weight: .bold, design: .rounded))
                .foregroundStyle(Color(uiColor: .label))
                .contentTransition(.numericText())
                .monospacedDigit()
                .minimumScaleFactor(0.7)
                .lineLimit(1)

            Text(label)
                .font(.system(size: 10, weight: .medium))
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .padding(.horizontal, 6)
        .ecoGlassCard(cornerRadius: 16, tint: nil)
    }


    private var stats: some View {
        HStack(spacing: 14) {
            statCard(value: "\(model.scannedZones.count)", label: isEnglish ? "Scanned zones" : "Zone scanate", icon: "mappin.and.ellipse")
            statCard(value: String(format: "%.1f", model.ecoScore), label: isEnglish ? "Eco score" : "Eco score", icon: "leaf.fill")
        }
        .padding(.horizontal, Eco.Spacing.xl)
    }

    private func statCard(value: String, label: String, icon: String) -> some View {
        VStack(spacing: 9) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(.green)
                .symbolRenderingMode(.hierarchical)
                .frame(width: 36, height: 36)
                .accessibilityHidden(true)
                .background(
                    Circle().fill(Color.green.opacity(0.10))
                )

            Text(value)
                .font(.system(size: 24, weight: .bold, design: .rounded))
                .contentTransition(.numericText())
                .monospacedDigit()

            Text(label)
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 18)
        .ecoGlassCard(cornerRadius: 20, tint: nil)
    }



    private var friendsAndReferralSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            // Header
            HStack(alignment: .center) {
                HStack(spacing: 8) {
                    Image(systemName: "person.2.fill")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(.green)
                    Text(isEnglish ? "Invite a Friend" : "Invită un prieten")
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(Color(uiColor: .label))
                }

                Spacer()

                Text(isEnglish ? "+5 pts each" : "+5 pct fiecare")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.green)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(Color.green.opacity(0.12)))
            }

            Text(isEnglish
                ? "Share your invite link with friends. You both receive 5 points when they join."
                : "Trimite codul tău prietenilor. Primiți amândoi câte 5 puncte când își creează cont.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineSpacing(2)

            // Apple Pass-style Referral Card
            let userCode = !model.username.isEmpty ? model.username : "blob"
            let shareMsg = isEnglish
                ? "Join me on Blob! Let's protect the environment together. Use my code @\(userCode) for +5 bonus points!"
                : "Alătură-te pe Blob! Protejăm mediul împreună. Folosește codul meu @\(userCode) pentru +5 puncte bonus!"

            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(isEnglish ? "INVITATION CODE" : "COD DE INVITAȚIE")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(.secondary)
                            .tracking(0.8)

                        Text("@\(userCode)")
                            .font(.system(size: 18, weight: .bold, design: .rounded))
                            .foregroundStyle(Color(uiColor: .label))
                    }

                    Spacer()

                    // Copy action button
                    Button {
                        Eco.Haptics.tap(.light)
                        UIPasteboard.general.string = userCode
                        withAnimation(Eco.Motion.standard) {
                            showCopiedAlert = true
                        }
                        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
                            withAnimation(Eco.Motion.standard) {
                                showCopiedAlert = false
                            }
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: showCopiedAlert ? "checkmark" : "doc.on.doc")
                                .font(.system(size: 11, weight: .semibold))
                            Text(showCopiedAlert ? (isEnglish ? "Copied" : "Copiat") : (isEnglish ? "Copy" : "Copiază"))
                                .font(.caption.weight(.semibold))
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(
                            Capsule()
                                .fill(showCopiedAlert ? Color.green.opacity(0.18) : Color(uiColor: .tertiarySystemFill))
                        )
                        .foregroundStyle(showCopiedAlert ? Color.green : Color(uiColor: .label))
                    }
                    .buttonStyle(.plain)

                    // Native ShareLink button
                    ShareLink(item: shareMsg) {
                        HStack(spacing: 5) {
                            Image(systemName: "square.and.arrow.up")
                                .font(.system(size: 12, weight: .semibold))
                            Text(isEnglish ? "Share" : "Trimite")
                                .font(.caption.weight(.semibold))
                        }
                        .padding(.horizontal, 13)
                        .padding(.vertical, 7)
                        .background(Capsule().fill(Color.green))
                        .foregroundStyle(.white)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemFill).opacity(0.55))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(Color(uiColor: .separator).opacity(0.25), lineWidth: 0.8)
            )

            // Apple-style Quick Action Row: Shake to Share
            Button {
                Eco.Haptics.tap(.medium)
                showShakeModal = true
            } label: {
                HStack(spacing: 12) {
                    ZStack {
                        Circle()
                            .fill(Color.green.opacity(0.12))
                            .frame(width: 36, height: 36)
                        Image(systemName: "iphone.gen3.radiowaves.left.and.right")
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(.green)
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        Text(isEnglish ? "Shake to Add Nearby Friend" : "Scutură pentru a adăuga un prieten")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(Color(uiColor: .label))
                        Text(isEnglish ? "Open this on both phones, bring them close, then shake together" : "Deschideți pe ambele telefoane, apropiați-le și scuturați simultan")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Spacer()

                    Image(systemName: "chevron.right")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(.tertiary)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Color(uiColor: .tertiarySystemFill).opacity(0.35))
                )
            }
            .buttonStyle(.plain)

            // Invited Friends
            if !model.invitedFriends.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text(isEnglish ? "Invited Friends (\(model.invitedFriends.count))" : "Prieteni invitați (\(model.invitedFriends.count))")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text("+\(model.invitedFriends.count * 5) \(isEnglish ? "pts earned" : "pct câștigate")")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.green)
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(model.invitedFriends, id: \.self) { friend in
                                HStack(spacing: 6) {
                                    Circle()
                                        .fill(Color.green.opacity(0.18))
                                        .frame(width: 24, height: 24)
                                        .overlay(
                                            Text(String(friend.prefix(1)).uppercased())
                                                .font(.system(size: 11, weight: .bold))
                                                .foregroundStyle(.green)
                                        )
                                    Text("@\(friend)")
                                        .font(.caption.weight(.medium))
                                        .foregroundStyle(Color(uiColor: .label))
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(
                                    Capsule()
                                        .fill(Color(uiColor: .tertiarySystemFill).opacity(0.7))
                                )
                            }
                        }
                    }
                }
                .padding(.top, 4)
            }
        }
        .padding(18)
        .ecoGlassCard(cornerRadius: 22, tint: Color.green.opacity(0.04))
        .padding(.horizontal, Eco.Spacing.xl)
    }

    private var settingsSection: some View {
        VStack(spacing: 0) {
            NavigationLink {
                AppearanceSettingsView()
            } label: {
                ActivityRow(icon: currentThemeIcon, title: isEnglish ? "Appearance" : "Aspect", value: currentThemeDisplayName)
            }
            .buttonStyle(.plain)

            Divider().padding(.leading, 62)

            NavigationLink {
                NotificationSettingsView()
            } label: {
                ActivityRow(icon: "bell.fill", title: isEnglish ? "Notifications" : "Notificări", value: "")
            }
            .buttonStyle(.plain)

            Divider().padding(.leading, 62)

            NavigationLink {
                PrivacyView()
            } label: {
                ActivityRow(icon: "lock.fill", title: isEnglish ? "Privacy" : "Confidențialitate", value: "")
            }
            .buttonStyle(.plain)

            Divider().padding(.leading, 62)

            NavigationLink {
                HelpView()
            } label: {
                ActivityRow(icon: "questionmark.circle.fill", title: isEnglish ? "Help" : "Ajutor", value: "")
            }
            .buttonStyle(.plain)
        }
        .ecoGlassCard(cornerRadius: 20, tint: nil)
        .padding(.horizontal, Eco.Spacing.xl)
    }

    private var signOutButton: some View {
        Button(role: .destructive) {
            Eco.Haptics.tap(.medium)
            showSignOutConfirm = true
        } label: {
            HStack(spacing: 8) {
                Image(systemName: "rectangle.portrait.and.arrow.right")
                    .font(.system(size: 15, weight: .semibold))
                Text(isEnglish ? "Sign Out" : "Deconectare")
                    .font(.body.weight(.semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .foregroundStyle(Color(uiColor: .systemRed))
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(Color(uiColor: .systemRed).opacity(0.12))
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .stroke(Color(uiColor: .systemRed).opacity(0.28), lineWidth: 1)
                    )
            )
        }
        .buttonStyle(.plain)
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, 4)
        .confirmationDialog(
            isEnglish ? "Are you sure you want to sign out?" : "Sigur vrei să te deconectezi?",
            isPresented: $showSignOutConfirm,
            titleVisibility: .visible
        ) {
            Button(isEnglish ? "Erase data and sign out" : "Șterge datele și deconectează-te", role: .destructive) {
                withAnimation(Eco.Motion.standard) { model.signOut() }
            }
            Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) {}
        } message: {
            Text(isEnglish ? "This action erases all scanned zones and local history. It cannot be undone." : "Această acțiune șterge toate zonele scanate și istoricul local. Nu poate fi anulată.")
        }
    }

    // MARK: - Delete Account Button

    private var deleteAccountButton: some View {
        Button(role: .destructive) {
            Eco.Haptics.tap(.heavy)
            showDeleteAccountConfirm = true
        } label: {
            HStack(spacing: 8) {
                Image(systemName: "trash.fill")
                    .font(.system(size: 15, weight: .semibold))
                Text(isEnglish ? "Delete Account" : "Șterge contul")
                    .font(.body.weight(.semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .foregroundStyle(.white)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(Color(uiColor: .systemRed))
            )
        }
        .buttonStyle(.plain)
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, -8)
        .confirmationDialog(
            isEnglish ? "Delete account permanently?" : "Șterge contul permanent?",
            isPresented: $showDeleteAccountConfirm,
            titleVisibility: .visible
        ) {
            Button(isEnglish ? "Delete account permanently" : "Șterge contul definitiv", role: .destructive) {
                withAnimation(Eco.Motion.standard) { model.deleteAccount() }
            }
            Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) {}
        } message: {
            Text(isEnglish
                ? "All your data (scanned zones, points, rewards, profile) will be permanently deleted and cannot be recovered. This action is irreversible."
                : "Toate datele tale (zone scanate, puncte, recompense, profil) vor fi șterse definitiv și nu pot fi recuperate. Această acțiune este ireversibilă.")
        }
    }
}

// MARK: - Friends

struct FriendsView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage = "ro"
    @State private var usernameToFind = ""
    @State private var lookupMessage: String?
    @State private var isSearching = false
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        List {
            Section(isEnglish ? "Find someone" : "Găsește un utilizator") {
                HStack(spacing: 10) {
                    Image(systemName: "at")
                        .foregroundStyle(.secondary)
                    TextField(isEnglish ? "Username" : "Nume de utilizator", text: $usernameToFind)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.search)
                        .onChange(of: usernameToFind) { _, newValue in
                            if newValue.contains(" ") {
                                usernameToFind = newValue.sanitizedUsername
                            }
                        }
                        .onSubmit { Task { await sendRequest() } }
                    Button {
                        Task { await sendRequest() }
                    } label: {
                        if isSearching { ProgressView() }
                        else { Text(isEnglish ? "Request" : "Solicită") }
                    }
                    .disabled(isSearching || usernameToFind.sanitizedUsername.isEmpty)
                }
                if let lookupMessage {
                    Text(lookupMessage)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }

            Section(isEnglish ? "Requests" : "Cereri primite") {
                if model.incomingFriendRequests.isEmpty {
                    Text(isEnglish ? "No pending requests" : "Nu ai cereri în așteptare")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(model.incomingFriendRequests) { request in
                        HStack {
                            Label("@\(request.fromUser)", systemImage: "person.crop.circle.badge.plus")
                            Spacer()
                            Button(isEnglish ? "Accept" : "Acceptă") {
                                Task { await model.respondToFriendRequest(request, accept: true) }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.green)
                            Button(isEnglish ? "Decline" : "Refuză", role: .destructive) {
                                Task { await model.respondToFriendRequest(request, accept: false) }
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
            }

            Section(isEnglish ? "Friends" : "Prieteni") {
                if model.friends.isEmpty {
                    Text(isEnglish ? "Your accepted friends will appear here." : "Prietenii acceptați vor apărea aici.")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(model.friends.sorted { $0.username < $1.username }) { friend in
                        HStack(spacing: 12) {
                            Image(systemName: "person.crop.circle.fill")
                                .font(.title2)
                                .foregroundStyle(.green)
                            VStack(alignment: .leading, spacing: 3) {
                                Text("@\(friend.username.safePublicUsername)").font(.headline)
                                if let location = model.friendLocations[friend.username.sanitizedUsername] {
                                    Text(isEnglish ? "Location shared · updated \(location.updatedAt?.formatted(date: .abbreviated, time: .shortened) ?? "recently")" : "Locație partajată · actualizată \(location.updatedAt?.formatted(date: .abbreviated, time: .shortened) ?? "recent")")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                } else {
                                    Text(isEnglish ? "Location not shared" : "Locația nu este partajată")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            if model.friendLocations[friend.username.sanitizedUsername] != nil {
                                Image(systemName: "location.fill").foregroundStyle(.green)
                            }
                        }
                    }
                }
            }

            Section(isEnglish ? "Your location" : "Locația ta") {
                Toggle(isEnglish ? "Share my location" : "Partajează locația mea", isOn: Binding(
                    get: { model.isSharingLocation },
                    set: { enabled in Task { await model.setLocationSharing(enabled) } }
                ))
                Text(isEnglish
                     ? "Location sharing is off by default. Coordinates are stored in the app's CloudKit public database and can be read by anyone with access to that database. Turn it on only if you agree."
                     : "Partajarea este oprită implicit. Coordonatele sunt stocate în baza de date publică CloudKit a aplicației și pot fi citite de oricine are acces la această bază. Activeaz-o doar dacă ești de acord.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            if let error = model.friendsErrorMessage {
                Section {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .font(.footnote)
                        .foregroundStyle(.orange)
                }
            }
        }
        .navigationTitle(isEnglish ? "Friends" : "Prieteni")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            await model.refreshFriendData()
        }
        .refreshable { await model.refreshFriendData() }
    }

    @MainActor
    private func sendRequest() async {
        let target = usernameToFind.sanitizedUsername
        guard !target.isEmpty else { return }
        isSearching = true
        defer { isSearching = false }
        do {
            await CloudKitService.shared.checkAccountStatus()
            guard let registered = try await CloudKitService.shared.findRegisteredUser(username: target) else {
                lookupMessage = isEnglish ? "No account found for that username." : "Nu am găsit un cont cu acest nume."
                return
            }
            guard await model.sendFriendRequest(to: registered) else {
                lookupMessage = model.friendsErrorMessage ?? (isEnglish ? "Request could not be sent." : "Cererea nu a putut fi trimisă.")
                return
            }
            lookupMessage = isEnglish ? "Request sent to @\(registered)." : "Cerere trimisă către @\(registered)."
            usernameToFind = ""
        } catch {
            lookupMessage = error.localizedDescription
        }
    }
}

// MARK: - Settings Detail Screens

struct AppearanceSettingsView: View {
    @AppStorage("appTheme") private var storedTheme: String = AppTheme.system.rawValue
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @AppStorage("useLiquidGlass") private var useLiquidGlass: Bool = true
    private var isEnglish: Bool { storedLanguage == "en" }

    var currentTheme: AppTheme {
        AppTheme(rawValue: storedTheme) ?? .system
    }

    var body: some View {
        List {
            Section {
                ForEach(AppTheme.allCases) { theme in
                    Button {
                        Eco.Haptics.tap(.light)
                        withAnimation(Eco.Motion.standard) {
                            storedTheme = theme.rawValue
                        }
                    } label: {
                        HStack(spacing: 14) {
                            Image(systemName: theme.icon)
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(theme == .system ? .blue : (theme == .light ? .orange : .purple))
                                .frame(width: 28, height: 28)

                            Text(theme.displayName(isEnglish: isEnglish))
                                .font(.body)
                                .foregroundStyle(Color(uiColor: .label))

                            Spacer()

                            if currentTheme == theme {
                                Image(systemName: "checkmark")
                                    .font(.system(size: 14, weight: .bold))
                                    .foregroundStyle(.green)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            } header: {
                Text(isEnglish ? "Appearance" : "Mod afișare")
            } footer: {
                Text(isEnglish ? "The Automatic option adapts the interface according to your device's Settings." : "Opțiunea „Automat” adaptează interfața în funcție de configurarea din Setările dispozitivului tău.")
            }

            // Liquid Glass toggle — only on iOS 18+
            if #available(iOS 18, *) {
                Section {
                    Toggle(isOn: $useLiquidGlass) {
                        Label {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Liquid Glass")
                                    .font(.body)
                                    .foregroundStyle(Color(uiColor: .label))
                                Text(isEnglish ? "Translucent, dynamic surfaces" : "Suprafețe translucide și dinamice")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        } icon: {
                            Image(systemName: "sparkles")
                                .foregroundStyle(.blue)
                        }
                    }
                    .onChange(of: useLiquidGlass) { _, _ in Eco.Haptics.tap(.light) }
                } header: {
                    Text(isEnglish ? "Visual Style" : "Stil vizual")
                } footer: {
                    Text(isEnglish
                        ? "Liquid Glass uses real-time translucency. Disable for a solid, high-contrast interface or on older devices."
                        : "Liquid Glass folosește transluciditate în timp real. Dezactivează pentru o interfață solidă și contrastantă sau pe dispozitive mai vechi."
                    )
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Appearance" : "Aspect")
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - Nearby shake pairing sheet

struct NearbyFriendPairingView: View {
    let username: String
    let onPair: (String) async -> Bool

    @Environment(\.dismiss) private var dismiss
    @AppStorage("appLanguage") private var storedLanguage = "ro"
    @StateObject private var pairing = NearbyFriendPairing()
    @State private var isSavingFriend = false
    @State private var completionMessage: String?
    private var isEnglish: Bool { storedLanguage == "en" }

    private var statusText: String {
        if let error = pairing.errorMessage ?? completionMessage { return error }
        if let friend = pairing.matchedUsername {
            if pairing.isReadyToFinish { return isEnglish ? "Both of you confirmed. Adding @\(friend)…" : "Ați confirmat amândoi. Îl adăugăm pe @\(friend)…" }
            if pairing.localAccepted { return isEnglish ? "Waiting for @\(friend) to confirm on their phone…" : "Așteptăm confirmarea lui @\(friend) pe celălalt telefon…" }
            return isEnglish ? "Found @\(friend)! Confirm on both phones to add each other." : "L-am găsit pe @\(friend)! Confirmați pe ambele telefoane pentru a vă adăuga."
        }
        if pairing.connected {
            if pairing.hasShaken {
                return isEnglish ? "Your shake was detected. Waiting for the other phone to shake too." : "Am detectat shake-ul tău. Așteptăm ca și celălalt telefon să fie scuturat."
            }
            return isEnglish ? "Phones are connected. Shake both phones at the same time." : "Telefoanele s-au conectat. Scuturați-le simultan."
        }
        return isEnglish
            ? "Searching nearby. Keep this screen open on both phones with Wi-Fi and Bluetooth on."
            : "Căutăm telefoane apropiate. Păstrați acest ecran deschis pe ambele telefoane și activați Wi-Fi și Bluetooth."
    }

    var body: some View {
        VStack(spacing: 20) {
            Image(systemName: pairing.matchedUsername == nil ? "iphone.radiowaves.left.and.right" : "person.2.fill")
                .font(.system(size: 42, weight: .medium))
                .foregroundStyle(.green)
                .symbolEffect(.pulse, options: .repeating, isActive: pairing.matchedUsername == nil)

            Text(isEnglish ? "Add a nearby friend" : "Adaugă un prieten din apropiere")
                .font(.title2.weight(.bold))

            Text(statusText)
                .font(.body)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            if pairing.matchedUsername != nil && !pairing.localAccepted {
                Button {
                    pairing.acceptPairing()
                } label: {
                    Label(isEnglish ? "Confirm friend" : "Confirmă prietenia", systemImage: "person.crop.circle.badge.checkmark")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(.green)
                .disabled(isSavingFriend)
            }

            if pairing.isReadyToFinish, completionMessage != nil, !isSavingFriend,
               let friend = pairing.matchedUsername {
                Button(isEnglish ? "Retry saving" : "Reîncearcă salvarea") {
                    isSavingFriend = true
                    Task {
                        let saved = await onPair(friend)
                        isSavingFriend = false
                        if saved { dismiss() }
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(.green)
            }

            if pairing.matchedUsername == nil && !pairing.hasShaken {
                Label(isEnglish ? "Shake now" : "Scutură acum", systemImage: "hand.draw.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.green)
            }

            Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) { dismiss() }
                .padding(.top, 4)
        }
        .padding(28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onDeviceShake { pairing.registerShake() }
        .task { pairing.start(username: username) }
        .onDisappear { pairing.stop() }
        .onChange(of: pairing.isReadyToFinish) { _, isReady in
            guard isReady, let friend = pairing.matchedUsername, !isSavingFriend else { return }
            isSavingFriend = true
            Task {
                let saved = await onPair(friend)
                isSavingFriend = false
                if saved {
                    dismiss()
                } else {
                    completionMessage = isEnglish ? "Could not save this friendship. Check iCloud and retry." : "Nu am putut salva prietenia. Verifică iCloud și încearcă din nou."
                }
            }
        }
        .presentationDetents([.medium])
        .presentationDragIndicator(.visible)
    }
}

// MARK: - Shake Referral Sheet

struct ShakeReferralSheet: View {
    let username: String
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }
    @State private var hasCopied = false
    @State private var isAnimating = false

    private var referralCode: String {
        !username.isEmpty ? username : "blob"
    }

    var body: some View {
        VStack(spacing: 0) {
            // Icon
            ZStack {
                Circle()
                    .fill(Color.green.opacity(0.1))
                    .frame(width: 64, height: 64)
                    .overlay(
                        Circle()
                            .strokeBorder(Color.green.opacity(0.22), lineWidth: 1)
                    )
                Image(systemName: "person.2.fill")
                    .font(.system(size: 26, weight: .semibold))
                    .foregroundStyle(.green)
                    .offset(x: isAnimating ? 1 : -1)
                    .animation(
                        .easeInOut(duration: 0.18)
                        .repeatCount(5, autoreverses: true)
                        .delay(0.2),
                        value: isAnimating
                    )
            }
            .padding(.top, 24)
            .padding(.bottom, 14)

            // Texts
            VStack(spacing: 5) {
                Text(isEnglish ? "Invite a Friend" : "Invită un prieten")
                    .font(.title3.weight(.bold))
                    .multilineTextAlignment(.center)
                Text(isEnglish
                    ? "You both get 5 points when they join Blob."
                    : "Primiți amândoi câte 5 puncte când își face cont.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 24)
            }
            .padding(.bottom, 22)

            // Invite Pass Card
            VStack(alignment: .leading, spacing: 14) {
                // Label row
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(isEnglish ? "YOUR CODE" : "CODUL TĂU")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(.secondary)
                            .tracking(1.0)

                        Text("@\(referralCode)")
                            .font(.system(size: 22, weight: .bold, design: .rounded))
                            .foregroundStyle(Color(uiColor: .label))
                    }

                    Spacer()

                    // Copy button
                    Button {
                        Eco.Haptics.tap(.light)
                        UIPasteboard.general.string = referralCode
                        withAnimation(Eco.Motion.standard) { hasCopied = true }
                        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                            withAnimation(Eco.Motion.standard) { hasCopied = false }
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: hasCopied ? "checkmark" : "doc.on.doc")
                                .font(.system(size: 12, weight: .semibold))
                            Text(hasCopied
                                ? (isEnglish ? "Copied" : "Copiat")
                                : (isEnglish ? "Copy" : "Copiază"))
                                .font(.subheadline.weight(.semibold))
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .background(
                            Capsule()
                                .fill(hasCopied
                                    ? Color.green
                                    : (colorScheme == .dark
                                        ? Color.white.opacity(0.18)
                                        : Color(uiColor: .tertiarySystemFill)))
                        )
                        .overlay(
                            Capsule()
                                .strokeBorder(
                                    hasCopied
                                        ? Color.green.opacity(0.4)
                                        : (colorScheme == .dark
                                            ? Color.white.opacity(0.25)
                                            : Color.black.opacity(0.08)),
                                    lineWidth: 1
                                )
                        )
                        .foregroundStyle(
                            hasCopied
                                ? Color.white
                                : (colorScheme == .dark ? Color.white : Color(uiColor: .label))
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 16)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(Color.green.opacity(0.3), lineWidth: 1)
            )
            .padding(.horizontal, 24)
            .padding(.bottom, 16)

            // Share button
            let shareText = isEnglish
                ? "Join me on Blob! Let's protect the environment together. Use my code @\(referralCode) for +5 bonus points!"
                : "Alătură-te pe Blob! Protejăm mediul împreună. Folosește codul meu @\(referralCode) pentru +5 puncte bonus!"

            ShareLink(item: shareText) {
                HStack(spacing: 8) {
                    Image(systemName: "square.and.arrow.up")
                        .font(.system(size: 15, weight: .semibold))
                    Text(isEnglish ? "Share Invite Link" : "Trimite invitația")
                        .font(.body.weight(.semibold))
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 15)
                .background(Color.green)
                .foregroundStyle(.white)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 24)
            .padding(.bottom, 12)

            // Dismiss
            Button {
                dismiss()
            } label: {
                Text(isEnglish ? "Close" : "Închide")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 24)
            .padding(.bottom, 32)
        }
        .frame(maxWidth: .infinity)
        .background(Color(uiColor: .systemGroupedBackground))
        .onAppear {
            isAnimating = true
        }
    }
}


struct NotificationSettingsView: View {
    @AppStorage("notif.weeklyDigest") private var weeklyDigest = true
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }
    @StateObject private var notifManager = NotificationManager.shared

    var body: some View {
        List {
            Section {
                Toggle(isEnglish ? "Weekly digest" : "Rezumat săptămânal", isOn: $weeklyDigest)
                    .onChange(of: weeklyDigest) { _, isEnabled in
                        if isEnabled {
                            Task {
                                let granted = await notifManager.requestAuthorization()
                                if granted {
                                    notifManager.scheduleWeeklyDigest()
                                } else {
                                    weeklyDigest = false
                                }
                            }
                        } else {
                            notifManager.cancelWeeklyDigest()
                        }
                    }
            } footer: {
                Text(isEnglish ? "The weekly digest includes your eco score and recently scanned zones, delivered on Sunday evening." : "Rezumatul săptămânal include eco score-ul tău și zonele scanate recent, livrat duminică seara.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Notifications" : "Notificări")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            await notifManager.checkAuthorization()
            if !notifManager.isAuthorized && weeklyDigest {
                // Dacă permisiunile sunt oprite din iOS Settings
                weeklyDigest = false
            }
        }
    }
}

struct PrivacyView: View {
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        List {
            Section {
                privacyRow(
                    icon: "location.fill",
                    title: isEnglish ? "Location" : "Locație",
                    text: isEnglish ? "Used only during scans to pinpoint results onto the map." : "Folosită doar în momentul unei scanări, pentru a atribui rezultatul unei zone pe hartă."
                )
                privacyRow(
                    icon: "person.fill",
                    title: isEnglish ? "Account" : "Cont",
                    text: isEnglish ? "Only your username is visible to others viewing your report on the map." : "Doar numele de utilizator este vizibil altor persoane care văd raportul tău pe hartă."
                )
                privacyRow(
                    icon: "chart.bar.fill",
                    title: isEnglish ? "Environmental data" : "Date de mediu",
                    text: isEnglish ? "Reported pollution scores are anonymously aggregated for city-wide statistics." : "Scorurile de poluare raportate sunt agregate anonim pentru statistici la nivel de oraș."
                )
                privacyRow(
                    icon: "icloud.and.arrow.up.fill",
                    title: isEnglish ? "Secure cloud storage" : "Stocare securizată în cloud",
                    text: isEnglish ? "Your reports and eco score are securely stored and synchronized via Apple CloudKit." : "Rapoartele tale și eco score-ul sunt stocate și sincronizate în mod securizat prin Apple CloudKit."
                )
            } header: {
                Text(isEnglish ? "Privacy" : "Confidențialitate")
            }

            // MARK: Account Deletion — required by App Store Guideline 5.1.1(v)
            Section {
                NavigationLink {
                    DeleteAccountView()
                } label: {
                    Label {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(isEnglish ? "Delete Account" : "Șterge contul")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Color(uiColor: .systemRed))
                            Text(isEnglish ? "Permanently remove all your data" : "Șterge definitiv toate datele tale")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    } icon: {
                        Image(systemName: "trash.fill")
                            .foregroundStyle(Color(uiColor: .systemRed))
                            .accessibilityHidden(true)
                    }
                    .padding(.vertical, 2)
                }
            } footer: {
                Text(isEnglish ? "Deleting your account is permanent and cannot be undone. All scanned zones, points, and profile data will be erased." : "Ștergerea contului este permanentă și nu poate fi anulată. Toate zonele scanate, punctele și datele de profil vor fi șterse.")
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Privacy" : "Confidențialitate")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func privacyRow(icon: String, title: String, text: String) -> some View {
        Label {
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.subheadline.weight(.semibold))
                Text(text)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        } icon: {
            Image(systemName: icon)
                .foregroundStyle(.green)
                .symbolRenderingMode(.hierarchical)
                .accessibilityHidden(true)
        }
        .padding(.vertical, 4)
    }
}

// MARK: - Delete Account View (App Store Guideline 5.1.1(v))

struct DeleteAccountView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    @State private var showConfirm = false
    @State private var isDeleting = false

    var body: some View {
        List {
            // ── What gets deleted ──
            Section {
                deletionRow(icon: "mappin.and.ellipse",
                            text: isEnglish ? "All scanned zones and pollution reports" : "Toate zonele scanate și rapoartele de poluare")
                deletionRow(icon: "star.fill",
                            text: isEnglish ? "Points, rewards, and eco score" : "Puncte, recompense și eco score")
                deletionRow(icon: "person.fill",
                            text: isEnglish ? "Profile, username, and photo" : "Profil, nume de utilizator și fotografie")
                deletionRow(icon: "icloud.fill",
                            text: isEnglish ? "All data stored in Apple CloudKit" : "Toate datele stocate în Apple CloudKit")
            } header: {
                Text(isEnglish ? "What will be deleted" : "Ce se șterge")
            } footer: {
                Text(isEnglish
                    ? "This action is permanent and cannot be reversed. Your account cannot be recovered after deletion."
                    : "Această acțiune este permanentă și nu poate fi anulată. Contul nu poate fi recuperat după ștergere.")
                    .foregroundStyle(Color(uiColor: .systemRed).opacity(0.85))
            }

            // ── Delete button ──
            Section {
                Button(role: .destructive) {
                    Eco.Haptics.tap(.heavy)
                    showConfirm = true
                } label: {
                    HStack {
                        Spacer()
                        if isDeleting {
                            ProgressView()
                                .tint(Color(uiColor: .systemRed))
                        } else {
                            Label(isEnglish ? "Delete Account" : "Șterge contul",
                                  systemImage: "trash.fill")
                                .font(.body.weight(.semibold))
                                .foregroundStyle(Color(uiColor: .systemRed))
                        }
                        Spacer()
                    }
                    .padding(.vertical, 4)
                }
                .disabled(isDeleting)
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Delete Account" : "Șterge contul")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog(
            isEnglish ? "Delete account permanently?" : "Șterge contul permanent?",
            isPresented: $showConfirm,
            titleVisibility: .visible
        ) {
            Button(isEnglish ? "Delete account permanently" : "Șterge contul definitiv", role: .destructive) {
                isDeleting = true
                withAnimation(Eco.Motion.standard) { model.deleteAccount() }
            }
            Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) {}
        } message: {
            Text(isEnglish
                ? "All your data will be permanently erased and cannot be recovered. This action is irreversible."
                : "Toate datele tale vor fi șterse definitiv și nu pot fi recuperate. Această acțiune este ireversibilă.")
        }
    }

    private func deletionRow(icon: String, text: String) -> some View {
        Label {
            Text(text)
                .font(.subheadline)
                .foregroundStyle(Color(uiColor: .label))
        } icon: {
            Image(systemName: icon)
                .foregroundStyle(Color(uiColor: .systemRed))
                .symbolRenderingMode(.hierarchical)
                .accessibilityHidden(true)
        }
        .padding(.vertical, 2)
    }
}

struct HelpView: View {
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        List {
            Section(isEnglish ? "Frequently Asked Questions" : "Întrebări frecvente") {
                DisclosureGroup(isEnglish ? "How does scanning work?" : "Cum funcționează scanarea?") {
                    Text(isEnglish ? "Take a photo of the area around you, and the app estimates a pollution score based on detected waste." : "Fotografiezi zona în care te afli, iar aplicația estimează un nivel de poluare pe baza imaginii.")
                        .foregroundStyle(.secondary)
                }
                DisclosureGroup(isEnglish ? "How is the eco score calculated?" : "De unde vine eco score-ul?") {
                    Text(isEnglish ? "It is the inverse average of pollution across your scanned areas. Scan more zones for a more accurate score." : "Este media inversă a poluării din zonele scanate. Scanează mai multe zone pentru un scor mai precis.")
                        .foregroundStyle(.secondary)
                }
                DisclosureGroup(isEnglish ? "Where is data stored?" : "Unde sunt stocate datele?") {
                    Text(isEnglish ? "Scanned zones and reports are stored in secure Apple CloudKit and locally on your device." : "Zonele scanate și rapoartele sunt salvate în cloud securizat Apple CloudKit și pe dispozitivul tău.")
                        .foregroundStyle(.secondary)
                }
            }
            Section {
                Link(destination: URL(string: "mailto:proiect.blob@gmail.com")!) {
                    Label(isEnglish ? "Contact the team" : "Contactează echipa", systemImage: "envelope.fill")
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Help" : "Ajutor")
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - Dataset Export View (Pentru descărcare și antrenare model ML pe date reale)

struct DatasetExportView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    @State private var isPreparingExport = false
    @State private var exportShareURL: URL? = nil
    @State private var showShareSheet = false
    @State private var filterWithImagesOnly = true
    @State private var selectedReportForDetail: EnvReport? = nil

    private var datasetReports: [EnvReport] {
        if filterWithImagesOnly {
            return model.reports.filter { $0.imageFileName != nil }
        }
        return model.reports
    }

    var body: some View {
        List {
            // Header stats
            Section {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 12) {
                        Image(systemName: "brain.head.profile")
                            .font(.system(size: 32))
                            .foregroundStyle(.green)
                            .frame(width: 50, height: 50)
                            .background(Color.green.opacity(0.12), in: Circle())

                        VStack(alignment: .leading, spacing: 2) {
                            Text(isEnglish ? "CoreML Training Data" : "Date Antrenare CoreML")
                                .font(.headline)
                            Text(isEnglish ? "\(datasetReports.count) labeled samples available" : "\(datasetReports.count) mostre etichetate disponibile")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }

                    Text(isEnglish
                         ? "All photos captured during scans are saved in your database alongside ML bounding box annotations and labels. You can export this dataset directly to train your updated CoreModel on real-world conditions."
                         : "Toate fotografiile capturate la scanare sunt salvate în baza de date împreună cu adnotările ML (bounding box, clasă, certitudine). Poți descărca acest dataset pentru a antrena CoreModel pe imagini reale.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .padding(.vertical, 4)
            }

            // Export Actions
            Section {
                Button {
                    exportDataset()
                } label: {
                    HStack {
                        if isPreparingExport {
                            ProgressView()
                                .controlSize(.small)
                                .padding(.trailing, 4)
                            Text(isEnglish ? "Packaging dataset…" : "Se pregătește arhiva…")
                        } else {
                            Image(systemName: "arrow.down.doc.fill")
                                .foregroundStyle(.green)
                            Text(isEnglish ? "Export Dataset (Images + JSON)" : "Descarcă Dataset (Imagini + JSON)")
                                .font(.body.weight(.semibold))
                        }
                    }
                }
                .disabled(isPreparingExport || datasetReports.isEmpty)

                HStack {
                    Image(systemName: "cloud.fill")
                        .foregroundStyle(.blue)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("CloudKit Console")
                            .font(.subheadline.weight(.semibold))
                        Text(isEnglish ? "Photos are also accessible via Apple CloudKit Dashboard (EnvReport -> photo asset)." : "Pozele sunt accesibile și direct din Apple CloudKit Dashboard ca CKAsset.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            } header: {
                Text(isEnglish ? "Export Options" : "Opțiuni descărcare")
            } footer: {
                Text(isEnglish ? "The exported package includes all full-resolution captured JPEG images and dataset.json containing object coordinates and labels." : "Pachetul conține toate fotografiile JPEG originale și fișierul dataset.json cu adnotările obiectelor detectate.")
            }

            // Gallery / Preview Section
            Section(isEnglish ? "Collected Samples" : "Fotografii colectate") {
                if datasetReports.isEmpty {
                    Text(isEnglish ? "No photos scanned yet. Scan areas to populate your training dataset." : "Nu există fotografii încă. Fă o scanare pentru a adăuga imagini în dataset.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(datasetReports) { report in
                        Button {
                            selectedReportForDetail = report
                        } label: {
                            HStack(spacing: 12) {
                                if let fileName = report.imageFileName,
                                   let img = DatasetManager.loadImage(fileName: fileName) {
                                    Image(uiImage: img)
                                        .resizable()
                                        .scaledToFill()
                                        .frame(width: 54, height: 54)
                                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                } else {
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .fill(Color(uiColor: .systemGray5))
                                        .frame(width: 54, height: 54)
                                        .overlay(
                                            Image(systemName: "photo")
                                                .foregroundStyle(.secondary)
                                        )
                                }

                                VStack(alignment: .leading, spacing: 3) {
                                    Text(report.detectionResult)
                                        .font(.subheadline.weight(.semibold))
                                        .lineLimit(1)
                                        .foregroundStyle(Color(uiColor: .label))

                                    HStack(spacing: 6) {
                                        Text(report.timeStamp.formatted(date: .abbreviated, time: .shortened))
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)

                                        if let count = report.detectedItems?.count, count > 0 {
                                            Text("• \(count) \(isEnglish ? "labels" : "etichete")")
                                                .font(.caption2.weight(.medium))
                                                .foregroundStyle(.green)
                                        }
                                    }
                                }

                                Spacer()

                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.tertiary)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Training Dataset" : "Dataset Antrenare")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $selectedReportForDetail) { report in
            NavigationStack {
                DatasetSampleDetailSheet(report: report)
            }
            .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showShareSheet) {
            if let exportShareURL {
                DatasetShareActivityView(activityItems: [exportShareURL])
            }
        }
    }

    private func exportDataset() {
        isPreparingExport = true
        Eco.Haptics.tap(.light)
        DispatchQueue.global(qos: .userInitiated).async {
            let packageURL = DatasetManager.prepareExportPackage(reports: datasetReports)
            DispatchQueue.main.async {
                self.isPreparingExport = false
                if let packageURL {
                    self.exportShareURL = packageURL
                    self.showShareSheet = true
                    Eco.Haptics.notification(.success)
                }
            }
        }
    }
}

// MARK: - Dataset Sample Detail Sheet

struct DatasetSampleDetailSheet: View {
    let report: EnvReport
    @Environment(\.dismiss) private var dismiss
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let fileName = report.imageFileName,
                   let img = DatasetManager.loadImage(fileName: fileName) {
                    Image(uiImage: img)
                        .resizable()
                        .scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .stroke(Color(uiColor: .separator), lineWidth: 1)
                        )
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text(report.detectionResult)
                        .font(.title3.weight(.bold))

                    Text(report.timeStamp.formatted(date: .long, time: .shortened))
                        .font(.subheadline)
                        .foregroundStyle(.secondary)

                    HStack {
                        Label("Lat: \(String(format: "%.4f", report.latitude))", systemImage: "location")
                        Label("Lon: \(String(format: "%.4f", report.longitude))", systemImage: "location")
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }

                if let items = report.detectedItems, !items.isEmpty {
                    Text(isEnglish ? "Detected Annotations" : "Adnotări detectate")
                        .font(.headline)
                        .padding(.top, 8)

                    VStack(spacing: 8) {
                        ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                            HStack {
                                Text(item.label)
                                    .font(.subheadline.weight(.semibold))
                                Spacer()
                                Text(String(format: "%.0f%% conf", item.confidence * 100))
                                    .font(.caption.weight(.bold))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3)
                                    .background(Color.green.opacity(0.15), in: Capsule())
                                    .foregroundStyle(.green)
                            }
                            .padding(12)
                            .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
            }
            .padding()
        }
        .navigationTitle(isEnglish ? "Sample Detail" : "Detalii mostră")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button(isEnglish ? "Done" : "Gata") {
                    dismiss()
                }
            }
        }
    }
}

// MARK: - UIActivityViewController Wrapper for Sharing Exported Dataset

struct DatasetShareActivityView: UIViewControllerRepresentable {
    let activityItems: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: activityItems, applicationActivities: nil)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

// MARK: - Points History View

struct PointsHistoryView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                // Points Overview Card
                VStack(spacing: 12) {
                    Image(systemName: "star.circle.fill")
                        .font(.system(size: 52))
                        .foregroundStyle(
                            LinearGradient(colors: [.yellow, .green], startPoint: .topLeading, endPoint: .bottomTrailing)
                        )

                    Text("\(model.points)")
                        .font(.system(size: 42, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .monospacedDigit()

                    Text(isEnglish ? "Accumulated points" : "Puncte acumulate")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)

                    Text(isEnglish
                        ? "Points are awarded dynamically: new areas earn up to +30 points, while frequent scans in the same location earn reduced points."
                        : "Punctele se acordă dinamic: locurile noi îți aduc până la +30 puncte, în timp ce scanările frecvente în aceeași zonă aduc puncte reduse.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 20)
                }
                .padding(.vertical, 24)
                .frame(maxWidth: .infinity)
                .ecoGlassCard(cornerRadius: 24)
                .padding(.horizontal, Eco.Spacing.xl)

                if showRewardsTab {
                    // Rewards Callout Card
                    HStack(spacing: 14) {
                        ZStack {
                            Circle()
                                .fill(Color.green.opacity(0.15))
                                .frame(width: 42, height: 42)
                            Image(systemName: "gift.fill")
                                .font(.system(size: 18, weight: .bold))
                                .foregroundStyle(Color.green)
                        }

                        VStack(alignment: .leading, spacing: 2) {
                            Text(isEnglish ? "Redeem your points" : "Valorifică-ți punctele")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(.primary)
                            Text(isEnglish ? "Explore the Rewards section for vouchers, discounts, and donations." : "Descoperă secțiunea Recompense pentru vouchere, reduceri și donații.")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }

                        Spacer()
                    }
                    .padding(Eco.Spacing.l)
                    .ecoGlassCard(cornerRadius: 18)
                    .padding(.horizontal, Eco.Spacing.xl)

                    // Breakdown list
                    VStack(alignment: .leading, spacing: 14) {
                        Text(isEnglish ? "Recent rewards" : "Recompense recente")
                            .font(.title3.weight(.bold))
                            .foregroundStyle(.primary)
                            .padding(.horizontal, Eco.Spacing.xxl)

                        VStack(spacing: 0) {
                            ForEach(Array(model.scannedZones.prefix(5).enumerated()), id: \.offset) { index, zone in
                                HStack(spacing: 14) {
                                    Image(systemName: zone.points >= 25 ? "sparkles" : (zone.points <= 8 ? "arrow.down.circle.fill" : "plus.circle.fill"))
                                        .font(.system(size: 18, weight: .semibold))
                                        .foregroundStyle(zone.points >= 25 ? .yellow : (zone.points <= 8 ? .orange : .green))

                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(isEnglish ? "Scanned area #\(model.scannedZones.count - index)" : "Scanare zonă #\(model.scannedZones.count - index)")
                                            .font(.subheadline.weight(.medium))
                                            .foregroundStyle(.primary)
                                        Text(zone.date.formatted(date: .abbreviated, time: .shortened))
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                    }

                                    Spacer()

                                    Text("+\(zone.points) \(isEnglish ? "pts" : "pct")")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.green)
                                }
                                .padding(.horizontal, Eco.Spacing.l)
                                .padding(.vertical, 12)

                                if index < min(model.scannedZones.count, 5) - 1 {
                                    Divider().padding(.leading, 56)
                                }
                            }

                            if model.scannedZones.isEmpty {
                                HStack {
                                    Spacer()
                                    Text(isEnglish ? "No rewards yet. Start scanning!" : "Nicio recompensă încă. Începe să scanezi!")
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                        .padding(.vertical, 20)
                                    Spacer()
                                }
                            }
                        }
                        .ecoGlassCard(cornerRadius: 20)
                        .padding(.horizontal, Eco.Spacing.xl)
                    }
                } // end if showRewardsTab
            }
            .padding(.top, 12)
            .padding(.bottom, 32)
        }
        .scrollIndicators(.hidden)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle(isEnglish ? "Points History" : "Istoric puncte")
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - QR Code Generator

struct QRCodeView: View {
    let string: String

    var body: some View {
        if let image = generateQRCode(from: string) {
            Image(uiImage: image)
                .interpolation(.none)
                .resizable()
                .scaledToFit()
        } else {
            Image(systemName: "qrcode")
                .resizable()
                .scaledToFit()
                .foregroundStyle(.secondary)
        }
    }

    private func generateQRCode(from string: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.setValue(Data(string.utf8), forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let output = filter.outputImage else { return nil }
        let transformed = output.transformed(by: CGAffineTransform(scaleX: 10, y: 10))
        let context = CIContext()
        guard let cgImage = context.createCGImage(transformed, from: transformed.extent) else { return nil }
        return UIImage(cgImage: cgImage)
    }
}

// MARK: - Rewards (Recompense)

struct RewardsView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    @State private var selectedCategory: RewardCategory = .all
    @State private var selectedRewardForRedemption: RewardItem? = nil
    @State private var selectedRedeemedRewardForPass: RedeemedReward? = nil
    @State private var showMyVouchersSheet = false

    private var filteredRewards: [RewardItem] {
        if selectedCategory == .all {
            return RewardCatalogue.items
        } else {
            return RewardCatalogue.items.filter { $0.category == selectedCategory }
        }
    }

    private var featuredReward: RewardItem? {
        RewardCatalogue.items.first { $0.isFeatured }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 22) {
                    balanceHeroCard
                    activeVouchersSection
                    categoryFilterBar

                    if selectedCategory == .all, let featured = featuredReward {
                        RewardHeroCardView(reward: featured) {
                            selectedRewardForRedemption = featured
                        }
                    }

                    rewardsGrid
                }
                .padding(.bottom, 36)
            }
            .scrollIndicators(.hidden)
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            .navigationTitle(isEnglish ? "Rewards" : "Recompense")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Eco.Haptics.tap(.light)
                        showMyVouchersSheet = true
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "ticket.fill")
                                .font(.system(size: 14, weight: .semibold))
                            if !model.activeRedeemedRewards.isEmpty {
                                Text("\(model.activeRedeemedRewards.count)")
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(Capsule().fill(Color.green))
                            }
                        }
                        .foregroundStyle(Color.primary)
                    }
                    .accessibilityLabel(isEnglish ? "Vouchers wallet" : "Portofel vouchere")
                }
            }
            .sheet(item: $selectedRewardForRedemption) { reward in
                RewardRedemptionSheet(reward: reward) { redeemed in
                    selectedRewardForRedemption = nil
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(300))
                        selectedRedeemedRewardForPass = redeemed
                    }
                }
            }
            .sheet(item: $selectedRedeemedRewardForPass) { redeemed in
                VoucherPassSheet(redeemed: redeemed)
            }
            .sheet(isPresented: $showMyVouchersSheet) {
                MyVouchersSheet(onSelectVoucher: { voucher in
                    showMyVouchersSheet = false
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(300))
                        selectedRedeemedRewardForPass = voucher
                    }
                })
            }
        }
    }

    // MARK: - Balance Hero Card

    private var balanceHeroCard: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 4) {
                Text(isEnglish ? "Points balance" : "Balanță puncte")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color(uiColor: .secondaryLabel))

                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(model.points)")
                        .font(.system(size: 36, weight: .bold, design: .rounded))
                        .foregroundStyle(Color(uiColor: .label))
                        .contentTransition(.numericText())
                        .monospacedDigit()

                    Text(isEnglish ? "points" : "puncte")
                        .font(.title3.weight(.medium))
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                }
            }

            Spacer()

            ZStack {
                Circle()
                    .fill(Color(uiColor: .systemGreen).opacity(0.12))
                    .frame(width: 48, height: 48)

                Image(systemName: "leaf.fill")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(Color(uiColor: .systemGreen))
            }
        }
        .padding(18)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, 4)
    }

    // MARK: - Active Vouchers Carousel

    @ViewBuilder
    private var activeVouchersSection: some View {
        if !model.activeRedeemedRewards.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text(isEnglish ? "Your active vouchers" : "Voucherele tale active")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.primary)

                    Spacer()

                    Button(isEnglish ? "See all (\(model.activeRedeemedRewards.count))" : "Vezi toate (\(model.activeRedeemedRewards.count))") {
                        Eco.Haptics.tap(.light)
                        showMyVouchersSheet = true
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.green)
                }
                .padding(.horizontal, Eco.Spacing.xxl)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 14) {
                        ForEach(model.activeRedeemedRewards) { voucher in
                            Button {
                                Eco.Haptics.tap(.light)
                                selectedRedeemedRewardForPass = voucher
                            } label: {
                                MiniVoucherPassCard(voucher: voucher)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, Eco.Spacing.xl)
                }
            }
        }
    }

    // MARK: - Category Filter Bar

    private var categoryFilterBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(RewardCategory.allCases) { category in
                    Button {
                        Eco.Haptics.tap(.light)
                        withAnimation(Eco.Motion.standard) {
                            selectedCategory = category
                        }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: category.icon)
                                .font(.system(size: 13, weight: .semibold))
                            Text(category.displayName)
                                .font(.subheadline.weight(selectedCategory == category ? .semibold : .regular))
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .foregroundStyle(selectedCategory == category ? Color.white : Color(uiColor: .label))
                        .background(
                            selectedCategory == category ? Color(uiColor: .systemGreen) : Color(uiColor: .secondarySystemGroupedBackground),
                            in: Capsule()
                        )
                        .overlay(
                            Capsule()
                                .strokeBorder(Color(uiColor: .separator).opacity(selectedCategory == category ? 0 : 0.4), lineWidth: 0.5)
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, Eco.Spacing.xl)
        }
    }

    // MARK: - Rewards Grid

    private var rewardsGrid: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(selectedCategory == .all ? (isEnglish ? "All rewards" : "Toate recompensele") : selectedCategory.displayName)
                .font(.title3.weight(.bold))
                .foregroundStyle(.primary)
                .padding(.horizontal, Eco.Spacing.xxl)

            LazyVStack(spacing: 14) {
                ForEach(filteredRewards) { reward in
                    RewardCardView(
                        reward: reward,
                        userPoints: model.points,
                        onRedeem: {
                            selectedRewardForRedemption = reward
                        }
                    )
                }
            }
            .padding(.horizontal, Eco.Spacing.xl)
        }
    }
}

// MARK: - Mini Voucher Pass Card (Apple Wallet Carousel Style)

struct MiniVoucherPassCard: View {
    let voucher: RedeemedReward
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Image(systemName: voucher.icon)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(Color(uiColor: .systemGreen))

                Spacer()

                if voucher.isSavedToWallet {
                    Image(systemName: "wallet.pass.fill")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(Color(uiColor: .systemBlue))
                        .padding(.trailing, 2)
                }

                Text(isEnglish ? "ACTIVE" : "ACTIV")
                    .font(.system(size: 9, weight: .heavy))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(Color(uiColor: .systemGreen), in: Capsule())
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(voucher.partner)
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .textCase(.uppercase)

                Text(voucher.rewardTitle)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color(uiColor: .label))
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
            }

            Spacer(minLength: 4)

            HStack {
                Text(voucher.voucherCode)
                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                    .foregroundStyle(Color(uiColor: .label))

                Spacer()

                Image(systemName: "qrcode")
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
            }
            .padding(.top, 4)
        }
        .padding(14)
        .frame(width: 220, height: 135)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
    }
}

// MARK: - Featured Hero Card

struct RewardHeroCardView: View {
    let reward: RewardItem
    let onRedeem: () -> Void
    @Environment(AppModel.self) private var model
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var hasEnoughPoints: Bool {
        model.points >= reward.pointsCost
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                HStack(spacing: 5) {
                    Image(systemName: "sparkles")
                        .font(.system(size: 11, weight: .bold))
                    Text(isEnglish ? "FEATURED" : "RECOMANDAT")
                        .font(.caption2.weight(.bold))
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 9)
                .padding(.vertical, 4)
                .background(Color(uiColor: .systemGreen), in: Capsule())

                Spacer()

                Text(reward.valueLabel)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color(uiColor: .systemGreen))
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(Color(uiColor: .systemGreen).opacity(0.12), in: Capsule())
            }

            VStack(alignment: .leading, spacing: 5) {
                Text(reward.partner)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .textCase(.uppercase)
                    .tracking(0.5)

                Text(reward.title)
                    .font(.title3.weight(.bold))
                    .foregroundStyle(Color(uiColor: .label))
                    .lineLimit(2)

                Text(reward.description)
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .lineLimit(3)
            }

            Divider()

            HStack {
                HStack(spacing: 5) {
                    Image(systemName: "star.fill")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(.yellow)
                    Text("\(reward.pointsCost)")
                        .font(.system(.title3, design: .rounded, weight: .bold))
                        .foregroundStyle(Color(uiColor: .label))
                    Text(isEnglish ? "pts" : "pct")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                }

                Spacer()

                Button {
                    Eco.Haptics.tap(.medium)
                    onRedeem()
                } label: {
                    HStack(spacing: 5) {
                        Text(hasEnoughPoints ? (isEnglish ? "Redeem" : "Revendică") : (isEnglish ? "Details" : "Detalii"))
                            .font(.subheadline.weight(.semibold))
                        Image(systemName: hasEnoughPoints ? "checkmark.circle.fill" : "chevron.right")
                            .font(.system(size: 12, weight: .bold))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(
                        hasEnoughPoints ? Color(uiColor: .systemGreen) : Color(uiColor: .secondaryLabel),
                        in: Capsule()
                    )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(18)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
        .padding(.horizontal, Eco.Spacing.xl)
    }
}

// MARK: - Reward Card View

struct RewardCardView: View {
    let reward: RewardItem
    let userPoints: Int
    let onRedeem: () -> Void
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    private var hasEnoughPoints: Bool {
        userPoints >= reward.pointsCost
    }

    private var progress: Double {
        guard reward.pointsCost > 0 else { return 1.0 }
        return min(1.0, Double(userPoints) / Double(reward.pointsCost))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(reward.tintColor.opacity(0.12))
                        .frame(width: 44, height: 44)

                    Image(systemName: reward.icon)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(reward.tintColor)
                }

                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(reward.partner)
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(Color(uiColor: .secondaryLabel))
                            .textCase(.uppercase)
                            .tracking(0.3)

                        Spacer()

                        Text(reward.valueLabel)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(reward.tintColor)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(
                                Capsule()
                                    .fill(reward.tintColor.opacity(0.12))
                            )
                    }

                    Text(reward.title)
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(Color(uiColor: .label))
                        .lineLimit(2)

                    Text(reward.description)
                        .font(.subheadline)
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                        .lineLimit(2)
                        .padding(.top, 1)
                }
            }

            Divider()

            HStack(alignment: .center) {
                HStack(spacing: 5) {
                    Image(systemName: "star.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.yellow)

                    Text("\(reward.pointsCost)")
                        .font(.system(.headline, design: .rounded, weight: .bold))
                        .foregroundStyle(Color(uiColor: .label))

                    Text(isEnglish ? "pts" : "pct")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                }

                Spacer()

                if hasEnoughPoints {
                    Button {
                        Eco.Haptics.tap(.light)
                        onRedeem()
                    } label: {
                        Text(isEnglish ? "Redeem" : "Revendică")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 7)
                            .background(Color(uiColor: .systemGreen), in: Capsule())
                    }
                    .buttonStyle(.plain)
                } else {
                    Button {
                        Eco.Haptics.tap(.light)
                        onRedeem()
                    } label: {
                        HStack(spacing: 6) {
                            ProgressView(value: progress)
                                .frame(width: 44)
                                .tint(.secondary)

                            Text(isEnglish ? "\(reward.pointsCost - userPoints) pts more" : "Încă \(reward.pointsCost - userPoints) pct")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(Color(uiColor: .secondaryLabel))
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(
                            Color(uiColor: .tertiarySystemGroupedBackground),
                            in: Capsule()
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(16)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
        .contentShape(Rectangle())
        .onTapGesture {
            Eco.Haptics.tap(.light)
            onRedeem()
        }
    }
}

// MARK: - Reward Redemption Sheet

struct RewardRedemptionSheet: View {
    let reward: RewardItem
    let onRedeemSuccess: (RedeemedReward) -> Void
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @State private var isProcessing = false

    private var isEnglish: Bool {
        storedLanguage == "en"
    }

    private var hasEnoughPoints: Bool {
        model.points >= reward.pointsCost
    }

    private var remainingPoints: Int {
        max(0, model.points - reward.pointsCost)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 22) {
                    headerSection
                    descriptionSection
                    pointsCalculationSection
                    actionButtonSection
                }
                .padding(.bottom, 24)
            }
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            .navigationTitle(isEnglish ? "Redemption" : "Revendicare")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(isEnglish ? "Close" : "Închide") {
                        dismiss()
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var headerSection: some View {
        VStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(reward.tintColor.opacity(0.15))
                    .frame(width: 80, height: 80)

                Image(systemName: reward.icon)
                    .font(.system(size: 38, weight: .bold))
                    .foregroundStyle(reward.tintColor)
            }
            .padding(.top, 10)

            Text(reward.partner)
                .font(.caption.weight(.bold))
                .foregroundStyle(.secondary)
                .textCase(.uppercase)
                .tracking(0.5)

            Text(reward.title)
                .font(.title2.weight(.bold))
                .foregroundStyle(.primary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 16)

            Text(reward.valueLabel)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(reward.tintColor)
                .padding(.horizontal, 12)
                .padding(.vertical, 4)
                .background(Capsule().fill(reward.tintColor.opacity(0.12)))
        }
    }

    @ViewBuilder
    private var descriptionSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(isEnglish ? "About this reward" : "Despre această recompensă")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Color(uiColor: .label))

            Text(reward.description)
                .font(.subheadline)
                .foregroundStyle(Color(uiColor: .secondaryLabel))
                .lineSpacing(3)

            Divider().padding(.vertical, 4)

            Text(isEnglish ? "Terms and validity" : "Termeni și valabilitate")
                .font(.caption.weight(.bold))
                .foregroundStyle(Color(uiColor: .label))

            Text(reward.terms)
                .font(.caption)
                .foregroundStyle(Color(uiColor: .secondaryLabel))
        }
        .padding(18)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
        .padding(.horizontal, Eco.Spacing.xl)
    }

    @ViewBuilder
    private var pointsCalculationSection: some View {
        VStack(spacing: 10) {
            HStack {
                Text(isEnglish ? "Your current balance:" : "Balanța ta actuală:")
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                Spacer()
                Text(isEnglish ? "\(model.points) pts" : "\(model.points) pct")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color(uiColor: .label))
            }

            HStack {
                Text(isEnglish ? "Reward cost:" : "Cost recompensă:")
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                Spacer()
                Text(isEnglish ? "-\(reward.pointsCost) pts" : "-\(reward.pointsCost) pct")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(Color(uiColor: .systemRed))
            }

            Divider()

            HStack {
                Text(isEnglish ? "Remaining points:" : "Puncte rămase:")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(Color(uiColor: .label))
                Spacer()
                Text(isEnglish ? "\(remainingPoints) pts" : "\(remainingPoints) pct")
                    .font(.system(.headline, design: .rounded, weight: .bold))
                    .foregroundStyle(hasEnoughPoints ? Color(uiColor: .systemGreen) : Color(uiColor: .secondaryLabel))
            }
        }
        .padding(16)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
        )
        .padding(.horizontal, Eco.Spacing.xl)
    }

    @ViewBuilder
    private var actionButtonSection: some View {
        VStack(spacing: 12) {
            if hasEnoughPoints {
                Button {
                    guard !isProcessing else { return }
                    isProcessing = true
                    Eco.Haptics.playPaymentSuccessFeedback()

                    if let redeemed = model.redeemReward(reward) {
                        Task { @MainActor in
                            try? await Task.sleep(for: .milliseconds(350))
                            onRedeemSuccess(redeemed)
                        }
                    } else {
                        isProcessing = false
                    }
                } label: {
                    HStack(spacing: 8) {
                        if isProcessing {
                            Image(systemName: "checkmark.circle.fill")
                                .font(.system(size: 18, weight: .bold))
                            Text(isEnglish ? "Redeemed successfully!" : "Revendicat cu succes!")
                        } else {
                            Image(systemName: "gift.fill")
                            Text(isEnglish ? "Confirm & Redeem" : "Confirmă și Revendică")
                        }
                    }
                    .font(.headline.weight(.bold))
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 16)
                    .background(
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .fill(isProcessing ? Color(uiColor: .systemGreen) : Color.green)
                    )
                    .scaleEffect(isProcessing ? 0.98 : 1.0)
                    .animation(Eco.Motion.standard, value: isProcessing)
                }
                .buttonStyle(.plain)
                .disabled(isProcessing)
            } else {
                VStack(spacing: 6) {
                    Text(isEnglish ? "Insufficient points" : "Puncte insuficiente")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.secondary)

                    Text(isEnglish ? "You need \(reward.pointsCost - model.points) more points from scans." : "Mai ai nevoie de \(reward.pointsCost - model.points) puncte obținute prin scanări.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .background(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .fill(Color(uiColor: .tertiarySystemGroupedBackground))
                )
            }
        }
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, 6)
    }
}

// MARK: - Voucher Pass Sheet (Apple Wallet HIG Style)

struct VoucherPassSheet: View {
    let redeemed: RedeemedReward
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @State private var copiedToClipboard = false
    @State private var showMarkUsedConfirm = false
    @State private var showAddedToWalletToast = false

    private var isEnglish: Bool {
        storedLanguage == "en"
    }

    private var currentStatus: Bool {
        model.redeemedRewards.first(where: { $0.id == redeemed.id })?.isUsed ?? redeemed.isUsed
    }

    private var isSavedToWallet: Bool {
        model.redeemedRewards.first(where: { $0.id == redeemed.id })?.isSavedToWallet ?? redeemed.isSavedToWallet
    }

    private var formattedDateString: String {
        redeemed.redeemedDate.formatted(date: .abbreviated, time: .omitted)
    }

    var body: some View {
        NavigationStack {
            ZStack(alignment: .bottom) {
                ScrollView {
                    VStack(spacing: 20) {
                        passCardView
                        walletActionSection
                        markUsedSection
                    }
                    .padding(.bottom, 36)
                }

                if showAddedToWalletToast {
                    walletToastView
                }
            }
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            .navigationTitle(isEnglish ? "Reward Pass" : "Tichet Recompensă")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(isEnglish ? "Done" : "Gata") {
                        dismiss()
                    }
                    .font(.body.weight(.bold))
                }
            }
        }
    }

    @ViewBuilder
    private var passCardView: some View {
        VStack(spacing: 0) {
            passHeader
            passDivider
            passBody
        }
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .stroke(Color(uiColor: .separator).opacity(0.6), lineWidth: 1)
        )
        .padding(.horizontal, Eco.Spacing.xl)
        .padding(.top, 10)
    }

    @ViewBuilder
    private var passHeader: some View {
        VStack(spacing: 12) {
            HStack {
                HStack(spacing: 6) {
                    Image(systemName: redeemed.icon)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(.green)
                    Text(redeemed.partner)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.secondary)
                        .textCase(.uppercase)
                }

                Spacer()

                if isSavedToWallet {
                    HStack(spacing: 4) {
                        Image(systemName: "wallet.pass.fill")
                            .font(.system(size: 10, weight: .bold))
                        Text("WALLET")
                            .font(.system(size: 9, weight: .heavy))
                    }
                    .foregroundStyle(Color(uiColor: .systemBlue))
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(Color(uiColor: .systemBlue).opacity(0.12), in: Capsule())
                }

                Text(currentStatus ? (isEnglish ? "USED" : "UTILIZAT") : (isEnglish ? "ACTIVE" : "ACTIV"))
                    .font(.system(size: 10, weight: .heavy))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(
                        Capsule().fill(currentStatus ? Color.secondary : Color.green)
                    )
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(redeemed.rewardTitle)
                    .font(.title3.weight(.bold))
                    .foregroundStyle(.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)

                Text("\(isEnglish ? "Value:" : "Valoare:") \(redeemed.valueLabel)")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.green)
            }
        }
        .padding(20)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
    }

    @ViewBuilder
    private var passDivider: some View {
        HStack(spacing: 6) {
            Circle()
                .fill(Color(uiColor: .systemGroupedBackground))
                .frame(width: 20, height: 20)
                .offset(x: -10)

            Line()
                .stroke(style: StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                .foregroundStyle(Color(uiColor: .separator))
                .frame(height: 1)

            Circle()
                .fill(Color(uiColor: .systemGroupedBackground))
                .frame(width: 20, height: 20)
                .offset(x: 10)
        }
        .background(Color(uiColor: .secondarySystemGroupedBackground))
    }

    @ViewBuilder
    private var passBody: some View {
        VStack(spacing: 18) {
            VStack(spacing: 6) {
                Text(isEnglish ? "PROMO CODE" : "COD PROMOȚIONAL")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.secondary)
                    .tracking(1)

                HStack(spacing: 10) {
                    Text(redeemed.voucherCode)
                        .font(.system(size: 24, weight: .bold, design: .monospaced))
                        .foregroundStyle(.primary)

                    Button {
                        UIPasteboard.general.string = redeemed.voucherCode
                        Eco.Haptics.success()
                        withAnimation(Eco.Motion.standard) {
                            copiedToClipboard = true
                        }
                        Task {
                            try? await Task.sleep(for: .seconds(2))
                            withAnimation(Eco.Motion.standard) {
                                copiedToClipboard = false
                            }
                        }
                    } label: {
                        Image(systemName: copiedToClipboard ? "checkmark.circle.fill" : "doc.on.doc.fill")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(copiedToClipboard ? .green : .secondary)
                    }
                    .buttonStyle(.plain)
                }

                if copiedToClipboard {
                    Text(isEnglish ? "Code copied to clipboard!" : "Cod copiat în clipboard!")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.green)
                        .transition(.opacity)
                }
            }

            VStack(spacing: 8) {
                QRCodeView(string: redeemed.voucherCode)
                    .frame(width: 150, height: 150)
                    .padding(12)
                    .background(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .fill(Color.white)
                            .shadow(color: Color.black.opacity(0.06), radius: 8, x: 0, y: 3)
                    )

                Text(isEnglish ? "Present this code at checkout or enter it online" : "Prezintă acest cod la casă sau introdu-l la checkout")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }

            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(isEnglish ? "ISSUED ON" : "EMIS LA")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(.secondary)
                    Text(formattedDateString)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.primary)
                }

                Spacer()

                VStack(alignment: .trailing, spacing: 2) {
                    Text(isEnglish ? "POINTS USED" : "PUNCTE FOLOSITE")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(.secondary)
                    Text(isEnglish ? "\(redeemed.pointsCost) pts" : "\(redeemed.pointsCost) pct")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.primary)
                }
            }
            .padding(.top, 6)
        }
        .padding(20)
        .background(Color(uiColor: .secondarySystemGroupedBackground))
    }

    @ViewBuilder
    private var walletActionSection: some View {
        VStack(spacing: 12) {
            if isSavedToWallet {
                HStack(spacing: 12) {
                    ZStack {
                        Circle()
                            .fill(Color(uiColor: .systemBlue).opacity(0.12))
                            .frame(width: 40, height: 40)
                        Image(systemName: "wallet.pass.fill")
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(Color(uiColor: .systemBlue))
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Text(isEnglish ? "Added to Apple Wallet" : "Adăugat în Apple Wallet")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Color(uiColor: .label))
                            Image(systemName: "checkmark.circle.fill")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(Color(uiColor: .systemGreen))
                        }
                        Text(isEnglish ? "Available offline in your Wallet" : "Disponibil offline în Portofelul tău")
                            .font(.caption2)
                            .foregroundStyle(Color(uiColor: .secondaryLabel))
                    }

                    Spacer()

                    Button {
                        Eco.Haptics.tap(.light)
                        if let url = URL(string: "shoebox://"), UIApplication.shared.canOpenURL(url) {
                            UIApplication.shared.open(url)
                        }
                    } label: {
                        Text(isEnglish ? "Open" : "Deschide")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(Color(uiColor: .systemBlue), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
                .padding(14)
                .background(Color(uiColor: .secondarySystemGroupedBackground))
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .stroke(Color(uiColor: .systemBlue).opacity(0.3), lineWidth: 1)
                )
            } else {
                Button {
                    model.toggleSaveToWallet(id: redeemed.id)
                    withAnimation(Eco.Motion.standard) {
                        showAddedToWalletToast = true
                    }
                    Task {
                        try? await Task.sleep(for: .seconds(2.5))
                        withAnimation(Eco.Motion.standard) {
                            showAddedToWalletToast = false
                        }
                    }
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "wallet.pass.fill")
                            .font(.system(size: 18, weight: .bold))
                        Text(isEnglish ? "Add to Apple Wallet" : "Adaugă în Apple Wallet")
                            .font(.headline.weight(.semibold))
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 15)
                    .background(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .fill(Color.black)
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .stroke(Color.white.opacity(0.15), lineWidth: 1)
                    )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, Eco.Spacing.xl)
    }

    @ViewBuilder
    private var markUsedSection: some View {
        if !currentStatus {
            Button {
                Eco.Haptics.tap(.medium)
                showMarkUsedConfirm = true
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "checkmark.seal.fill")
                    Text(isEnglish ? "Mark voucher as used" : "Marchează voucherul ca utilizat")
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color(uiColor: .systemBlue))
                .padding(.vertical, 8)
            }
            .confirmationDialog(
                isEnglish ? "Mark voucher as used?" : "Marchezi voucherul ca utilizat?",
                isPresented: $showMarkUsedConfirm,
                titleVisibility: .visible
            ) {
                Button(isEnglish ? "Mark as used" : "Marchează ca utilizat") {
                    model.markRewardAsUsed(id: redeemed.id)
                }
                Button(isEnglish ? "Cancel" : "Anulează", role: .cancel) {}
            } message: {
                Text(isEnglish ? "The voucher will be moved to the used vouchers archive." : "Voucherul va fi mutat în arhiva voucherelor utilizate.")
            }
        }
    }

    @ViewBuilder
    private var walletToastView: some View {
        HStack(spacing: 10) {
            Image(systemName: "wallet.pass.fill")
                .font(.headline)
                .foregroundStyle(.white)
            Text(isEnglish ? "Voucher added to Apple Wallet!" : "Voucher adăugat în Apple Wallet!")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.white)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
        .background(
            Capsule()
                .fill(Color.black.opacity(0.92))
                .shadow(color: Color.black.opacity(0.2), radius: 10, y: 5)
        )
        .padding(.bottom, 20)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}

// Custom horizontal line shape for perforated pass divider
struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: 0, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.width, y: rect.midY))
        return path
    }
}

// MARK: - My Vouchers Sheet (History & Wallet)

struct MyVouchersSheet: View {
    let onSelectVoucher: (RedeemedReward) -> Void
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @State private var selectedTab = 0

    private var isEnglish: Bool {
        storedLanguage == "en"
    }

    private var activeList: [RedeemedReward] {
        model.activeRedeemedRewards
    }

    private var usedList: [RedeemedReward] {
        model.usedRedeemedRewards
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Tip", selection: $selectedTab) {
                    Text(isEnglish ? "Active (\(activeList.count))" : "Active (\(activeList.count))").tag(0)
                    Text(isEnglish ? "Used (\(usedList.count))" : "Utilizate (\(usedList.count))").tag(1)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, Eco.Spacing.xl)
                .padding(.vertical, 12)

                let currentList = selectedTab == 0 ? activeList : usedList

                if currentList.isEmpty {
                    VStack(spacing: 14) {
                        Spacer()
                        Image(systemName: selectedTab == 0 ? "ticket" : "checkmark.seal")
                            .font(.system(size: 50))
                            .foregroundStyle(.secondary)
                        Text(selectedTab == 0 ? (isEnglish ? "No active vouchers" : "Niciun voucher activ") : (isEnglish ? "No used vouchers" : "Niciun voucher utilizat"))
                            .font(.headline.weight(.semibold))
                            .foregroundStyle(.primary)
                        Text(selectedTab == 0 ? (isEnglish ? "Explore the catalog and redeem rewards with your points." : "Explorează catalogul și revendică recompense din punctele tale.") : (isEnglish ? "Used vouchers will appear here." : "Voucherele folosite vor apărea aici."))
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 40)
                        Spacer()
                    }
                } else {
                    List {
                        ForEach(currentList) { voucher in
                            Button {
                                Eco.Haptics.tap(.light)
                                onSelectVoucher(voucher)
                            } label: {
                                HStack(spacing: 14) {
                                    ZStack {
                                        Circle()
                                            .fill(selectedTab == 0 ? Color.green.opacity(0.12) : Color.secondary.opacity(0.12))
                                            .frame(width: 44, height: 44)

                                        Image(systemName: voucher.icon)
                                            .font(.system(size: 18, weight: .semibold))
                                            .foregroundStyle(selectedTab == 0 ? .green : .secondary)
                                    }

                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(voucher.rewardTitle)
                                            .font(.subheadline.weight(.semibold))
                                            .foregroundStyle(.primary)

                                        HStack(spacing: 6) {
                                            Text(voucher.partner)
                                                .font(.caption2.weight(.bold))
                                                .foregroundStyle(.secondary)
                                            Text("•")
                                                .font(.caption2)
                                                .foregroundStyle(.secondary)
                                            Text(voucher.voucherCode)
                                                .font(.system(.caption2, design: .monospaced, weight: .bold))
                                                .foregroundStyle(.secondary)

                                            if voucher.isSavedToWallet {
                                                Image(systemName: "wallet.pass.fill")
                                                    .font(.system(size: 10, weight: .bold))
                                                    .foregroundStyle(Color(uiColor: .systemBlue))
                                            }
                                        }
                                    }

                                    Spacer()

                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(.secondary)
                                }
                                .padding(.vertical, 4)
                            }
                        }
                    }
                    .scrollContentBackground(.hidden)
                }
            }
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            .navigationTitle(isEnglish ? "Vouchers Wallet" : "Portofel Vouchere")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(isEnglish ? "Close" : "Închide") {
                        dismiss()
                    }
                }
            }
        }
    }
}

// MARK: - In-App Friend Request Notification Banner

struct InAppFriendRequestBanner: View {
    let request: EphemeralFriendRequest
    var onAccept: () -> Void
    var onDecline: () -> Void
    var onDismiss: () -> Void
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    private var isEnglish: Bool { storedLanguage == "en" }

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(Color(uiColor: .systemGreen).opacity(0.18))
                    .frame(width: 42, height: 42)
                Image(systemName: "person.crop.circle.badge.plus")
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(Color(uiColor: .systemGreen))
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(isEnglish ? "New Friend Request" : "Cerere de prietenie nouă! 🤝")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.primary)

                Text(isEnglish ? "@\(request.fromUser) wants to connect" : "@\(request.fromUser) vrea să fiți prieteni")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Spacer(minLength: 4)

            HStack(spacing: 8) {
                Button {
                    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                    onAccept()
                } label: {
                    Text(isEnglish ? "Accept" : "Acceptă")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(
                            Capsule()
                                .fill(Color(uiColor: .systemGreen))
                        )
                }
                .buttonStyle(.plain)

                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    onDecline()
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(.secondary)
                        .frame(width: 28, height: 28)
                        .background(
                            Circle()
                                .fill(Color(uiColor: .secondarySystemFill))
                        )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .fill(.ultraThinMaterial)
                .shadow(color: Color.black.opacity(0.15), radius: 16, x: 0, y: 8)
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .stroke(Color(uiColor: .systemGreen).opacity(0.35), lineWidth: 1)
                )
        )
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .onAppear {
            Task {
                try? await Task.sleep(for: .seconds(8))
                onDismiss()
            }
        }
    }
}

// MARK: - Root

struct ContentView: View {
    @State private var model = AppModel()

    @AppStorage("didFinishOnboarding") private var didFinishOnboarding = false
    @AppStorage("username") private var storedUsername: String = ""
    @AppStorage("appTheme") private var storedTheme: String = AppTheme.system.rawValue
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @AppStorage("isAuthenticated") private var isAuthenticated: Bool = false
    @AppStorage("lastSeenAppVersion") private var lastSeenAppVersion: String = ""
    @State private var forceShowOnboarding = false

    @State private var selectedTab: Tabs = .home

    private var isEnglish: Bool {
        storedLanguage == "en"
    }

    private var hasSavedAccount: Bool {
        !storedUsername.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var needsUsernameModeration: Bool {
        didFinishOnboarding && !forceShowOnboarding && hasSavedAccount && storedUsername.isProhibitedUsername
    }

    private var showingMainContent: Bool {
        didFinishOnboarding && !forceShowOnboarding && !needsUsernameModeration && (isAuthenticated || hasSavedAccount)
    }

    var body: some View {
        Group {
            if needsUsernameModeration {
                ProhibitedUsernameGateView(
                    currentUsername: storedUsername,
                    isEnglish: isEnglish,
                    onRename: { newName in
                        await model.renameExistingUsername(to: newName)
                        storedUsername = newName.sanitizedUsername
                    }
                )
                .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
            } else if showingMainContent {
                ZStack(alignment: .bottom) {
                    Group {
                        switch selectedTab {
                        case .home:
                            HomeView()
                        case .map:
                            MapView()
                        case .rewards:
                            if showRewardsTab {
                                RewardsView()
                            } else {
                                HomeView()
                            }
                        case .profil:
                            ProfilView()
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .tint(.green)
                    .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
                    .environment(model)
                    .background(Color(uiColor: .systemBackground).ignoresSafeArea())
                    .overlay(alignment: .bottom) {
                        HStack(spacing: 4) {
                            floatingTab(title: isEnglish ? "Scan" : "Scanare", icon: "viewfinder", tab: .home)
                            floatingTab(title: isEnglish ? "Map" : "Hartă", icon: "map.fill", tab: .map)
                            if showRewardsTab {
                                floatingTab(title: isEnglish ? "Rewards" : "Recompense", icon: "gift.fill", tab: .rewards)
                            }
                            floatingTab(title: isEnglish ? "Profile" : "Profil", icon: "person.fill", tab: .profil)
                        }
                        .padding(6)
                        .background {
                            Capsule()
                                .fill(.regularMaterial)
                                .allowsHitTesting(false)
                        }
                        .overlay {
                            Capsule()
                                .strokeBorder(.white.opacity(0.75), lineWidth: 1)
                                .allowsHitTesting(false)
                        }
                        .shadow(color: .black.opacity(0.11), radius: 22, x: 0, y: 8)
                        .padding(.horizontal, 28)
                        .padding(.bottom, 8)
                        .environment(model)
                    }

                    if let req = model.newFriendRequestBanner {
                        InAppFriendRequestBanner(
                            request: req,
                            onAccept: {
                                Task {
                                    await model.respondToFriendRequest(req, accept: true)
                                }
                            },
                            onDecline: {
                                Task {
                                    await model.respondToFriendRequest(req, accept: false)
                                }
                            },
                            onDismiss: {
                                withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) {
                                    model.newFriendRequestBanner = nil
                                }
                            }
                        )
                        .transition(.move(edge: .top).combined(with: .opacity))
                        .zIndex(1001)
                    }
                }
                .task {
                    while !Task.isCancelled {
                        await model.checkIncomingFriendRequests()
                        await model.checkIncomingEmojis()
                        try? await Task.sleep(for: .seconds(4))
                    }
                }
                .task {
                    while !Task.isCancelled {
                        await model.refreshFriendData()
                        try? await Task.sleep(for: .seconds(30))
                    }
                }
                .onReceive(NotificationCenter.default.publisher(for: .didReceiveFriendRequestPush)) { _ in
                    Task {
                        await model.checkIncomingFriendRequests()
                    }
                }
                .task {
                    while !Task.isCancelled {
                        await model.refreshPublicMap()
                        try? await Task.sleep(for: .seconds(15))
                    }
                }
            } else if didFinishOnboarding && !forceShowOnboarding && !isAuthenticated && hasSavedAccount {
                LoginView(onSuccess: {
                    withAnimation(Eco.Motion.standard) {
                        isAuthenticated = true
                    }
                })
                .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
            } else {
                OnboardingView(onComplete: {
                    model.reloadUser()
                    withAnimation(Eco.Motion.standard) {
                        didFinishOnboarding = true
                        forceShowOnboarding = false
                        isAuthenticated = true
                    }
                })
                .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .ckAccountDidChange)) { _ in
            Task {
                await CloudKitService.shared.checkAccountStatus()
                guard CloudKitService.shared.iCloudStatus == .available else { return }

                if (UserDefaults.standard.string(forKey: "username") ?? "").isEmpty,
                   let account = await CloudKitService.shared.autoDiscoverICloudAccount() {
                    UserDefaults.standard.set(account.username, forKey: "username")
                    UserDefaults.standard.set(account.displayName, forKey: "firstName")
                    UserDefaults.standard.set(true, forKey: "didFinishOnboarding")
                    await MainActor.run {
                        didFinishOnboarding = true
                        isAuthenticated = true
                        model.reloadUser()
                    }
                }
            }
        }
        .onAppear {
            // Cere autorizare pentru notificări dacă nu este încă activată
            Task {
                _ = await NotificationManager.shared.requestAuthorization()
            }

            // Descoperă automat identitatea semnată pe iCloud dacă este prima rulare sau reinstalare
            if !didFinishOnboarding || (UserDefaults.standard.string(forKey: "username") ?? "").isEmpty {
                Task {
                    if let account = await CloudKitService.shared.autoDiscoverICloudAccount() {
                        UserDefaults.standard.set(account.username, forKey: "username")
                        UserDefaults.standard.set(account.displayName, forKey: "firstName")
                        UserDefaults.standard.set(true, forKey: "didFinishOnboarding")
                        await MainActor.run {
                            didFinishOnboarding = true
                            isAuthenticated = true
                            model.reloadUser()
                        }
                    }
                }
            }

            let currentVersion = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
                + "-"
                + (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "")
            if lastSeenAppVersion != currentVersion {
                lastSeenAppVersion = currentVersion
            }

            model.showOnboardingCallback = {
                withAnimation(Eco.Motion.standard) {
                    isAuthenticated = false
                    forceShowOnboarding = true
                }
            }
        }
    }

    private func floatingTab(title: String, icon: String, tab: Tabs) -> some View {
        let isSelected = selectedTab == tab
        return Button {
            Eco.Haptics.tap(.light)
            selectedTab = tab
        } label: {
            VStack(spacing: 4) {
                Image(systemName: icon)
                    .font(.system(size: 20, weight: .semibold))
                    .frame(height: 24)
                Text(title)
                    .font(.system(size: 11, weight: isSelected ? .semibold : .medium, design: .rounded))
                    .lineLimit(1)
            }
            .foregroundStyle(isSelected ? Color.green : Color.primary.opacity(0.82))
            .frame(maxWidth: .infinity)
            .frame(height: 58)
            .background {
                if isSelected {
                    Capsule().fill(Color.green.opacity(0.12))
                }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

private struct ProhibitedUsernameGateView: View {
    let currentUsername: String
    let isEnglish: Bool
    let onRename: (String) async -> Void

    @State private var newUsername: String = ""
    @State private var isChecking: Bool = false
    @State private var isAvailable: Bool? = nil
    @State private var errorMessage: String? = nil
    @State private var isSaving: Bool = false
    @State private var checkTask: Task<Void, Never>? = nil

    private var cleanNew: String { newUsername.sanitizedUsername }
    private var isSyntaxValid: Bool {
        cleanNew.count >= 3
            && cleanNew.count <= 20
            && !newUsername.contains(" ")
            && cleanNew != currentUsername.sanitizedUsername
            && !cleanNew.isProhibitedUsername
            && !newUsername.isProhibitedUsername
    }
    private var canSubmit: Bool {
        isSyntaxValid && isAvailable == true && !isChecking && !isSaving
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 22) {
                Spacer()

                ZStack {
                    Circle()
                        .fill(Color.red.opacity(0.14))
                        .frame(width: 84, height: 84)
                    Image(systemName: "exclamationmark.shield.fill")
                        .font(.system(size: 38))
                        .foregroundStyle(.red)
                }

                VStack(spacing: 8) {
                    Text(isEnglish ? "Choose a new username" : "Alege un nume de utilizator nou")
                        .font(.title2.bold())
                        .multilineTextAlignment(.center)

                    Text(
                        isEnglish
                        ? "Your existing username (@\(currentUsername.sanitizedUsername)) contains prohibited extremist, totalitarian, or communist terms. Please enter another name to continue."
                        : "Numele de utilizator existent (@\(currentUsername.sanitizedUsername)) conține termeni nepermisi (totalitari, extremiști sau comuniste). Trebuie să scrii alt nume pentru a continua."
                    )
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 12)
                }

                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text(isEnglish ? "Blocked username" : "Nume actual blocat")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text("@\(currentUsername.sanitizedUsername)")
                            .font(.subheadline.weight(.semibold))
                            .strikethrough()
                            .foregroundStyle(.red)
                    }
                    .padding(12)
                    .background(Color.red.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))

                    HStack(spacing: 10) {
                        Text("@")
                            .font(.headline)
                            .foregroundStyle(isAvailable == false ? .red : (canSubmit ? .green : .secondary))
                        TextField(isEnglish ? "New username" : "Nume de utilizator nou", text: $newUsername)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .onChange(of: newUsername) { _, val in
                                let sanitized = val.sanitizedUsername
                                if val != sanitized { newUsername = sanitized }
                                runCheck(sanitized)
                            }
                        if isChecking {
                            ProgressView().controlSize(.small)
                        } else if isSyntaxValid && isAvailable == true {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
                        } else if isAvailable == false {
                            Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.red)
                        }
                    }
                    .padding(14)
                    .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))

                    if let errorMessage {
                        Text(errorMessage)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.red)
                    }

                    Button {
                        Task {
                            isSaving = true
                            await onRename(cleanNew)
                            isSaving = false
                        }
                    } label: {
                        HStack {
                            if isSaving {
                                ProgressView().tint(.white)
                            } else {
                                Text(isEnglish ? "Save new @username" : "Salvează noul @username")
                                    .font(.headline)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 50)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.green)
                    .disabled(!canSubmit)

                    Text(isEnglish ? "Your score and history remain safely preserved." : "Scorul, punctele și istoricul tău rămân păstrate în siguranță.")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .center)
                }
                .padding(18)
                .background(Color(uiColor: .systemGroupedBackground), in: RoundedRectangle(cornerRadius: 20))

                Spacer()
            }
            .padding(24)
        }
        .interactiveDismissDisabled()
    }

    private func runCheck(_ clean: String) {
        checkTask?.cancel()
        if clean.isProhibitedUsername {
            isChecking = false
            isAvailable = false
            errorMessage = isEnglish
                ? "This username is not allowed (extremist, totalitarian, or communist references). Choose another name."
                : "Acest nume de utilizator nu este permis (referințe extremiste, totalitare sau comuniste). Alege alt nume."
            return
        }
        guard clean.count >= 3 else {
            isChecking = false
            isAvailable = nil
            errorMessage = nil
            return
        }
        isChecking = true
        checkTask = Task {
            try? await Task.sleep(for: .milliseconds(220))
            guard !Task.isCancelled else { return }
            let status = await CloudKitService.shared.checkUsernameStatus(clean)
            guard !Task.isCancelled else { return }
            await MainActor.run {
                isChecking = false
                switch status {
                case .available, .ownedByCurrentICloud:
                    isAvailable = true
                    errorMessage = nil
                case .prohibited:
                    isAvailable = false
                    errorMessage = isEnglish
                        ? "This username is not allowed (extremist, totalitarian, or communist references). Choose another name."
                        : "Acest nume de utilizator nu este permis (referințe extremiste, totalitare sau comuniste). Alege alt nume."
                case .takenByOtherICloud:
                    isAvailable = false
                    errorMessage = isEnglish
                        ? "This username is already linked to another iCloud account."
                        : "Acest username este deja asociat altui cont iCloud."
                case .invalid, .reserved:
                    isAvailable = false
                    errorMessage = isEnglish
                        ? "Use 3-20 characters: only a-z, 0-9, _, and ., with no spaces."
                        : "Folosește 3-20 caractere: doar a-z, 0-9, _ și ., fără spații."
                case .error(let msg):
                    isAvailable = false
                    errorMessage = msg
                }
            }
        }
    }
}

#Preview {
    ContentView()
}
