import Capacitor
import CoreML
import Foundation
import UIKit
import Vision

struct WasteDetectionBox {
    let label: String
    let confidence: Float
    /// Normalized [x1, y1, x2, y2] in top-left image coordinate space (0...1)
    let box: [Double]
}

struct WasteDetectionOutput {
    /// Normalized app pollution score (1...10) mapped from BlobIOS `pollutionScore` (15...95)
    let score: Int
    /// Exact dynamic pollution score (15...95) from BlobIOS MachineLearning.swift
    let pollutionScore: Int
    let detections: [WasteDetectionBox]
    var maxConfidence: Float {
        detections.reduce(0) { max($0, $1.confidence) }
    }
}

/// Shared on-device CoreML + Vision detector backed by the bundled LitterModel.mlmodelc.
/// Used both by the Capacitor `WasteDetection.detect` bridge and directly by
/// `AVFoundationCameraController` for low-latency live frame scoring.
final class WasteDetector {
    static let shared = WasteDetector()

    private let loadQueue = DispatchQueue(label: "eco.blob.waste-detector.load")
    private var visionModel: VNCoreMLModel?
    private var loadAttempted = false

    private init() {
        loadQueue.async { [weak self] in
            self?.ensureModelLoadedSync()
        }
    }

    private func ensureModelLoadedSync() -> VNCoreMLModel? {
        if let existing = visionModel {
            return existing
        }
        if loadAttempted {
            return nil
        }
        loadAttempted = true

        let config = MLModelConfiguration()
        config.computeUnits = .all

        guard let modelURL = Bundle.main.url(forResource: "LitterModel", withExtension: "mlmodelc") else {
            print("[WasteDetector] LitterModel.mlmodelc not found in app bundle.")
            return nil
        }

        do {
            let coreModel = try MLModel(contentsOf: modelURL, configuration: config)
            let vnModel = try VNCoreMLModel(for: coreModel)
            vnModel.inputImageFeatureName = "image"
            self.visionModel = vnModel
            print("[WasteDetector] CoreML LitterModel loaded successfully.")
            return vnModel
        } catch {
            print("[WasteDetector] Failed to load LitterModel.mlmodelc: \(error)")
            return nil
        }
    }

    func getModel() -> VNCoreMLModel? {
        if let existing = visionModel {
            return existing
        }
        return loadQueue.sync {
            return ensureModelLoadedSync()
        }
    }

    /// Runs live litter detection directly on a camera `CVPixelBuffer` (fast path, no JPEG encoding).
    func detect(pixelBuffer: CVPixelBuffer, orientation: CGImagePropertyOrientation = .right) -> WasteDetectionOutput {
        guard let model = getModel() else {
            return WasteDetectionOutput(score: 1, pollutionScore: 15, detections: [])
        }
        let request = VNCoreMLRequest(model: model)
        request.imageCropAndScaleOption = .scaleFill
        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: orientation, options: [:])
        return perform(request: request, handler: handler)
    }

    /// Runs litter detection on a still `UIImage` (captured photo or gallery image).
    func detect(image: UIImage) -> WasteDetectionOutput? {
        guard let model = getModel() else {
            return nil
        }
        guard let cgImage = image.cgImage else {
            return nil
        }
        let request = VNCoreMLRequest(model: model)
        request.imageCropAndScaleOption = .scaleFill
        let handler = VNImageRequestHandler(
            cgImage: cgImage,
            orientation: CGImagePropertyOrientation(image.imageOrientation),
            options: [:]
        )
        return perform(request: request, handler: handler, diagnostics: true)
    }

    private func perform(request: VNCoreMLRequest, handler: VNImageRequestHandler, diagnostics: Bool = false) -> WasteDetectionOutput {
        do {
            try handler.perform([request])
        } catch {
            return WasteDetectionOutput(score: 1, pollutionScore: 15, detections: [])
        }

        guard let observations = request.results as? [VNCoreMLFeatureValueObservation],
              let output = observations.compactMap({ $0.featureValue.multiArrayValue }).first else {
            print("[WasteDetector] Expected a raw CoreML multi-array output. Check LitterModel export (nms=False).")
            return WasteDetectionOutput(score: 1, pollutionScore: 15, detections: [])
        }
        let boxes = Self.decode(output, diagnostics: diagnostics)
        let pollutionScore = Self.calculatePollutionScore(from: boxes)
        let score = Self.mapToTenScale(pollutionScore: pollutionScore, isEmpty: boxes.isEmpty)
        return WasteDetectionOutput(score: score, pollutionScore: pollutionScore, detections: boxes)
    }

    /// Decode the single-class YOLO output, using the same thresholds and coordinates as Android.
    /// Supports [1, 5, N] and [1, N, 5], including non-contiguous strides.
    static func decode(_ output: MLMultiArray, diagnostics: Bool = false) -> [WasteDetectionBox] {
        let shape = output.shape.map(\.intValue)
        let strides = output.strides.map(\.intValue)
        guard shape.count == 3, shape[0] == 1 else {
            print("[WasteDetector] Unsupported output shape: \(shape)")
            return []
        }
        let channelsFirst = shape[1] == 5
        guard channelsFirst || shape[2] == 5 else {
            print("[WasteDetector] Expected 5 channels, got \(shape)")
            return []
        }
        let count = channelsFirst ? shape[2] : shape[1]
        func value(_ channel: Int, _ index: Int) -> Float {
            let offset = channelsFirst
                ? channel * strides[1] + index * strides[2]
                : index * strides[1] + channel * strides[2]
            switch output.dataType {
            case .float32: return output.dataPointer.assumingMemoryBound(to: Float.self)[offset]
            case .float16: return Float(output.dataPointer.assumingMemoryBound(to: Float16.self)[offset])
            case .double: return Float(output.dataPointer.assumingMemoryBound(to: Double.self)[offset])
            case .int32: return Float(output.dataPointer.assumingMemoryBound(to: Int32.self)[offset])
            default: return 0
            }
        }

        var candidates: [WasteDetectionBox] = []
        var confidentCount = 0
        for index in 0..<count {
            let confidence = value(4, index)
            guard confidence.isFinite, confidence >= 0.60 else { continue }
            confidentCount += 1
            var cx = value(0, index)
            var cy = value(1, index)
            var width = value(2, index)
            var height = value(3, index)
            guard cx.isFinite, cy.isFinite, width.isFinite, height.isFinite else { continue }
            if cx > 1.5 || cy > 1.5 || width > 1.5 || height > 1.5 {
                cx /= 960
                cy /= 960
                width /= 960
                height /= 960
            }
            let x1 = max(0, cx - width / 2)
            let y1 = max(0, cy - height / 2)
            let x2 = min(1, cx + width / 2)
            let y2 = min(1, cy + height / 2)
            guard x2 > x1, y2 > y1 else { continue }
            candidates.append(WasteDetectionBox(
                label: "litter", confidence: confidence,
                box: [Double(x1), Double(y1), Double(x2), Double(y2)]
            ))
        }

        var selected: [WasteDetectionBox] = []
        for candidate in candidates.sorted(by: { $0.confidence > $1.confidence }) {
            if !selected.contains(where: { iou($0.box, candidate.box) > 0.45 }) {
                selected.append(candidate)
            }
        }
        #if DEBUG
        if diagnostics {
            print("[WasteDetection] raw=\(count) conf=\(confidentCount) nms=\(selected.count)")
        }
        #endif
        return selected
    }

    private static func iou(_ a: [Double], _ b: [Double]) -> Double {
        let intersection = max(0, min(a[2], b[2]) - max(a[0], b[0]))
            * max(0, min(a[3], b[3]) - max(a[1], b[1]))
        let areaA = max(0, a[2] - a[0]) * max(0, a[3] - a[1])
        let areaB = max(0, b[2] - b[0]) * max(0, b[3] - b[1])
        let union = areaA + areaB - intersection
        return union > 0 ? intersection / union : 0
    }

    /// Exact dynamic pollution score (15...95) ported from BlobIOS/blob/MachineLearning.swift
    static func calculatePollutionScore(from items: [WasteDetectionBox]) -> Int {
        guard !items.isEmpty else { return 15 }

        var baseScore = 20
        for item in items {
            let lower = item.label.lowercased()
            if lower.contains("battery") || lower.contains("broken glass") {
                baseScore += 35 // Hazardous waste
            } else if lower.contains("plastic") || lower.contains("bottle") || lower.contains("foil") {
                baseScore += 20 // Persistent plastic / aluminium
            } else if lower.contains("cigarette") {
                baseScore += 15
            } else {
                baseScore += 12 // Packaging, cartons, cans, general litter
            }
        }

        return min(95, max(20, baseScore))
    }

    /// Maps BlobIOS 15...95 pollution score into the app's 1...10 scale.
    static func mapToTenScale(pollutionScore: Int, isEmpty: Bool) -> Int {
        if isEmpty { return 1 }
        return max(1, min(10, Int((Double(pollutionScore) / 10.0).rounded())))
    }


}

private extension CGImagePropertyOrientation {
    init(_ orientation: UIImage.Orientation) {
        switch orientation {
        case .up: self = .up
        case .down: self = .down
        case .left: self = .left
        case .right: self = .right
        case .upMirrored: self = .upMirrored
        case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

@objc(WasteDetectionPlugin)
public final class WasteDetectionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WasteDetectionPlugin"
    public let jsName = "WasteDetection"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "detect", returnType: CAPPluginReturnPromise)
    ]

    private let inferenceQueue = DispatchQueue(label: "eco.blob.waste-detection.plugin", qos: .userInitiated)

    public override func load() {
        super.load()
        // Warm up model asynchronously on load
        _ = WasteDetector.shared
    }

    @objc func detect(_ call: CAPPluginCall) {
        guard let imageDataString = call.getString("image"), !imageDataString.isEmpty else {
            call.reject("Missing image data")
            return
        }

        inferenceQueue.async {
            let base64: String
            if let commaIndex = imageDataString.firstIndex(of: ",") {
                base64 = String(imageDataString[imageDataString.index(after: commaIndex)...])
            } else {
                base64 = imageDataString
            }

            guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters),
                  let image = UIImage(data: data) else {
                call.reject("Could not decode image")
                return
            }

            let upright = image.normalizedUpOrientation()
            guard let output = WasteDetector.shared.detect(image: upright) else {
                call.reject("Failed to run local CoreML waste detector")
                return
            }

            let detectionsPayload: [[String: Any]] = output.detections.map { item in
                [
                    "label": item.label,
                    "confidence": Double(item.confidence),
                    "box": item.box,
                ]
            }

            call.resolve([
                "score": output.score,
                "pollutionScore": output.pollutionScore,
                "detections": detectionsPayload,
            ])
        }
    }
}
