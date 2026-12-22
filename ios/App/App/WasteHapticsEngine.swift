import CoreHaptics
import UIKit

/// Progressive haptic feedback engine for waste detection confidence and shutter capture.
///
/// Escalation levels:
/// - Level 0 (idle / scanning): silent
/// - Level 1 (low confidence / hint): ultra-light micro-tick
/// - Level 2 (medium confidence / tracking): short rhythmic pulse with increasing intensity & sharpness
/// - Level 3 (high confidence / almost locked): brief rising ramp / building tension
/// - Level 4 (waste detected / lock confirmed): firm, unmistakable confirmation impact
/// - Shutter capture: distinct, crisp tactile snap
final class WasteHapticsEngine {
    enum DetectionLevel: Int {
        case idle = 0
        case hint = 1
        case tracking = 2
        case almostLocked = 3
        case locked = 4
    }

    private var engine: CHHapticEngine?
    private let supportsHaptics: Bool
    private var isEngineRunning = false

    // Fallback UIKit feedback generators
    private let selectionGenerator = UISelectionFeedbackGenerator()
    private let lightImpact = UIImpactFeedbackGenerator(style: .light)
    private let mediumImpact = UIImpactFeedbackGenerator(style: .medium)
    private let rigidImpact = UIImpactFeedbackGenerator(style: .rigid)
    private let heavyImpact = UIImpactFeedbackGenerator(style: .heavy)
    private let notificationGenerator = UINotificationFeedbackGenerator()

    // Debounce / cooldown tracking
    private var lastTriggerTime: TimeInterval = 0
    private var lastLevel: DetectionLevel = .idle
    private var hasFiredLockConfirmation = false
    private var lastConfidence: Float = 0

    init() {
        self.supportsHaptics = CHHapticEngine.capabilitiesForHardware().supportsHaptics
        prepare()
    }

    deinit {
        let currentEngine = engine
        engine = nil
        isEngineRunning = false
        currentEngine?.stop(completionHandler: nil)
    }

    func prepare() {
        selectionGenerator.prepare()
        lightImpact.prepare()
        mediumImpact.prepare()
        rigidImpact.prepare()
        heavyImpact.prepare()
        notificationGenerator.prepare()

        guard supportsHaptics else { return }

        if engine == nil {
            do {
                let hapticEngine = try CHHapticEngine()
                hapticEngine.playsHapticsOnly = true
                hapticEngine.isAutoShutdownEnabled = true

                hapticEngine.resetHandler = { [weak self] in
                    guard let self = self else { return }
                    self.isEngineRunning = false
                    self.startEngineIfNeeded()
                }

                hapticEngine.stoppedHandler = { [weak self] _ in
                    self?.isEngineRunning = false
                }

                self.engine = hapticEngine
            } catch {
                self.engine = nil
                self.isEngineRunning = false
                return
            }
        }

        startEngineIfNeeded()
    }

    func stop() {
        hasFiredLockConfirmation = false
        lastLevel = .idle
        lastConfidence = 0

        guard let engine = engine else { return }
        engine.stop(completionHandler: { [weak self] _ in
            self?.isEngineRunning = false
        })
    }

    func resetState() {
        lastLevel = .idle
        lastConfidence = 0
        hasFiredLockConfirmation = false
        lastTriggerTime = 0
    }

    /// Maps raw detection confidence (0...1) and lock flag to an escalating haptic level.
    static func level(for confidence: Float, isLocked: Bool) -> DetectionLevel {
        if isLocked || confidence >= 0.88 {
            return .locked
        } else if confidence >= 0.68 {
            return .almostLocked
        } else if confidence >= 0.40 {
            return .tracking
        } else if confidence >= 0.15 {
            return .hint
        } else {
            return .idle
        }
    }

    /// Drives progressive haptic feedback from the latest detection output with cooldown throttling.
    func updateDetectionState(confidence: Float, isLocked: Bool) {
        let clamped = max(0, min(1, confidence))
        let newLevel = Self.level(for: clamped, isLocked: isLocked)
        let now = CACurrentMediaTime()
        let elapsed = now - lastTriggerTime

        // Reset lock latch when confidence drops below tracking threshold
        if newLevel.rawValue < DetectionLevel.almostLocked.rawValue {
            hasFiredLockConfirmation = false
        }

        // Handle idle
        if newLevel == .idle {
            lastLevel = .idle
            lastConfidence = clamped
            return
        }

        // Avoid re-spamming lock confirmation while already locked
        if newLevel == .locked {
            if hasFiredLockConfirmation && elapsed < 1.2 {
                lastLevel = .locked
                lastConfidence = clamped
                return
            }
            if !hasFiredLockConfirmation {
                hasFiredLockConfirmation = true
                lastTriggerTime = now
                lastLevel = .locked
                lastConfidence = clamped
                playLockConfirmation()
                return
            }
            // Optional gentle hold heartbeat would be distracting; stay latched until unlock.
            return
        }

        let escalated = newLevel.rawValue > lastLevel.rawValue
        let cooldown = cooldownInterval(for: newLevel)

        // Fire immediately on upward level transitions (with tiny 90ms floor), otherwise obey cooldown
        if (escalated && elapsed >= 0.09) || elapsed >= cooldown {
            lastTriggerTime = now
            lastLevel = newLevel
            lastConfidence = clamped

            switch newLevel {
            case .idle:
                break
            case .hint:
                playHintMicroTick(confidence: clamped)
            case .tracking:
                playTrackingPulse(confidence: clamped)
            case .almostLocked:
                playRisingRamp(confidence: clamped)
            case .locked:
                playLockConfirmation()
            }
        } else {
            lastConfidence = clamped
        }
    }

    /// Distinct, crisp tactile snap when taking a photo.
    func triggerShutterCapture() {
        if supportsHaptics, let pattern = makeShutterPattern() {
            play(pattern: pattern) { [weak self] in
                self?.rigidImpact.impactOccurred(intensity: 0.92)
                self?.rigidImpact.prepare()
            }
        } else {
            rigidImpact.impactOccurred(intensity: 0.92)
            rigidImpact.prepare()
        }
    }

    // MARK: - Cooldowns

    private func cooldownInterval(for level: DetectionLevel) -> TimeInterval {
        switch level {
        case .idle:
            return 1.5
        case .hint:
            return 0.65
        case .tracking:
            return 0.42
        case .almostLocked:
            return 0.36
        case .locked:
            return 0.90
        }
    }

    // MARK: - Haptic Patterns

    private func playHintMicroTick(confidence: Float) {
        let t = max(0, min(1, (confidence - 0.15) / 0.25))
        let intensity = 0.20 + t * 0.14
        let sharpness = 0.28 + t * 0.17

        if supportsHaptics, let pattern = makeTransientPattern(intensity: intensity, sharpness: sharpness) {
            play(pattern: pattern) { [weak self] in
                self?.selectionGenerator.selectionChanged()
                self?.selectionGenerator.prepare()
            }
        } else {
            selectionGenerator.selectionChanged()
            selectionGenerator.prepare()
        }
    }

    private func playTrackingPulse(confidence: Float) {
        let t = max(0, min(1, (confidence - 0.40) / 0.28))
        let intensity1 = 0.34 + t * 0.20
        let intensity2 = 0.46 + t * 0.22
        let sharpness = 0.45 + t * 0.22

        if supportsHaptics, let pattern = makeDoublePulsePattern(
            firstIntensity: intensity1,
            secondIntensity: intensity2,
            sharpness: sharpness,
            gap: 0.075 - Double(t) * 0.02
        ) {
            play(pattern: pattern) { [weak self] in
                self?.lightImpact.impactOccurred(intensity: CGFloat(intensity2))
                self?.lightImpact.prepare()
            }
        } else {
            lightImpact.impactOccurred(intensity: CGFloat(intensity2))
            lightImpact.prepare()
        }
    }

    private func playRisingRamp(confidence: Float) {
        let t = max(0, min(1, (confidence - 0.68) / 0.20))

        if supportsHaptics, let pattern = makeRisingRampPattern(progress: t) {
            play(pattern: pattern) { [weak self] in
                self?.mediumImpact.impactOccurred(intensity: CGFloat(0.65 + t * 0.25))
                self?.mediumImpact.prepare()
            }
        } else {
            mediumImpact.impactOccurred(intensity: CGFloat(0.65 + t * 0.25))
            mediumImpact.prepare()
        }
    }

    private func playLockConfirmation() {
        if supportsHaptics, let pattern = makeLockPattern() {
            play(pattern: pattern) { [weak self] in
                self?.notificationGenerator.notificationOccurred(.success)
                self?.heavyImpact.impactOccurred(intensity: 0.95)
                self?.notificationGenerator.prepare()
                self?.heavyImpact.prepare()
            }
        } else {
            notificationGenerator.notificationOccurred(.success)
            heavyImpact.impactOccurred(intensity: 0.95)
            notificationGenerator.prepare()
            heavyImpact.prepare()
        }
    }

    // MARK: - CoreHaptics Builders

    private func startEngineIfNeeded() {
        guard supportsHaptics, let engine = engine, !isEngineRunning else { return }
        do {
            try engine.start()
            isEngineRunning = true
        } catch {
            isEngineRunning = false
        }
    }

    private func play(pattern: CHHapticPattern, fallback: @escaping () -> Void) {
        guard let engine = engine else {
            fallback()
            return
        }
        startEngineIfNeeded()
        do {
            let player = try engine.makePlayer(with: pattern)
            try player.start(atTime: CHHapticTimeImmediate)
        } catch {
            isEngineRunning = false
            fallback()
        }
    }

    private func makeTransientPattern(intensity: Float, sharpness: Float) -> CHHapticPattern? {
        let event = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness),
            ],
            relativeTime: 0
        )
        return try? CHHapticPattern(events: [event], parameters: [])
    }

    private func makeDoublePulsePattern(
        firstIntensity: Float,
        secondIntensity: Float,
        sharpness: Float,
        gap: TimeInterval
    ) -> CHHapticPattern? {
        let first = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: firstIntensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness),
            ],
            relativeTime: 0
        )
        let second = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: secondIntensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: min(1.0, sharpness + 0.12)),
            ],
            relativeTime: gap
        )
        return try? CHHapticPattern(events: [first, second], parameters: [])
    }

    private func makeRisingRampPattern(progress: Float) -> CHHapticPattern? {
        let baseIntensity = 0.28 + progress * 0.18
        let peakIntensity = 0.72 + progress * 0.20

        let continuous = CHHapticEvent(
            eventType: .hapticContinuous,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: baseIntensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.40),
            ],
            relativeTime: 0,
            duration: 0.14
        )
        let intensityCurve = CHHapticParameterCurve(
            parameterID: .hapticIntensityControl,
            controlPoints: [
                CHHapticParameterCurve.ControlPoint(relativeTime: 0.0, value: 0.35),
                CHHapticParameterCurve.ControlPoint(relativeTime: 0.09, value: 0.85),
                CHHapticParameterCurve.ControlPoint(relativeTime: 0.14, value: 1.0),
            ],
            relativeTime: 0
        )
        let sharpnessCurve = CHHapticParameterCurve(
            parameterID: .hapticSharpnessControl,
            controlPoints: [
                CHHapticParameterCurve.ControlPoint(relativeTime: 0.0, value: 0.35),
                CHHapticParameterCurve.ControlPoint(relativeTime: 0.14, value: 0.85),
            ],
            relativeTime: 0
        )
        let crest = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: peakIntensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.78),
            ],
            relativeTime: 0.145
        )
        return try? CHHapticPattern(events: [continuous, crest], parameterCurves: [intensityCurve, sharpnessCurve])
    }

    private func makeLockPattern() -> CHHapticPattern? {
        let impact = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: 1.0),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.90),
            ],
            relativeTime: 0
        )
        let resonance = CHHapticEvent(
            eventType: .hapticContinuous,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.55),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.55),
            ],
            relativeTime: 0.018,
            duration: 0.09
        )
        let seal = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.82),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.72),
            ],
            relativeTime: 0.115
        )
        return try? CHHapticPattern(events: [impact, resonance, seal], parameters: [])
    }

    private func makeShutterPattern() -> CHHapticPattern? {
        let clickDown = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.92),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.95),
            ],
            relativeTime: 0
        )
        let release = CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.42),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.60),
            ],
            relativeTime: 0.045
        )
        return try? CHHapticPattern(events: [clickDown, release], parameters: [])
    }
}
