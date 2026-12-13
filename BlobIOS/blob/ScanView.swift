//
//  ScanView.swift
//  blob
//
//  Created by Sebastian on 19/07/2026.
//  Native Apple HIG style — system materials, standard controls.
//

import SwiftUI
import AVFoundation
import Vision
import CoreML
import Combine

struct CameraView: View {

    @StateObject private var camera = CameraModel()
    @Environment(\.dismiss) private var dismiss

    @State private var isProcessing = false

    var onScanResult: (MLAnalysisResult, UIImage) -> Void = { _, _ in }

    var body: some View {
        ZStack {
            CameraPreview(session: camera.session)
                .ignoresSafeArea()
                .onChange(of: camera.capturedImage) {
                    guard let image = camera.capturedImage, !isProcessing else { return }

                    isProcessing = true

                    DispatchQueue.global(qos: .userInitiated).async {
                        let result = MachineLearning.shared.analyzeDetailed(image: image)

                        DispatchQueue.main.async {
                            onScanResult(result, image)
                            isProcessing = false
                            camera.capturedImage = nil
                        }
                    }
                }

            VStack {
                // Top close button
                HStack {
                    Spacer()
                    Button {
                        Eco.Haptics.tap(.light)
                        Eco.Haptics.stopRamping()
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.body.weight(.semibold))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                    .buttonStyle(.plain)
                    .padding(.trailing, 20)
                    .padding(.top, 16)
                }

                Spacer()

                // Shutter button
                let isLocked = ScanRateLimiter.shared.isLocked
                if isLocked {
                    Text("Pauză anti-spam (\(ScanRateLimiter.shared.formattedRemainingTime))")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(.ultraThinMaterial, in: Capsule())
                        .padding(.bottom, 8)
                }

                Button {
                    guard !isProcessing && !isLocked else { return }
                    Eco.Haptics.startRamping(duration: 3.0)
                    camera.takePhoto()
                } label: {
                    ZStack {
                        Circle()
                            .strokeBorder(isLocked ? Color.orange : .white, lineWidth: 4)
                            .frame(width: 78, height: 78)

                        if isProcessing {
                            ProgressView()
                                .progressViewStyle(CircularProgressViewStyle(tint: .white))
                                .scaleEffect(1.1)
                        } else {
                            Circle()
                                .fill(isLocked ? Color.orange.opacity(0.8) : .white)
                                .frame(width: 64, height: 64)
                        }
                    }
                }
                .buttonStyle(.plain)
                .disabled(isProcessing || isLocked)
                .padding(.bottom, 44)
                .accessibilityLabel("Fotografiază zona")
            }
        }
        .onAppear {
            camera.checkPermission()
        }
    }
}

// MARK: - Camera Model

final class CameraModel: NSObject,
                         ObservableObject,
                         AVCapturePhotoCaptureDelegate {

    let session = AVCaptureSession()

    @Published var capturedImage: UIImage?

    private let output = AVCapturePhotoOutput()

    func checkPermission() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            configure()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { granted in
                if granted {
                    DispatchQueue.main.async {
                        self.configure()
                    }
                }
            }
        default:
            break
        }
    }

    private func configure() {
        session.beginConfiguration()

        if session.canSetSessionPreset(.photo) {
            session.sessionPreset = .photo
        }

        guard
            let device = AVCaptureDevice.default(
                .builtInWideAngleCamera,
                for: .video,
                position: .back
            ),
            let input = try? AVCaptureDeviceInput(device: device)
        else {
            session.commitConfiguration()
            return
        }

        do {
            try device.lockForConfiguration()
            if device.isFocusModeSupported(.continuousAutoFocus) {
                device.focusMode = .continuousAutoFocus
            }
            if device.isExposureModeSupported(.continuousAutoExposure) {
                device.exposureMode = .continuousAutoExposure
            }
            if device.isLowLightBoostSupported {
                device.automaticallyEnablesLowLightBoostWhenAvailable = true
            }
            device.unlockForConfiguration()
        } catch {
            print("Configurare camera specifică: \(error)")
        }

        if session.canAddInput(input) {
            session.addInput(input)
        }

        if session.canAddOutput(output) {
            session.addOutput(output)
            output.maxPhotoQualityPrioritization = .quality
        }

        session.commitConfiguration()

        DispatchQueue.global(qos: .userInitiated).async {
            self.session.startRunning()
        }
    }

    func takePhoto() {
        let settings = AVCapturePhotoSettings()
        settings.photoQualityPrioritization = .quality
        output.capturePhoto(with: settings, delegate: self)
    }

    func photoOutput(
        _ output: AVCapturePhotoOutput,
        didFinishProcessingPhoto photo: AVCapturePhoto,
        error: Error?
    ) {
        guard
            let data = photo.fileDataRepresentation(),
            let image = UIImage(data: data)
        else {
            return
        }
        self.capturedImage = image
    }
}

// MARK: - Preview

struct CameraPreview: UIViewRepresentable {

    let session: AVCaptureSession

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.videoPreviewLayer.session = session
        view.videoPreviewLayer.videoGravity = .resizeAspectFill
        return view
    }

    func updateUIView(_ uiView: PreviewView, context: Context) { }
}

final class PreviewView: UIView {

    override class var layerClass: AnyClass {
        AVCaptureVideoPreviewLayer.self
    }

    var videoPreviewLayer: AVCaptureVideoPreviewLayer {
        layer as! AVCaptureVideoPreviewLayer
    }
}
