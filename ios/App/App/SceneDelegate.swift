import UIKit
import Capacitor
import CoreHaptics
import AudioToolbox
import Security

class BlobBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(EcoHapticsPlugin())
        bridge?.registerPluginInstance(LegacyBlobMigrationPlugin())
    }
}

@objc(LegacyBlobMigrationPlugin)
public class LegacyBlobMigrationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LegacyBlobMigrationPlugin"
    public let jsName = "LegacyBlobMigration"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "readLegacyState", returnType: CAPPluginReturnPromise)
    ]

    private struct LegacyEnvReport: Decodable {
        let id: UUID?
        let latitude: Double
        let longitude: Double
        let pollutionScore: Int
        let detectionResult: String
        let timeStamp: Date
        let username: String?
        let pointsEarned: Int?
        let frequencyTitle: String?
        let frequencyDescription: String?
    }

    private func readKeychainString(tag: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: tag,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess,
              let data = item as? Data,
              let value = String(data: data, encoding: .utf8),
              !value.isEmpty else {
            return nil
        }
        return value
    }

    @objc public func readLegacyState(_ call: CAPPluginCall) {
        let defaults = UserDefaults.standard
        let username = (defaults.string(forKey: "username") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let firstName = (defaults.string(forKey: "firstName") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let didFinishOnboarding = defaults.bool(forKey: "didFinishOnboarding")

        let storedPoints = defaults.object(forKey: "blob.userPoints") != nil ? defaults.integer(forKey: "blob.userPoints") : 0
        let highWaterMark = defaults.object(forKey: "blob.pointsHighWaterMark") != nil ? defaults.integer(forKey: "blob.pointsHighWaterMark") : 0
        let effectivePoints = max(0, max(storedPoints, highWaterMark))

        let language = defaults.string(forKey: "appLanguage") ?? ""
        let theme = defaults.string(forKey: "appTheme") ?? ""
        let legacyDeviceUUID = readKeychainString(tag: "com.sebastian.blob.deviceUUID") ?? ""

        var reportsPayload: [[String: Any]] = []
        if let reportsData = defaults.data(forKey: "blob.reports"),
           let decoded = try? JSONDecoder().decode([LegacyEnvReport].self, from: reportsData) {
            reportsPayload = decoded.map { r in
                [
                    "id": (r.id ?? UUID()).uuidString,
                    "latitude": r.latitude,
                    "longitude": r.longitude,
                    "pollutionScore": r.pollutionScore,
                    "detectionResult": r.detectionResult,
                    "timestamp": Int64(r.timeStamp.timeIntervalSince1970 * 1000.0),
                    "username": (r.username?.isEmpty == false ? r.username! : username),
                    "pointsEarned": r.pointsEarned ?? 0,
                    "frequencyTitle": r.frequencyTitle ?? "",
                    "frequencyDescription": r.frequencyDescription ?? ""
                ]
            }
        } else if let cached = defaults.array(forKey: "ck_cached_reports") as? [[String: Any]] {
            reportsPayload = cached.compactMap { d in
                guard let lat = d["lat"] as? Double,
                      let lon = d["lon"] as? Double,
                      let score = d["score"] as? Int,
                      let result = d["result"] as? String,
                      let ts = d["ts"] as? Double else {
                    return nil
                }
                let rUser = (d["user"] as? String) ?? username
                if !username.isEmpty && rUser.lowercased() != username.lowercased() {
                    return nil
                }
                return [
                    "id": UUID().uuidString,
                    "latitude": lat,
                    "longitude": lon,
                    "pollutionScore": score,
                    "detectionResult": result,
                    "timestamp": Int64(ts * 1000.0),
                    "username": rUser,
                    "pointsEarned": 0,
                    "frequencyTitle": "",
                    "frequencyDescription": ""
                ]
            }
        }

        var avatarDataUrl = ""
        if let imgData = defaults.data(forKey: "blob.profileImageData"),
           let img = UIImage(data: imgData) {
            let maxSide: CGFloat = 220
            let scale = min(1.0, maxSide / max(img.size.width, img.size.height))
            let targetSize = CGSize(width: max(1, img.size.width * scale), height: max(1, img.size.height * scale))
            let renderer = UIGraphicsImageRenderer(size: targetSize)
            let resized = renderer.image { _ in
                img.draw(in: CGRect(origin: .zero, size: targetSize))
            }
            if let jpeg = resized.jpegData(compressionQuality: 0.72) {
                avatarDataUrl = "data:image/jpeg;base64,\(jpeg.base64EncodedString())"
            }
        }

        let hasLegacyData = !username.isEmpty && (didFinishOnboarding || effectivePoints > 0 || !reportsPayload.isEmpty)
        call.resolve([
            "found": hasLegacyData,
            "username": username,
            "firstName": firstName,
            "points": effectivePoints,
            "language": language,
            "theme": theme,
            "deviceUUID": legacyDeviceUUID,
            "avatarDataUrl": avatarDataUrl,
            "reports": reportsPayload
        ])
    }
}


@objc(EcoHapticsPlugin)
public class EcoHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "EcoHapticsPlugin"
    public let jsName = "EcoHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "notification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureLong", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startRamping", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRamping", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRampingWithFinish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playPaymentSuccessFeedback", returnType: CAPPluginReturnPromise)
    ]

    private var hapticEngine: CHHapticEngine?
    private var paymentHapticEngine: CHHapticEngine?
    private var activePlayer: CHHapticAdvancedPatternPlayer?
    private var timerTask: Task<Void, Never>?

    private var supportsHaptics: Bool {
        CHHapticEngine.capabilitiesForHardware().supportsHaptics
    }

    @objc public func tap(_ call: CAPPluginCall) {
        let styleStr = call.getString("style") ?? "light"
        DispatchQueue.main.async {
            let style: UIImpactFeedbackGenerator.FeedbackStyle
            switch styleStr {
            case "medium": style = .medium
            case "heavy": style = .heavy
            case "rigid": style = .rigid
            default: style = .light
            }
            let gen = UIImpactFeedbackGenerator(style: style)
            gen.prepare()
            gen.impactOccurred()
        }
        call.resolve()
    }

    @objc public func notification(_ call: CAPPluginCall) {
        let typeStr = call.getString("type") ?? "success"
        DispatchQueue.main.async {
            let type: UINotificationFeedbackGenerator.FeedbackType
            switch typeStr {
            case "warning": type = .warning
            case "error": type = .error
            default: type = .success
            }
            let gen = UINotificationFeedbackGenerator()
            gen.prepare()
            gen.notificationOccurred(type)
        }
        call.resolve()
    }

    @objc public func captureLong(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let gen = UIImpactFeedbackGenerator(style: .heavy)
            gen.prepare()
            if self.supportsHaptics {
                gen.impactOccurred(intensity: 1.0)
            } else {
                gen.impactOccurred()
            }
        }
        call.resolve()
    }

    @objc public func startRamping(_ call: CAPPluginCall) {
        let duration = call.getDouble("duration") ?? 3.0
        DispatchQueue.main.async {
            self.startRampingOnMain(duration: duration)
        }
        call.resolve()
    }

    @objc public func stopRamping(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.stopRampingOnMain()
        }
        call.resolve()
    }

    @objc public func stopRampingWithFinish(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.stopRampingOnMain()
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred(intensity: 1.0)
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(75))
                UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: 1.0)
            }
        }
        call.resolve()
    }

    @objc public func playPaymentSuccessFeedback(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            AudioServicesPlayAlertSound(1407)
            let instantImpact = UIImpactFeedbackGenerator(style: .rigid)
            instantImpact.prepare()
            instantImpact.impactOccurred(intensity: 1.0)

            if self.supportsHaptics {
                do {
                    if self.paymentHapticEngine == nil {
                        self.paymentHapticEngine = try CHHapticEngine()
                        self.paymentHapticEngine?.resetHandler = { [weak self] in
                            try? self?.paymentHapticEngine?.start()
                        }
                    }
                    try self.paymentHapticEngine?.start()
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
                    let player = try self.paymentHapticEngine?.makePlayer(with: pattern)
                    try player?.start(atTime: CHHapticTimeImmediate)
                } catch {
                    self.playPaymentFallbackSequence()
                }
            } else {
                self.playPaymentFallbackSequence()
            }
            self.playPaymentFallbackSequence()
        }
        call.resolve()
    }

    private func playPaymentFallbackSequence() {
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

    private func startRampingOnMain(duration: TimeInterval) {
        stopRampingOnMain()

        let initialGen = UIImpactFeedbackGenerator(style: .medium)
        initialGen.prepare()
        initialGen.impactOccurred(intensity: 0.85)

        if supportsHaptics {
            do {
                if hapticEngine == nil {
                    hapticEngine = try CHHapticEngine()
                    hapticEngine?.resetHandler = { [weak self] in
                        try? self?.hapticEngine?.start()
                    }
                }
                try hapticEngine?.start()

                var events: [CHHapticEvent] = []
                let initialIntensity = CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.35)
                let initialSharpness = CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.30)
                events.append(CHHapticEvent(
                    eventType: .hapticContinuous,
                    parameters: [initialIntensity, initialSharpness],
                    relativeTime: 0.02,
                    duration: duration
                ))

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

                for (time, intVal, sharpVal) in tickTimes where time < duration {
                    events.append(CHHapticEvent(
                        eventType: .hapticTransient,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: intVal),
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpVal)
                        ],
                        relativeTime: time
                    ))
                }

                let intensityCurve = CHHapticParameterCurve(
                    parameterID: .hapticIntensityControl,
                    controlPoints: [
                        .init(relativeTime: 0.0, value: 0.35),
                        .init(relativeTime: duration * 0.25, value: 0.55),
                        .init(relativeTime: duration * 0.50, value: 0.75),
                        .init(relativeTime: duration * 0.75, value: 0.90),
                        .init(relativeTime: duration, value: 1.0)
                    ],
                    relativeTime: 0
                )
                let sharpnessCurve = CHHapticParameterCurve(
                    parameterID: .hapticSharpnessControl,
                    controlPoints: [
                        .init(relativeTime: 0.0, value: 0.30),
                        .init(relativeTime: duration * 0.25, value: 0.50),
                        .init(relativeTime: duration * 0.50, value: 0.75),
                        .init(relativeTime: duration * 0.75, value: 0.90),
                        .init(relativeTime: duration, value: 1.0)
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

    private func startPulseFallback(duration: TimeInterval) {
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

    private func stopRampingOnMain() {
        timerTask?.cancel()
        timerTask = nil
        try? activePlayer?.stop(atTime: CHHapticTimeImmediate)
        activePlayer = nil
        hapticEngine?.stop(completionHandler: nil)
        hapticEngine = nil
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = BlobBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
