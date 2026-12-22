import Capacitor
import Foundation
import UIKit

@objc(NativeCameraPlugin)
public final class NativeCameraPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeCameraPlugin"
    public let jsName = "NativeCamera"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateDetectionState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismiss", returnType: CAPPluginReturnPromise),
    ]

    private var presenter: NativeCameraModalPresenter?
    private var activeCall: CAPPluginCall?

    @objc func open(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            guard let hostVC = self.bridge?.viewController else {
                call.reject("Unable to locate host view controller")
                return
            }

            // Clean up any stale presenter before opening a new one
            self.presenter?.dismiss()
            self.presenter = nil

            var config = NativeCameraConfiguration()
            if let uploadLabel = call.getString("uploadLabel") {
                config.uploadLabel = uploadLabel
            }
            if let captureLabel = call.getString("captureLabel") {
                config.captureLabel = captureLabel
            }
            if let closeLabel = call.getString("closeLabel") {
                config.closeLabel = closeLabel
            }
            if let permissionDeniedText = call.getString("permissionDeniedText") {
                config.permissionDeniedText = permissionDeniedText
            }
            if let openSettingsLabel = call.getString("openSettingsLabel") {
                config.openSettingsLabel = openSettingsLabel
            }
            if let intervalMs = call.getDouble("detectionIntervalMs") {
                config.detectionIntervalSeconds = max(0.10, min(0.25, intervalMs / 1000.0))
            }

            let presenter = NativeCameraModalPresenter(config: config)
            // Native CoreML runs directly on CVPixelBuffer inside AVFoundationCameraController
            // for zero-copy live detection & progressive haptics without stalling the WebView bridge.
            self.presenter = presenter
            self.activeCall = call

            presenter.present(
                from: hostVC,
                onClose: { [weak self] in
                    guard let self = self else { return }
                    let pending = self.activeCall
                    self.activeCall = nil
                    self.presenter = nil
                    pending?.resolve(["cancelled": true])
                },
                onCaptured: { [weak self] result in
                    guard let self = self else { return }
                    let pending = self.activeCall
                    self.activeCall = nil
                    self.presenter = nil

                    let scaled = result.image.scaledToMaxSide(1280)
                    guard let jpeg = scaled.jpegData(compressionQuality: 0.82) else {
                        pending?.reject("Failed to encode captured image")
                        return
                    }

                    pending?.resolve([
                        "cancelled": false,
                        "image": "data:image/jpeg;base64,\(jpeg.base64EncodedString())",
                        "width": Int(scaled.size.width),
                        "height": Int(scaled.size.height),
                        "source": result.source,
                        "confidence": result.confidence,
                        "isLocked": result.isLocked,
                    ])
                }
            )
        }
    }

    @objc func updateDetectionState(_ call: CAPPluginCall) {
        let confidence = call.getFloat("confidence") ?? 0
        let isLocked = call.getBool("isLocked") ?? false
        presenter?.updateDetectionState(confidence: confidence, isLocked: isLocked)
        call.resolve()
    }

    @objc func dismiss(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let pending = self.activeCall
            self.activeCall = nil
            guard let presenter = self.presenter else {
                pending?.resolve(["cancelled": true])
                call.resolve()
                return
            }
            presenter.dismiss {
                self.presenter = nil
                pending?.resolve(["cancelled": true])
                call.resolve()
            }
        }
    }
}
