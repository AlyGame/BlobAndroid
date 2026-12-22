import AVFoundation
import SwiftUI
import UIKit

struct NativeCameraConfiguration {
    var uploadLabel: String = ""
    var captureLabel: String = "Fotografiază zona"
    var closeLabel: String = "Închide"
    var permissionDeniedText: String = "Permite accesul la cameră pentru scanare."
    var openSettingsLabel: String = "Deschide Setările"
    var detectionIntervalSeconds: TimeInterval = 0.14 // ~7 Hz (within 5–10 Hz target)
}

struct NativeCameraCaptureResult {
    let image: UIImage
    let source: String // "camera" | "gallery"
    let confidence: Float
    let isLocked: Bool
}

final class CameraDetectionState: ObservableObject {
    @Published var confidence: Float = 0
    @Published var isLocked: Bool = false
    @Published var isCapturing: Bool = false
    @Published var permissionStatus: AVAuthorizationStatus = AVCaptureDevice.authorizationStatus(for: .video)
    @Published var isCameraUnavailable: Bool = false
    @Published var flashPulse: Bool = false
}

// MARK: - Orientation Helper

extension UIImage {
    /// Draws the image into a fresh upright bitmap context so downstream ML & Web consumers
    /// always receive pixels oriented correctly regardless of EXIF metadata.
    func normalizedUpOrientation() -> UIImage {
        if imageOrientation == .up {
            return self
        }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        return renderer.image { _ in
            draw(in: CGRect(origin: .zero, size: size))
        }
    }

    func scaledToMaxSide(_ maxSide: CGFloat) -> UIImage {
        let longest = max(size.width, size.height)
        guard longest > maxSide, longest > 0 else { return self }
        let scale = maxSide / longest
        let targetSize = CGSize(width: round(size.width * scale), height: round(size.height * scale))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        return renderer.image { _ in
            draw(in: CGRect(origin: .zero, size: targetSize))
        }
    }
}

// MARK: - Preview Layer View

private final class CameraPreviewView: UIView {
    override class var layerClass: AnyClass {
        return AVCaptureVideoPreviewLayer.self
    }

    var previewLayer: AVCaptureVideoPreviewLayer {
        return layer as! AVCaptureVideoPreviewLayer
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        previewLayer.videoGravity = .resizeAspectFill
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        backgroundColor = .clear
        previewLayer.videoGravity = .resizeAspectFill
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        previewLayer.frame = bounds
    }
}

// MARK: - Camera Controller (AVFoundation on Serial DispatchQueue)

final class AVFoundationCameraController: NSObject {
    let session = AVCaptureSession()
    let haptics = WasteHapticsEngine()

    private let sessionQueue = DispatchQueue(label: "eco.blob.camera.session", qos: .userInitiated)
    private let videoOutputQueue = DispatchQueue(label: "eco.blob.camera.video", qos: .userInitiated)
    private let photoOutput = AVCapturePhotoOutput()
    private let videoOutput = AVCaptureVideoDataOutput()
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    private var isConfigured = false
    private var shouldRunWhenActive = false
    private var lastFrameTimestamp: CFTimeInterval = 0
    private var detectionInterval: TimeInterval = 0.16 // ~6 Hz (5–10 Hz target)
    private var isAnalyzingFrame = false
    private var captureCompletion: ((UIImage?) -> Void)?

    var onDetectionUpdate: ((Float, Bool) -> Void)?
    var onFrameForDetection: ((UIImage) -> Void)?
    var onAvailabilityChanged: ((AVAuthorizationStatus, Bool) -> Void)?

    override init() {
        super.init()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleDidEnterBackground),
            name: UIApplication.didEnterBackgroundNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleWillResignActive),
            name: UIApplication.willResignActiveNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        shouldRunWhenActive = false
        let captureSession = session
        let queue = sessionQueue
        // NEVER form [weak self] inside deinit — capture session directly.
        queue.async {
            if captureSession.isRunning {
                captureSession.stopRunning()
            }
        }
    }

    func setDetectionInterval(_ interval: TimeInterval) {
        detectionInterval = max(0.10, min(0.25, interval)) // 4–10 Hz safe clamp
    }

    func startIfAuthorized() {
        shouldRunWhenActive = true
        haptics.prepare()
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        switch status {
        case .authorized:
            notifyStatus(status, unavailable: false)
            sessionQueue.async { [weak self] in
                self?.configureAndStartSession()
            }
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                guard let self = self else { return }
                let updated = AVCaptureDevice.authorizationStatus(for: .video)
                self.notifyStatus(updated, unavailable: !granted)
                if granted && self.shouldRunWhenActive {
                    self.sessionQueue.async { [weak self] in
                        self?.configureAndStartSession()
                    }
                }
            }
        default:
            notifyStatus(status, unavailable: true)
        }
    }

    func stopSession() {
        shouldRunWhenActive = false
        haptics.stop()
        let captureSession = session
        let queue = sessionQueue
        queue.async {
            if captureSession.isRunning {
                captureSession.stopRunning()
            }
        }
    }

    func capturePhoto(completion: @escaping (UIImage?) -> Void) {
        haptics.triggerShutterCapture()
        sessionQueue.async { [weak self] in
            guard let self = self, self.session.isRunning else {
                DispatchQueue.main.async { completion(nil) }
                return
            }

            if let connection = self.photoOutput.connection(with: .video) {
                self.applyCurrentOrientation(to: connection)
            }

            let settings = AVCapturePhotoSettings()
            if #available(iOS 16.0, *) {
                if self.photoOutput.maxPhotoDimensions.width > 0 {
                    settings.maxPhotoDimensions = self.photoOutput.maxPhotoDimensions
                }
            }
            settings.photoQualityPrioritization = .balanced
            self.captureCompletion = completion
            self.photoOutput.capturePhoto(with: settings, delegate: self)
        }
    }

    func updateVideoOrientation(for previewLayer: AVCaptureVideoPreviewLayer?) {
        let angle = Self.currentVideoRotationAngle()
        let orientation = Self.currentAVOrientation()

        DispatchQueue.main.async {
            if let connection = previewLayer?.connection {
                if #available(iOS 17.0, *) {
                    if connection.isVideoRotationAngleSupported(angle) {
                        connection.videoRotationAngle = angle
                    }
                } else if connection.isVideoOrientationSupported {
                    connection.videoOrientation = orientation
                }
            }
        }

        sessionQueue.async { [weak self] in
            guard let self = self else { return }
            if let videoConn = self.videoOutput.connection(with: .video) {
                self.applyCurrentOrientation(to: videoConn)
            }
            if let photoConn = self.photoOutput.connection(with: .video) {
                self.applyCurrentOrientation(to: photoConn)
            }
        }
    }

    private func configureAndStartSession() {
        if !isConfigured {
            session.beginConfiguration()
            session.sessionPreset = .photo

            guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(for: .video) else {
                session.commitConfiguration()
                notifyStatus(.authorized, unavailable: true)
                return
            }

            do {
                let input = try AVCaptureDeviceInput(device: device)
                if session.canAddInput(input) {
                    session.addInput(input)
                } else {
                    session.commitConfiguration()
                    notifyStatus(.authorized, unavailable: true)
                    return
                }
            } catch {
                session.commitConfiguration()
                notifyStatus(.authorized, unavailable: true)
                return
            }

            if session.canAddOutput(photoOutput) {
                session.addOutput(photoOutput)
                photoOutput.maxPhotoQualityPrioritization = .balanced
            }

            videoOutput.videoSettings = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
            ]
            videoOutput.alwaysDiscardsLateVideoFrames = true
            videoOutput.setSampleBufferDelegate(self, queue: videoOutputQueue)
            if session.canAddOutput(videoOutput) {
                session.addOutput(videoOutput)
            }

            if let videoConn = videoOutput.connection(with: .video) {
                applyCurrentOrientation(to: videoConn)
            }
            if let photoConn = photoOutput.connection(with: .video) {
                applyCurrentOrientation(to: photoConn)
            }

            session.commitConfiguration()
            isConfigured = true
        }

        if shouldRunWhenActive && !session.isRunning {
            session.startRunning()
        }
    }

    private func notifyStatus(_ status: AVAuthorizationStatus, unavailable: Bool) {
        DispatchQueue.main.async { [weak self] in
            self?.onAvailabilityChanged?(status, unavailable)
        }
    }

    private func applyCurrentOrientation(to connection: AVCaptureConnection) {
        if #available(iOS 17.0, *) {
            let angle = Self.currentVideoRotationAngle()
            if connection.isVideoRotationAngleSupported(angle) {
                connection.videoRotationAngle = angle
            }
        } else {
            let orientation = Self.currentAVOrientation()
            if connection.isVideoOrientationSupported {
                connection.videoOrientation = orientation
            }
        }
    }

    private static func currentInterfaceOrientation() -> UIInterfaceOrientation {
        if Thread.isMainThread {
            let scene = UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .first { $0.activationState == .foregroundActive }
            return scene?.interfaceOrientation ?? .portrait
        } else {
            var orientation: UIInterfaceOrientation = .portrait
            DispatchQueue.main.sync {
                let scene = UIApplication.shared.connectedScenes
                    .compactMap { $0 as? UIWindowScene }
                    .first { $0.activationState == .foregroundActive }
                orientation = scene?.interfaceOrientation ?? .portrait
            }
            return orientation
        }
    }

    private static func currentVideoRotationAngle() -> CGFloat {
        switch currentInterfaceOrientation() {
        case .landscapeLeft:
            return 180
        case .landscapeRight:
            return 0
        case .portraitUpsideDown:
            return 270
        default:
            return 90
        }
    }

    private static func currentAVOrientation() -> AVCaptureVideoOrientation {
        switch currentInterfaceOrientation() {
        case .landscapeLeft:
            return .landscapeLeft
        case .landscapeRight:
            return .landscapeRight
        case .portraitUpsideDown:
            return .portraitUpsideDown
        default:
            return .portrait
        }
    }

    // MARK: - App Lifecycle

    @objc private func handleDidEnterBackground() {
        sessionQueue.async { [weak self] in
            if let self = self, self.session.isRunning {
                self.session.stopRunning()
            }
        }
        haptics.stop()
    }

    @objc private func handleWillResignActive() {
        haptics.stop()
    }

    @objc private func handleDidBecomeActive() {
        guard shouldRunWhenActive else { return }
        haptics.prepare()
        sessionQueue.async { [weak self] in
            guard let self = self, self.isConfigured, !self.session.isRunning else { return }
            self.session.startRunning()
        }
    }
}

// MARK: - Photo Capture Delegate

extension AVFoundationCameraController: AVCapturePhotoCaptureDelegate {
    func photoOutput(
        _ output: AVCapturePhotoOutput,
        didFinishProcessingPhoto photo: AVCapturePhoto,
        error: Error?
    ) {
        let completion = captureCompletion
        captureCompletion = nil

        guard error == nil, let data = photo.fileDataRepresentation(), let rawImage = UIImage(data: data) else {
            DispatchQueue.main.async {
                completion?(nil)
            }
            return
        }

        let upright = rawImage.normalizedUpOrientation()
        DispatchQueue.main.async {
            completion?(upright)
        }
    }
}

// MARK: - Throttled Frame Analysis Delegate (5–10 Hz)

extension AVFoundationCameraController: AVCaptureVideoDataOutputSampleBufferDelegate {
    func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        let now = CACurrentMediaTime()
        if isAnalyzingFrame || (now - lastFrameTimestamp < detectionInterval) {
            return
        }
        lastFrameTimestamp = now

        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        isAnalyzingFrame = true
        defer { isAnalyzingFrame = false }

        // The video connection applies the current orientation to the delivered pixel buffer.
        let result = WasteDetector.shared.detect(pixelBuffer: pixelBuffer, orientation: .up)
        let maxConf = result.maxConfidence
        let locked = maxConf >= 0.85

        if let onUpdate = onDetectionUpdate {
            DispatchQueue.main.async {
                onUpdate(maxConf, locked)
            }
        }

        // 2. Optionally emit a downscaled thumbnail if a JS listener is attached
        if let onFrame = onFrameForDetection {
            let ciImage = CIImage(cvPixelBuffer: pixelBuffer)
            if let cgImage = ciContext.createCGImage(ciImage, from: ciImage.extent) {
                let thumbnail = UIImage(cgImage: cgImage).scaledToMaxSide(320)
                DispatchQueue.main.async {
                    onFrame(thumbnail)
                }
            }
        }
    }
}

// MARK: - UIViewController wrapping the live AVCaptureVideoPreviewLayer

final class AVFoundationCameraPreviewViewController: UIViewController {
    let controller: AVFoundationCameraController
    private let previewView = CameraPreviewView()

    init(controller: AVFoundationCameraController) {
        self.controller = controller
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func loadView() {
        view = previewView
        view.backgroundColor = .clear
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        previewView.previewLayer.session = controller.session
        previewView.previewLayer.videoGravity = .resizeAspectFill
        previewView.previewLayer.frame = view.bounds
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        controller.updateVideoOrientation(for: previewView.previewLayer)
        controller.startIfAuthorized()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // Always keep previewLayer synced to view bounds so no black bars/stale frames appear.
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        previewView.previewLayer.frame = view.bounds
        CATransaction.commit()
    }

    override func viewWillTransition(
        to size: CGSize,
        with coordinator: UIViewControllerTransitionCoordinator
    ) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: { [weak self] _ in
            guard let self = self else { return }
            self.previewView.previewLayer.frame = CGRect(origin: .zero, size: size)
            self.controller.updateVideoOrientation(for: self.previewView.previewLayer)
        })
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if isBeingDismissed || isMovingFromParent {
            controller.stopSession()
        }
    }
}

struct AVFoundationCameraRepresentable: UIViewControllerRepresentable {
    let controller: AVFoundationCameraController

    func makeUIViewController(context: Context) -> AVFoundationCameraPreviewViewController {
        return AVFoundationCameraPreviewViewController(controller: controller)
    }

    func updateUIViewController(_ uiViewController: AVFoundationCameraPreviewViewController, context: Context) {
        uiViewController.controller.updateVideoOrientation(
            for: uiViewController.view.layer as? AVCaptureVideoPreviewLayer
        )
    }
}

// MARK: - Reactive Corner Framing Brackets

struct CornerBracketsShape: Shape {
    var cornerLength: CGFloat = 34
    var cornerRadius: CGFloat = 18

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let l = min(cornerLength, min(rect.width, rect.height) * 0.35)
        let r = min(cornerRadius, l * 0.65)
        let minX = rect.minX
        let maxX = rect.maxX
        let minY = rect.minY
        let maxY = rect.maxY

        // Top-left
        path.move(to: CGPoint(x: minX, y: minY + l))
        path.addLine(to: CGPoint(x: minX, y: minY + r))
        path.addQuadCurve(to: CGPoint(x: minX + r, y: minY), control: CGPoint(x: minX, y: minY))
        path.addLine(to: CGPoint(x: minX + l, y: minY))

        // Top-right
        path.move(to: CGPoint(x: maxX - l, y: minY))
        path.addLine(to: CGPoint(x: maxX - r, y: minY))
        path.addQuadCurve(to: CGPoint(x: maxX, y: minY + r), control: CGPoint(x: maxX, y: minY))
        path.addLine(to: CGPoint(x: maxX, y: minY + l))

        // Bottom-right
        path.move(to: CGPoint(x: maxX, y: maxY - l))
        path.addLine(to: CGPoint(x: maxX, y: maxY - r))
        path.addQuadCurve(to: CGPoint(x: maxX - r, y: maxY), control: CGPoint(x: maxX, y: maxY))
        path.addLine(to: CGPoint(x: maxX - l, y: maxY))

        // Bottom-left
        path.move(to: CGPoint(x: minX + l, y: maxY))
        path.addLine(to: CGPoint(x: minX + r, y: maxY))
        path.addQuadCurve(to: CGPoint(x: minX, y: maxY - r), control: CGPoint(x: minX, y: maxY))
        path.addLine(to: CGPoint(x: minX, y: maxY - l))

        return path
    }
}

struct ReactiveCornerBracketsView: View {
    let confidence: Float
    let isLocked: Bool

    private var clamped: CGFloat {
        CGFloat(max(0, min(1, confidence)))
    }

    private var bracketColor: Color {
        if isLocked || clamped >= 0.88 {
            return Color(red: 48 / 255, green: 209 / 255, blue: 88 / 255) // #30D158
        } else if clamped >= 0.55 {
            return Color(red: 132 / 255, green: 235 / 255, blue: 152 / 255)
        } else if clamped >= 0.25 {
            return Color.white.opacity(0.88)
        } else {
            return Color.white.opacity(0.65)
        }
    }

    private var scale: CGFloat {
        if isLocked {
            return 0.90
        }
        return 1.0 - (clamped * 0.08)
    }

    private var lineWidth: CGFloat {
        if isLocked || clamped >= 0.80 {
            return 4.0
        }
        return 2.6 + clamped * 1.1
    }

    private var glowRadius: CGFloat {
        if isLocked || clamped >= 0.82 {
            return 12
        } else if clamped >= 0.45 {
            return 5
        }
        return 0
    }

    var body: some View {
        CornerBracketsShape(cornerLength: isLocked ? 42 : 34, cornerRadius: 18)
            .stroke(
                bracketColor,
                style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round)
            )
            .frame(width: 224, height: 224)
            .scaleEffect(scale)
            .shadow(color: bracketColor.opacity(isLocked ? 0.75 : Double(clamped) * 0.4), radius: glowRadius)
            .animation(.spring(response: 0.26, dampingFraction: 0.72), value: isLocked)
            .animation(.easeOut(duration: 0.16), value: confidence)
            .allowsHitTesting(false)
    }
}

// MARK: - Full-Screen Native Camera Modal (Exact Shared Layout)

struct NativeCameraModalView: View {
    let config: NativeCameraConfiguration
    let cameraController: AVFoundationCameraController
    @ObservedObject var state: CameraDetectionState
    let onClose: () -> Void
    let onCaptured: (NativeCameraCaptureResult) -> Void

    @State private var shutterPressed = false

    private let brandGreen = Color(red: 47 / 255, green: 209 / 255, blue: 88 / 255)

    var body: some View {
        ZStack {
            // 1. Live AVFoundation camera preview filling the full screen (never obscured)
            if state.permissionStatus == .authorized && !state.isCameraUnavailable {
                AVFoundationCameraRepresentable(controller: cameraController)
                    .ignoresSafeArea()
            } else {
                // Non-camera fallback background when permission is denied or unavailable
                Color(red: 16 / 255, green: 18 / 255, blue: 16 / 255)
                    .ignoresSafeArea()

                VStack(spacing: 16) {
                    Text(config.permissionDeniedText)
                        .font(.system(size: 14.5))
                        .foregroundColor(Color.white.opacity(0.78))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 270)

                    if state.permissionStatus == .denied || state.permissionStatus == .restricted {
                        Button(action: openAppSettings) {
                            Text(config.openSettingsLabel)
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundColor(.white)
                                .padding(.horizontal, 18)
                                .padding(.vertical, 10)
                                .background(Color.white.opacity(0.14))
                                .clipShape(Capsule())
                        }
                    }
                }
                .padding(.horizontal, 28)
            }

            // Brief subtle shutter flash overlay (transparent by default)
            if state.flashPulse {
                Color.white.opacity(0.28)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
                    .transition(.opacity)
            }

            // 2. Top & Bottom Controls (transparent container so preview shines through)
            VStack {
                // Top Bar: Close right
                HStack {
                    Spacer()

                    Button(action: dismissCleanly) {
                        Image(systemName: "xmark")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundColor(.white)
                            .frame(width: 44, height: 44)
                            .background(Color.black.opacity(0.45))
                            .background(.ultraThinMaterial, in: Circle())
                            .clipShape(Circle())
                    }
                    .accessibilityLabel(config.closeLabel)
                }
                .padding(.horizontal, 20)
                .padding(.top, 14)

                Spacer()

                // Bottom Shutter Bar
                VStack(spacing: 12) {
                    Button(action: triggerCapture) {
                        ZStack {
                            Circle()
                                .stroke(Color.white, lineWidth: 4)
                                .frame(width: 80, height: 80)

                            Circle()
                                .fill(state.isCapturing ? brandGreen : Color.white)
                                .frame(width: 64, height: 64)
                                .scaleEffect(shutterPressed ? 0.88 : 1.0)
                        }
                        .animation(.easeOut(duration: 0.12), value: shutterPressed)
                        .animation(.easeOut(duration: 0.16), value: state.isCapturing)
                    }
                    .disabled(state.isCapturing || state.permissionStatus != .authorized || state.isCameraUnavailable)
                    .opacity((state.permissionStatus == .authorized && !state.isCameraUnavailable) ? 1.0 : 0.45)
                    .simultaneousGesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { _ in shutterPressed = true }
                            .onEnded { _ in shutterPressed = false }
                    )
                    .accessibilityLabel(config.captureLabel)

                    Text(config.captureLabel)
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(Color.white.opacity(0.92))
                }
                .padding(.bottom, 30)
            }
        }
        .preferredColorScheme(.dark)
    }

    private func triggerCapture() {
        guard !state.isCapturing else { return }
        state.isCapturing = true
        withAnimation(.easeOut(duration: 0.08)) {
            state.flashPulse = true
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.10) {
            withAnimation(.easeOut(duration: 0.16)) {
                state.flashPulse = false
            }
        }

        cameraController.capturePhoto { image in
            state.isCapturing = false
            guard let image = image else { return }
            cameraController.stopSession()
            onCaptured(
                NativeCameraCaptureResult(
                    image: image,
                    source: "camera",
                    confidence: state.confidence,
                    isLocked: state.isLocked
                )
            )
        }
    }

    private func dismissCleanly() {
        cameraController.stopSession()
        onClose()
    }

    private func openAppSettings() {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
        UIApplication.shared.open(url)
    }
}

// MARK: - SwiftUI fullScreenCover Presenter Bridge (from UIKit / Capacitor)

final class NativeCameraModalPresenter {
    private let config: NativeCameraConfiguration
    private let cameraController = AVFoundationCameraController()
    private let state = CameraDetectionState()
    private var hostingController: UIHostingController<NativeCameraModalView>?

    var onFrameForDetection: ((UIImage) -> Void)?

    init(config: NativeCameraConfiguration) {
        self.config = config
        self.cameraController.setDetectionInterval(config.detectionIntervalSeconds)
        self.cameraController.onAvailabilityChanged = { [weak self] status, unavailable in
            self?.state.permissionStatus = status
            self?.state.isCameraUnavailable = unavailable
        }
        self.cameraController.onDetectionUpdate = { [weak self] confidence, isLocked in
            self?.updateDetectionState(confidence: confidence, isLocked: isLocked)
        }
        self.cameraController.onFrameForDetection = { [weak self] frame in
            self?.onFrameForDetection?(frame)
        }
    }

    func updateDetectionState(confidence: Float, isLocked: Bool) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let clamped = max(0, min(1, confidence))
            self.state.confidence = clamped
            self.state.isLocked = isLocked
        }
    }

    func present(
        from parent: UIViewController,
        onClose: @escaping () -> Void,
        onCaptured: @escaping (NativeCameraCaptureResult) -> Void
    ) {
        let modalView = NativeCameraModalView(
            config: config,
            cameraController: cameraController,
            state: state,
            onClose: { [weak self] in
                self?.dismiss(completion: onClose)
            },
            onCaptured: { [weak self] result in
                self?.dismiss {
                    onCaptured(result)
                }
            }
        )

        let host = UIHostingController(rootView: modalView)
        host.modalPresentationStyle = .fullScreen
        host.modalTransitionStyle = .coverVertical
        host.view.backgroundColor = .clear
        self.hostingController = host

        parent.present(host, animated: true)
    }

    func dismiss(completion: (() -> Void)? = nil) {
        cameraController.stopSession()
        guard let host = hostingController else {
            completion?()
            return
        }
        hostingController = nil
        host.dismiss(animated: true, completion: completion)
    }
}
