//
//  MachineLearning.swift
//  blob
//

import UIKit
import Vision
import CoreML
import AVFoundation

/// Sfaturi ecologice și instrucțiuni practice de colectare separată
struct RecyclingAdvice: Identifiable, Hashable, Codable {
    var id: String { wasteType }
    let wasteType: String
    let binCategory: String        // ex: "Yellow Bin (Plastic & Metal)"
    let binColorName: String       // "yellow", "blue", "green", "red", "gray", "brown"
    let icon: String               // SF Symbol
    let actionSteps: [String]      // Practical steps: [Empty/Rinse, Compact, Dispose]
    let ecologicalImpact: String   // ex: "Takes 450+ years to decompose. Aluminium is 100% infinitely recyclable."
    let isHazardous: Bool
}

// MARK: - Language helper (reads UserDefaults without requiring ObservableObject injection)
private var isMLEnglish: Bool {
    UserDefaults.standard.string(forKey: "appLanguage") == "en"
}

/// Rezultat detaliat al analizei ML pentru integrare curată în UI și calcul ecologic
struct MLAnalysisResult {
    let summary: String
    let detectedObjects: [DetectedItem]
    let estimatedPollutionScore: Int
    let recyclingTips: [RecyclingAdvice]

    struct DetectedItem: Codable, Hashable {
        let label: String
        let confidence: Float
        let boundingBox: CGRect
    }
}

final class MachineLearning {

    /// Instanță partajată singleton pentru a preveni reîncărcarea lentă a modelului din memorie la fiecare cadru/foto
    static let shared = MachineLearning()

    /// Clasa produsă de modelul deșeuri YOLO11s.
    static let allKnownClasses: [String] = [
        "litter"
    ]

    private let visionModel: VNCoreMLModel?

    init() {
        do {
            let config = MLModelConfiguration()
            // Folosim toate unitățile de procesare disponibile (Apple Neural Engine + GPU + CPU)
            config.computeUnits = .all

            // The trained 960×960 litter model is an ML Program. Keep its model
            // and weights together in the Xcode target's public/models/ios folder.
            guard let archiveURL = Bundle.main.url(forResource: "LitterModel.mlmodelc", withExtension: "zip") else {
                throw NSError(domain: "WasteModel", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bundled litter model was not found"])
            }
            let modelURL = try Self.installModel(from: archiveURL)
            let coreModel = try MLModel(contentsOf: modelURL, configuration: config)
            self.visionModel = try VNCoreMLModel(for: coreModel)
            print("✅ YOLO litter model loaded with Neural Engine/GPU support.")
        } catch {
            print("❌ Eroare la încărcarea modelului de deșeuri: \(error)")
            self.visionModel = nil
        }
    }

    private static func installModel(from archiveURL: URL) throws -> URL {
        let fileManager = FileManager.default
        let modelURL = fileManager.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("LitterModel.mlmodelc", isDirectory: true)
        if fileManager.fileExists(atPath: modelURL.appendingPathComponent("coremldata.bin").path) { return modelURL }
        try? fileManager.removeItem(at: modelURL)
        try fileManager.createDirectory(at: modelURL, withIntermediateDirectories: true)
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
        process.arguments = ["-oq", archiveURL.path, "-d", modelURL.deletingLastPathComponent().path]
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0, fileManager.fileExists(atPath: modelURL.appendingPathComponent("coremldata.bin").path) else {
            throw NSError(domain: "WasteModel", code: 2, userInfo: [NSLocalizedDescriptionKey: "Bundled litter model could not be installed"])
        }
        return modelURL
    }

    // MARK: - 1. Analiză din UIImage (poze din galerie sau capturate de cameră)
    func analyze(image: UIImage) -> String {
        return analyzeDetailed(image: image).summary
    }

    func analyzeDetailed(image: UIImage) -> MLAnalysisResult {
        guard let cgImage = image.cgImage, let visionModel = visionModel else {
            return MLAnalysisResult(
                summary: isMLEnglish ? "Model not loaded or invalid image." : "Model neîncărcat sau imagine invalidă.",
                detectedObjects: [],
                estimatedPollutionScore: 20,
                recyclingTips: []
            )
        }

        let request = VNCoreMLRequest(model: visionModel)
        request.imageCropAndScaleOption = .scaleFit
        request.imageCropAndScaleOption = .scaleFit

        let orientation = CGImagePropertyOrientation(image.imageOrientation)
        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])

        return processRequest(request, handler: handler)
    }

    // MARK: - 2. Analiză din CVPixelBuffer (cadre video live)
    func analyze(pixelBuffer: CVPixelBuffer, orientation: CGImagePropertyOrientation = .right) -> String {
        guard let visionModel = visionModel else {
            return isMLEnglish ? "Model not loaded." : "Model neîncărcat."
        }

        let request = VNCoreMLRequest(model: visionModel)
        request.imageCropAndScaleOption = .scaleFit

        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: orientation, options: [:])
        return processRequest(request, handler: handler).summary
    }

    // MARK: - Procesare comună Vision
    private func processRequest(_ request: VNCoreMLRequest, handler: VNImageRequestHandler) -> MLAnalysisResult {
        do {
            try handler.perform([request])
        } catch {
            print("❌ Eroare Vision perform: \(error)")
            return MLAnalysisResult(
                summary: isMLEnglish ? "Error analyzing image." : "Eroare la analiza imaginii.",
                detectedObjects: [],
                estimatedPollutionScore: 15,
                recyclingTips: []
            )
        }

        guard let results = request.results, !results.isEmpty else {
            return MLAnalysisResult(
                summary: isMLEnglish ? "No waste detected in frame." : "Nu s-au detectat deșeuri în cadru.",
                detectedObjects: [],
                estimatedPollutionScore: 10,
                recyclingTips: []
            )
        }

        // Detectare obiecte cu Bounding Box (VNRecognizedObjectObservation)
        if let objectObservations = results as? [VNRecognizedObjectObservation] {
            // Filtrăm cu prag de confidență relevant (> 0.20) și aplicăm NMS (Non-Maximum Suppression)
            let validObservations = objectObservations.compactMap { obs -> (String, Float, CGRect)? in
                guard let best = obs.labels.first, best.confidence >= 0.20 else { return nil }
                return (best.identifier, best.confidence, obs.boundingBox)
            }

            // Deduplicăm cutiile care se suprapun semnificativ pentru aceeași clasă
            var suppressed: [(String, Float, CGRect)] = []
            for item in validObservations.sorted(by: { $0.1 > $1.1 }) {
                let overlaps = suppressed.contains { existing in
                    existing.0 == item.0 && calculateIoU(existing.2, item.2) > 0.45
                }
                if !overlaps {
                    suppressed.append(item)
                }
            }

            let detectedItems = suppressed.map {
                MLAnalysisResult.DetectedItem(label: $0.0, confidence: $0.1, boundingBox: $0.2)
            }

            let topLabels: [String] = detectedItems.prefix(8).map { item in
                let pct = Int((item.confidence * 100).rounded())
                let cleanName = localizedTrashName(item.label)
                return "\(cleanName) (\(pct)%)"
            }

            let pollutionScore = calculatePollutionScore(from: detectedItems)

            // Extragem sfaturile de reciclare deduplicate pentru deșeurile detectate
            var uniqueLabels: [String] = []
            for item in detectedItems {
                if !uniqueLabels.contains(item.label) {
                    uniqueLabels.append(item.label)
                }
            }
            let tips = uniqueLabels.compactMap { adviceForTrash($0) }

            let summary = topLabels.isEmpty
                ? (isMLEnglish ? "Objects detected below confidence threshold." : "Obiecte detectate sub pragul de certitudine.")
                : (isMLEnglish ? "Detected: " : "Detectat: ") + topLabels.joined(separator: ", ")

            return MLAnalysisResult(
                summary: summary,
                detectedObjects: detectedItems,
                estimatedPollutionScore: pollutionScore,
                recyclingTips: tips
            )
        }
        
        // Clasificare simplă (VNClassificationObservation)
        else if let classObservations = results as? [VNClassificationObservation] {
            let valid = classObservations.filter { $0.confidence > 0.15 }
            let topLabels: [String] = valid.prefix(5).map { obs in
                let pct = Int((obs.confidence * 100).rounded())
                return "\(localizedTrashName(obs.identifier)) (\(pct)%)"
            }

            let score = min(95, max(15, valid.count * 15 + 20))
            let summary = topLabels.isEmpty
                ? (isMLEnglish ? "No waste detected." : "Nu s-au detectat deșeuri.")
                : (isMLEnglish ? "Classified: " : "Clasificat: ") + topLabels.joined(separator: ", ")

            let tips = valid.prefix(3).compactMap { adviceForTrash($0.identifier) }

            return MLAnalysisResult(
                summary: summary,
                detectedObjects: [],
                estimatedPollutionScore: score,
                recyclingTips: tips
            )
        }
        
        else {
            return MLAnalysisResult(
                summary: isMLEnglish ? "Unknown result format." : "Format rezultate necunoscut.",
                detectedObjects: [],
                estimatedPollutionScore: 15,
                recyclingTips: []
            )
        }
    }

    // MARK: - Calcul Scoru de Poluare Dinamic
    /// Calculează scorul de poluare (15 - 95) în funcție de deșeurile detectate
    private func calculatePollutionScore(from items: [MLAnalysisResult.DetectedItem]) -> Int {
        guard !items.isEmpty else { return 15 }

        var baseScore = 20
        for item in items {
            let lower = item.label.lowercased()
            if lower.contains("battery") || lower.contains("broken glass") {
                baseScore += 35 // Deșeu periculos
            } else if lower.contains("plastic") || lower.contains("bottle") || lower.contains("foil") {
                baseScore += 20 // Plastic / aluminiu persistent
            } else if lower.contains("cigarette") {
                baseScore += 15
            } else {
                baseScore += 12 // Ambalaje, carton, cutii
            }
        }

        return min(95, max(20, baseScore))
    }

    // MARK: - Calcul IoU (Intersection-Over-Union)
    private func calculateIoU(_ a: CGRect, _ b: CGRect) -> CGFloat {
        let intersection = a.intersection(b)
        if intersection.isNull || intersection.isEmpty { return 0 }
        let intersectionArea = intersection.width * intersection.height
        let unionArea = (a.width * a.height) + (b.width * b.height) - intersectionArea
        return unionArea > 0 ? (intersectionArea / unionArea) : 0
    }

    // MARK: - Friendly name for the trained litter class
    func localizedTrashName(_ identifier: String) -> String {
        let clean = identifier.trimmingCharacters(in: .whitespacesAndNewlines)
        let en = isMLEnglish
        switch clean {
        case "Aerosol": return en ? "Aerosol / Spray Can" : "Tub spray / aerosol"
        case "Aluminium blister pack": return en ? "Medicine Blister Pack (Metal)" : "Blister medicamente (metal)"
        case "Aluminium foil": return en ? "Aluminium Foil" : "Folie aluminiu"
        case "Battery": return en ? "Used Battery" : "Baterie uzată"
        case "Broken glass": return en ? "Broken Glass" : "Sticlă spartă"
        case "Carded blister pack": return en ? "Cardboard/Plastic Blister Pack" : "Blister carton/plastic"
        case "Cigarette": return en ? "Cigarette Butt" : "Muc de țigară"
        case "Clear plastic bottle": return en ? "Clear Plastic Bottle (PET)" : "Sticlă plastic (PET)"
        case "Corrugated carton": return en ? "Corrugated Cardboard" : "Carton ondulat"
        case "Crisp packet": return en ? "Crisp / Snack Packet" : "Pungă snacks/chipsuri"
        case "Disposable food container": return en ? "Disposable Food Container" : "Caserolă unică folosință"
        case "Disposable plastic cup": return en ? "Disposable Plastic Cup" : "Pahar plastic de unică folosință"
        case "Drink can": return en ? "Aluminium Drink Can" : "Doză aluminiu"
        case "Drink carton": return en ? "Drink Carton (Tetra Pak)" : "Cutie băutură (Tetra Pak)"
        case "Egg carton": return en ? "Egg Carton" : "Cofraj ouă"
        case "Foam cup": return en ? "Styrofoam Cup" : "Pahar polistiren"
        case "Foam food container": return en ? "Styrofoam Food Container" : "Caserolă polistiren"
        case "Food Can": return en ? "Food Metal Can" : "Conservă metalică alimente"
        case "Food waste": return en ? "Food Waste (Organic)" : "Resturi alimentare (organic)"
        case "Garbage bag": return en ? "Garbage Bag" : "Sac menajer"
        case "Glass bottle": return en ? "Glass Bottle (Drinks)" : "Sticlă de sticlă (băuturi)"
        case "Glass cup": return en ? "Glass Cup" : "Pahar de sticlă"
        case "Glass jar": return en ? "Glass Jar" : "Borcan de sticlă"
        case "Magazine paper": return en ? "Magazine / Glossy Paper" : "Revistă / Hârtie lucioasă"
        case "Meal carton": return en ? "Meal Cardboard Box" : "Cutie mâncare carton"
        case "Metal bottle cap": return en ? "Metal Bottle Cap (Crown)" : "Capac metalic sticlă (coroană)"
        case "Metal lid": return en ? "Metal Jar Lid" : "Capac borcan metalic"
        case "Normal paper": return en ? "White Paper / Sheets" : "Hârtie albă / coli"
        case "Other carton": return en ? "Mixed Cardboard / Box" : "Carton mixt / cutie"
        case "Other plastic": return en ? "Mixed Plastic Waste" : "Deșeu plastic mixt"
        case "Other plastic bottle": return en ? "Plastic Bottle (Detergent/Shampoo)" : "Sticlă plastic (detergent/șampon)"
        case "Other plastic container": return en ? "Plastic Container" : "Recipient plastic"
        case "Other plastic cup": return en ? "Plastic Cup" : "Pahar plastic"
        case "Other plastic wrapper": return en ? "Plastic Wrapper / Film" : "Ambalaj / folie plastic"
        case "Paper bag": return en ? "Paper Bag" : "Pungă hârtie"
        case "Paper cup": return en ? "Paper Coffee Cup" : "Pahar carton cafea"
        case "Paper straw": return en ? "Paper Straw" : "Pai hârtie"
        case "Pizza box": return en ? "Pizza Box" : "Cutie pizza"
        case "Plastic bottle cap": return en ? "Plastic Bottle Cap" : "Dop plastic sticlă"
        case "Plastic film": return en ? "Plastic Stretch / Packaging Film" : "Folie plastic stretch / ambalare"
        case "Plastic glooves": return en ? "Disposable Plastic Gloves" : "Mănuși de plastic / unică folosință"
        case "Plastic lid": return en ? "Plastic Lid" : "Capac plastic"
        case "Plastic straw": return en ? "Plastic Straw" : "Pai plastic"
        case "Plastic utensils": return en ? "Disposable Plastic Cutlery" : "Tacamuri plastic unică folosință"
        case "Polypropylene bag": return en ? "Polypropylene / Raffia Bag" : "Sac polipropilenă / rafie"
        case "Pop tab": return en ? "Can Pull Tab" : "Cheiță doză aluminiu"
        case "Rope & strings": return en ? "Rope & Strings" : "Sfoară / frânghie"
        case "Scrap metal": return en ? "Scrap Metal" : "Fier vechi / deșeu metalic"
        case "Shoe": return en ? "Used Footwear" : "Încălțăminte uzată"
        case "Single-use carrier bag": return en ? "Single-Use Carrier Bag" : "Pungă plastic magazin"
        case "Six pack rings": return en ? "Six Pack Plastic Rings" : "Inele plastic doze"
        case "Spread tub": return en ? "Butter/Margarine/Cream Tub" : "Cutie unt/margarină/cremă"
        case "Squeezable tube": return en ? "Toothpaste / Cream Tube" : "Tub pastă dinți / cremă"
        case "Styrofoam piece": return en ? "Styrofoam Piece" : "Bucată polistiren"
        case "Tissues": return en ? "Tissues / Paper Handkerchiefs" : "Șervețele / batiste hârtie"
        case "Toilet tube": return en ? "Toilet Paper Cardboard Tube" : "Tub carton hârtie igienică"
        case "Tupperware": return en ? "Reusable Plastic Container" : "Caserolă reutilizabilă plastic"
        case "Unlabeled litter": return en ? "Unclassified Litter" : "Deșeu neclasificat"
        case "Wrapping paper": return en ? "Gift / Wrapping Paper" : "Hârtie cadouri / ambalat"
        default: return clean
        }
    }

    // MARK: - Recycling Guide & Collection Tips for all classes (RO/EN)
    func adviceForTrash(_ identifier: String) -> RecyclingAdvice? {
        let id = identifier.trimmingCharacters(in: .whitespacesAndNewlines)
        let en = isMLEnglish
        switch id {

        // --- 1. PET & Plastic Bottles ---
        case "Clear plastic bottle":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Plastic)" : "Pubela Galbenă (Plastic)",
                binColorName: "yellow",
                icon: "waterbottle.fill",
                actionSteps: en ? [
                    "Empty the bottle completely.",
                    "Squeeze along the length to reduce volume and leave the cap screwed on.",
                    "Place in the yellow recycling bin."
                ] : [
                    "Golește complet de lichid.",
                    "Dacă are sigla 'SGR', returnează la automatele RVM din supermarket intactă (0.50 RON garanție).",
                    "Dacă nu are SGR, presează sticla pe lungime pentru a reduce volumul și lasă dopul înșurubat."
                ],
                ecologicalImpact: en
                    ? "PET takes 450+ years to degrade. Recycling one tonne of PET saves 3.8 barrels of oil."
                    : "PET-ul se degradează în 450+ ani. Reciclarea unei tone de PET economisește 3.8 barili de petrol.",
                isHazardous: false
            )

        case "Other plastic bottle":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Plastic HDPE/PP)" : "Pubela Galbenă (Plastic HDPE/PP)",
                binColorName: "yellow",
                icon: "bubbles.and.sparkles.fill",
                actionSteps: en ? [
                    "Empty any remaining detergent, shampoo or shower gel completely.",
                    "Rinse quickly with a little water.",
                    "Squeeze the container and place it with the cap on in the yellow bin."
                ] : [
                    "Golește complet resturile de detergent, șampon sau gel de duș.",
                    "Clătește rapid cu puțină apă.",
                    "Presează recipientul și depune-l în pubela galbenă cu tot cu capac."
                ],
                ecologicalImpact: en
                    ? "HDPE plastic is easy to recycle and turned into pipes, park benches or new bins."
                    : "Plasticul dens (HDPE) este ușor de reciclat și transformat în conducte, bănci de parc sau pubele noi.",
                isHazardous: false
            )

        // --- 2. Metal & Cans & Aluminium ---
        case "Drink can":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Metal)" : "Pubela Galbenă (Metal)",
                binColorName: "yellow",
                icon: "cylinder.split.1x2.fill",
                actionSteps: en ? [
                    "Empty any remaining drink.",
                    "Crush the can to take up less space.",
                    "Place in the yellow recycling bin."
                ] : [
                    "Golește resturile de băutură.",
                    "Dacă are simbolul 'SGR', introdu în automatul RVM intactă (fără turtire).",
                    "Dacă este colectată fără SGR, turtește doza pentru a ocupa de 4 ori mai puțin spațiu."
                ],
                ecologicalImpact: en
                    ? "Aluminium is 100% infinitely recyclable. Recycling saves 95% of the energy needed for new production."
                    : "Aluminiul este 100% reciclabil infinit. Reciclarea economisește 95% din energia necesară producției noi.",
                isHazardous: false
            )

        case "Food Can":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Metal / Food Tins)" : "Pubela Galbenă (Metal/Conserve)",
                binColorName: "yellow",
                icon: "cylinder.fill",
                actionSteps: en ? [
                    "Rinse off any sauce, grease or oil residue.",
                    "Push the metal lid inside the can to avoid cuts.",
                    "Place in the yellow metal bin."
                ] : [
                    "Clătește urmele de sos, grăsime sau ulei.",
                    "Împinge capacul metalic în interiorul conservei pentru a evita tăieturile.",
                    "Depune în pubela galbenă pentru metale."
                ],
                ecologicalImpact: en
                    ? "Steel from cans is magnetically attracted at sorting stations and fully recycled."
                    : "Oțelul din conserve este atras magnetic în stațiile de sortare și reciclat complet.",
                isHazardous: false
            )

        case "Pop tab", "Metal bottle cap", "Metal lid":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Metal)" : "Pubela Galbenă (Metal)",
                binColorName: "yellow",
                icon: "circle.circle.fill",
                actionSteps: en ? [
                    "Do not discard alone if very small — it may be lost in sorting filters.",
                    "Place caps and tabs inside a metal can or tin before disposal.",
                    "Place in the yellow metal bin."
                ] : [
                    "Nu arunca solitar dacă este foarte mic (se pierde în filtrele de sortare).",
                    "Introdu dopurile și cheițele în interiorul unei cutii metalice sau conserve.",
                    "Depune la pubela galbenă de metal."
                ],
                ecologicalImpact: en
                    ? "Small accumulated metals are recovered through electromagnetic induction."
                    : "Metalele mici acumulate sunt recuperate prin inducție electromagnetică.",
                isHazardous: false
            )

        case "Aluminium foil":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Metal)" : "Pubela Galbenă (Metal)",
                binColorName: "yellow",
                icon: "sparkle",
                actionSteps: en ? [
                    "Remove large bits of burnt food.",
                    "Scrunch the foil into a compact ball (at least golf ball size).",
                    "Place in the yellow bin."
                ] : [
                    "Curăță resturile mari de mâncare arsă.",
                    "Adună folia într-o bilă compactă (minim cât o minge de golf).",
                    "Depune în containerul galben."
                ],
                ecologicalImpact: en
                    ? "Compacted aluminium foil is easily detected by optical scanners at sorting stations."
                    : "Folia de aluminiu compactată este ușor detectată de scanerele optice din stațiile de sortare.",
                isHazardous: false
            )

        case "Scrap metal":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Scrap Metal Collection Point / Bulky Waste Centre" : "Punct Colectare Fier Vechi / Centru Deșeuri Voluminoase",
                binColorName: "gray",
                icon: "wrench.and.screwdriver.fill",
                actionSteps: en ? [
                    "Do not place heavy or sharp pieces in standard street bins.",
                    "Take to local scrap metal collection centres or voluntary drop-off centres."
                ] : [
                    "Nu introduce piese masive sau ascuțite în pubelele stradale standard.",
                    "Transportă la centrele locale de colectare fier vechi sau centrele de aport voluntar (CAV)."
                ],
                ecologicalImpact: en
                    ? "Scrap metal saves essential mining resources and reduces CO₂ emissions by up to 80%."
                    : "Fierul vechi economisește resurse miniere esențiale și reduce emisiile de CO2 cu până la 80%.",
                isHazardous: false
            )

        // --- 3. Glass ---
        case "Glass bottle", "Glass jar", "Glass cup":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Green Bin (Glass)" : "Pubela Verde (Sticlă)",
                binColorName: "green",
                icon: "wineglass.fill",
                actionSteps: en ? [
                    "Remove the metal cap (goes in the yellow bin).",
                    "Rinse off any sauce or jam residue.",
                    "Place in the green glass container."
                ] : [
                    "Dacă e sticlă de băutură cu siglă SGR ➜ returnează intactă la RVM (0.50 RON).",
                    "Pentru borcane și sticle fără SGR: îndepărtează capacul metalic (care merge la galben).",
                    "Clătește rapid de urme de sos sau gem și depune în clopotul verde."
                ],
                ecologicalImpact: en
                    ? "Glass can be recycled infinitely without any loss of quality or purity."
                    : "Sticla poate fi reciclată la infinit fără scăderea calității sau purității.",
                isHazardous: false
            )

        case "Broken glass":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Green Bin (Glass) — Handle with care!" : "Pubela Verde (Sticlă) - Protejat!",
                binColorName: "green",
                icon: "triangle.fill",
                actionSteps: en ? [
                    "Wrap shards in newspaper or cardboard to protect waste collectors.",
                    "Place in the street-level green glass container.",
                    "Do not dispose of mirrors, window glass or porcelain here — they have a different melting point and go to general waste."
                ] : [
                    "Înfășoară cioburile într-un ziar sau carton pentru protecția operatorilor de salubritate.",
                    "Depune în clopotul verde stradal.",
                    "Nu arunca oglinzi, geamuri sau porțelan (acestea au alt punct de topire și merg la menajer)."
                ],
                ecologicalImpact: en
                    ? "Recycling glass shards reduces energy consumption in new glass furnaces by 30%."
                    : "Reciclarea cioburilor reduce consumul de energie al cuptoarelor de sticlă nouă cu 30%.",
                isHazardous: true
            )

        // --- 4. Paper & Cardboard ---
        case "Corrugated carton", "Other carton", "Meal carton", "Egg carton", "Toilet tube":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Blue Bin (Paper & Cardboard)" : "Pubela Albastră (Hârtie & Carton)",
                binColorName: "blue",
                icon: "shippingbox.fill",
                actionSteps: en ? [
                    "Remove any plastic tape.",
                    "Flatten boxes completely so they don't fill the bin with air.",
                    "Make sure it is dry and free of oil or grease marks."
                ] : [
                    "Îndepărtează orice bandă scotch din plastic.",
                    "Aplatizează complet cutiile pentru a nu umple pubela cu aer.",
                    "Asigură-te că este uscat și nu are urme de ulei/grăsime."
                ],
                ecologicalImpact: en
                    ? "Recycling 1 tonne of cardboard saves 17 mature trees and 26,000 litres of water."
                    : "Reciclarea a 1 tonă de carton salvează 17 arbori maturi și 26.000 litri de apă.",
                isHazardous: false
            )

        case "Pizza box":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Lid → Blue Bin / Greasy Base → Black Bin (General Waste)" : "Capac la Albastru / Baza unsuroasă la Negru (Menajer)",
                binColorName: "blue",
                icon: "fork.knife",
                actionSteps: en ? [
                    "Tear the box in two:",
                    "1. The clean top goes in the blue bin (cardboard).",
                    "2. The greasy bottom goes in the black bin — grease destroys the cellulose recycling process."
                ] : [
                    "Rupe cutia în două:",
                    "1. Partea de sus curată merge la pubela albastră (carton).",
                    "2. Partea de jos îmbibată cu ulei/brânză merge la pubela neagră (grăsimea distruge procesul de reciclare a celulozei)."
                ],
                ecologicalImpact: en
                    ? "Grease prevents paper fibres from bonding during hydro-pulping recycling."
                    : "Uleiul împiedică legarea fibrelor de hârtie în procesul de reciclare prin hidro-pulpare.",
                isHazardous: false
            )

        case "Normal paper", "Magazine paper", "Wrapping paper", "Paper bag":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Blue Bin (Paper)" : "Pubela Albastră (Hârtie)",
                binColorName: "blue",
                icon: "doc.text.fill",
                actionSteps: en ? [
                    "Remove large metal staples or plastic films.",
                    "Waxed or plastic-laminated paper cannot go in the blue bin (do the tear test: if plastic stretches, go yellow/black).",
                    "Place dry in the blue bin."
                ] : [
                    "Scoate capsele metalice mari sau foliile de plastic.",
                    "Hârtia cerată sau laminată cu plastic nu se reciclează la albastru (fă testul ruperii: dacă se întinde plasticul, merge la galben/negru).",
                    "Depune uscată în pubela albastră."
                ],
                ecologicalImpact: en
                    ? "Cellulose fibres can be recycled 5–7 times into new writing paper or cardboard."
                    : "Fibrele de celuloză pot fi reciclate de 5-7 ori în hârtie nouă de scris sau carton.",
                isHazardous: false
            )

        case "Drink carton":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Composite Packaging)" : "Pubela Galbenă (Plastic & Metal / Compozit)",
                binColorName: "yellow",
                icon: "cup.and.saucer.fill",
                actionSteps: en ? [
                    "Empty and rinse the inside.",
                    "Squeeze compact and replace the plastic cap.",
                    "Place in the yellow composite packaging bin."
                ] : [
                    "Golește conținutul și clătește interiorul.",
                    "Presează cutia compact și pune dopul din plastic la loc.",
                    "Depune în recipientul galben pentru ambalaje compozite."
                ],
                ecologicalImpact: en
                    ? "Tetra Pak cartons contain cardboard (75%), polyethylene (20%) and aluminium (5%), separated industrially."
                    : "Ambalajele Tetra Pak conțin carton (75%), polietilenă (20%) și aluminiu (5%), fiind separate industrial.",
                isHazardous: false
            )

        case "Paper cup", "Paper straw":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (or Black if stained)" : "Pubela Galbenă (sau Neagră dacă e pătat)",
                binColorName: "yellow",
                icon: "mug.fill",
                actionSteps: en ? [
                    "Paper cups have a thin polyethylene plastic film inside for waterproofing.",
                    "Empty all coffee or tea.",
                    "The plastic lid goes in yellow; the cup body goes in composite or general waste."
                ] : [
                    "Paharele de carton au la interior o peliculă fină de plastic polietilenă pentru impermeabilitate.",
                    "Golește cafeaua/ceaiul.",
                    "Capacul din plastic merge la galben, corpul paharului merge la ambalaje compozite sau rezidual."
                ],
                ecologicalImpact: en
                    ? "Separating the plastic film from cardboard requires specialist fibre-separation stations."
                    : "Separarea foliei de plastic de carton necesită stații specializate de desfacere a fibrei.",
                isHazardous: false
            )

        // --- 5. Plastic Packaging, Films & Bags ---
        case "Single-use carrier bag", "Plastic film", "Other plastic wrapper", "Polypropylene bag":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Bags & LDPE Film)" : "Pubela Galbenă (Pungi & Folii LDPE)",
                binColorName: "yellow",
                icon: "bag.fill",
                actionSteps: en ? [
                    "Make sure the bag or film contains no food residue.",
                    "Bundle small bags inside a larger bag so they don't blow away from collection vehicles.",
                    "Place in the yellow bin."
                ] : [
                    "Asigură-te că punga sau folia nu conține resturi alimentare.",
                    "Adună pungile mici într-o singură pungă mai mare pentru a nu zbura din mașinile de salubritate.",
                    "Depune în pubela galbenă."
                ],
                ecologicalImpact: en
                    ? "Clean polyethylene film is melted into pellets and turned into recycled bin bags."
                    : "Folia curată de polietilenă este topită în granule și transformată în saci menajeri reciclați.",
                isHazardous: false
            )

        case "Crisp packet", "Carded blister pack", "Aluminium blister pack":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Multi-layer Packaging)" : "Pubela Galbenă (Ambalaje Multistrat)",
                binColorName: "yellow",
                icon: "takeoutbag.and.cup.and.straw.fill",
                actionSteps: en ? [
                    "Empty crumbs from crisp packets.",
                    "For blisters: return expired tablets to a pharmacy; the empty blister goes in the yellow bin.",
                    "Place in the yellow bin."
                ] : [
                    "Golește firimiturile din punga de snacks.",
                    "Pentru blistere: pastilele expirate se predau obligatoriu la farmacie, blisterul gol merge la galben.",
                    "Depune în pubela galbenă."
                ],
                ecologicalImpact: en
                    ? "Metallised film protects food but requires thermal recovery or advanced optical sorting."
                    : "Filmul metalizat protejează alimentele dar necesită recuperare termică sau sortare optică avansată.",
                isHazardous: false
            )

        case "Plastic bottle cap", "Plastic lid", "Six pack rings":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (PP/PE Plastic)" : "Pubela Galbenă (Plastic PP/PE)",
                binColorName: "yellow",
                icon: "circle.grid.cross.fill",
                actionSteps: en ? [
                    "Cut six-pack rings to prevent birds and fish from getting trapped if they end up in nature.",
                    "Plastic caps can be left screwed on bottles or collected in charity campaigns.",
                    "Place in the yellow bin."
                ] : [
                    "Taie inelele de six-pack pentru a preveni prinderea păsărilor și peștilor dacă ajung accidental în natură.",
                    "Dopurile de plastic pot fi lăsate înșurubate pe sticle sau colectate în campanii caritabile.",
                    "Depune în pubela galbenă."
                ],
                ecologicalImpact: en
                    ? "Caps are made from high-quality polypropylene which is highly sought after for recycling."
                    : "Dopurile sunt realizate din polipropilenă de înaltă calitate, foarte căutată la reciclare.",
                isHazardous: false
            )

        case "Disposable food container", "Disposable plastic cup", "Other plastic container", "Other plastic cup", "Spread tub", "Squeezable tube", "Tupperware", "Other plastic":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (if clean) / Black Bin (if dirty)" : "Pubela Galbenă (dacă e curat) / Pubela Neagră (dacă e murdar)",
                binColorName: "yellow",
                icon: "shippingbox.and.arrow.backward.fill",
                actionSteps: en ? [
                    "Rinse off any sauce, cheese or grease residue.",
                    "If impossible to clean (e.g. dirty toothpaste tubes), place in general waste.",
                    "If clean, squeeze and place in the yellow bin."
                ] : [
                    "Clătește bine resturile de sos, brânză sau grăsime.",
                    "Dacă e imposibil de curățat (ex: tuburi de pastă de dinți murdare), aruncă la deșeuri reziduale (menajer).",
                    "Dacă e curat, presează și depune în pubela galbenă."
                ],
                ecologicalImpact: en
                    ? "Clean plastics are granulated and reused in car parts or appliance housings."
                    : "Masele plastice curate sunt granulate și refolosite în piese auto sau carcase electrocasnice.",
                isHazardous: false
            )

        case "Foam cup", "Foam food container", "Styrofoam piece":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (clean) or Black Bin (dirty)" : "Pubela Galbenă (curat) sau Pubela Neagră (murdar)",
                binColorName: "yellow",
                icon: "square.fill",
                actionSteps: en ? [
                    "Expanded polystyrene stained with sauce or grease goes in general waste (black bin).",
                    "Large white appliance packaging polystyrene can go to drop-off centres or shredded into the yellow bin."
                ] : [
                    "Polistirenul expandat pătat cu sos sau grăsime merge la deșeuri menajere (pubela neagră).",
                    "Bucățile mari de polistiren alb de ambalaj electrocasnice se duc la centrele CAV sau mărunțite la galben."
                ],
                ecologicalImpact: en
                    ? "Polystyrene is 95% air; recycling requires specialised thermal compaction."
                    : "Polistirenul conține 95% aer; reciclarea lui necesită compactare termică specializată.",
                isHazardous: false
            )

        // --- 6. Hazardous & Sanitary Waste ---
        case "Battery":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Special Battery Urns (Supermarket / WEEE)" : "Urne Speciale Baterii (Supermarket / DEEE)",
                binColorName: "red",
                icon: "battery.100.bolt",
                actionSteps: en ? [
                    "DO NOT place in general household waste! Risk of fire and chemical contamination.",
                    "Tape the terminals if the battery shows corrosion.",
                    "Deposit in the special collection urns at supermarket entrances (Lidl, Kaufland, Carrefour, etc.)."
                ] : [
                    "NU arunca la gunoiul menajer! Risc de incendiu și contaminare chimică.",
                    "Izolează polii cu bandă adezivă dacă bateria prezintă coroziune.",
                    "Depune în urnele speciale de la intrarea în supermarketuri (Mega Image, Lidl, Kaufland, Carrefour)."
                ],
                ecologicalImpact: en
                    ? "A single mercury button battery can pollute 500 litres of water or 1 m² of soil for 50 years."
                    : "O singură baterie tip pastilă cu mercur poate polua 500 litri de apă sau 1 metru pătrat de sol timp de 50 de ani.",
                isHazardous: true
            )

        case "Aerosol":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (Metal — fully empty only!)" : "Pubela Galbenă (Metal - numai complet golit!)",
                binColorName: "yellow",
                icon: "sprinkler.and.droplets.fill",
                actionSteps: en ? [
                    "Press the nozzle continuously in a ventilated area until no more gas or hissing comes out.",
                    "DO NOT puncture, crush or throw in fire!",
                    "Remove the plastic cap (goes separately in plastic)."
                ] : [
                    "Apasă continuu pulverizatorul într-un spațiu aerisit până nu mai iese deloc gaz sau fâsâit.",
                    "NU perfora, NU turti și NU arunca în foc tubul!",
                    "Îndepărtează capacul din plastic (merge separat la plastic)."
                ],
                ecologicalImpact: en
                    ? "Pressurised cans can explode violently in refuse truck compactors if they contain residual gas."
                    : "Tuburile presurizate pot exploda violent în compactoarele mașinilor de gunoi dacă conțin gaz rezidual.",
                isHazardous: true
            )

        case "Cigarette":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Black Bin (General / Non-recyclable Waste)" : "Pubela Neagră (Deșeuri Menajere / Nereciclabile)",
                binColorName: "gray",
                icon: "flame.fill",
                actionSteps: en ? [
                    "Make sure the butt is completely extinguished before disposal.",
                    "Use only designated street ashtrays or general waste bins.",
                    "Never discard in storm drains or on grass."
                ] : [
                    "Asigură-te că mucul este complet stins înainte de aruncare.",
                    "Aruncă exclusiv în scrumiere stradale sau coșuri de gunoi rezidual.",
                    "Nu arunca niciodată în gurile de canalizare pluvială sau pe iarbă."
                ],
                ecologicalImpact: en
                    ? "The filter contains cellulose acetate (plastic) and concentrated toxins (nicotine, arsenic, lead) that flow directly into rivers."
                    : "Filtrul conține acetat de celuloză (plastic) și toxine concentrate (nicotină, arsenic, plumb) care ajung direct în râuri.",
                isHazardous: true
            )

        case "Plastic glooves", "Tissues", "Garbage bag":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Black Bin (General / Non-recyclable Waste)" : "Pubela Neagră (Deșeuri Menajere / Nereciclabile)",
                binColorName: "gray",
                icon: "hand.raised.fill",
                actionSteps: en ? [
                    "Single-use gloves and wet/nasal tissues are hygienically contaminated.",
                    "They cannot be recycled for hygienic and structural reasons (tissue fibres are too short).",
                    "Place in the black general waste bin."
                ] : [
                    "Mănușile de unică folosință și șervețelele umede/nazale sunt contaminate sanitar.",
                    "Nu se pot recicla din motive igienice și structurale (fibrele șervețelelor sunt prea scurte).",
                    "Depune în pubela neagră de deșeuri reziduale."
                ],
                ecologicalImpact: en
                    ? "This waste ends up at licensed ecological landfills or energy-recovery incinerators."
                    : "Aceste deșeuri ajung la depozite ecologice autorizate sau incineratoare cu recuperare de energie.",
                isHazardous: false
            )

        case "Food waste":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Brown Bin (Biowaste / Compost)" : "Pubela Maro (Biodeșeuri / Compost)",
                binColorName: "brown",
                icon: "carrot.fill",
                actionSteps: en ? [
                    "Collect without ordinary plastic bags (use compostable bags or dispose directly).",
                    "Include: fruit/vegetable peelings, coffee grounds, bread scraps.",
                    "Avoid large bones or large quantities of meat if using a garden composter."
                ] : [
                    "Colectează fără pungi de plastic obișnuite (folosește saci bio-compostabili sau aruncă direct).",
                    "Include: coji de fructe/legume, zaț de cafea, resturi de pâine.",
                    "Evită oasele mari sau cantitățile mari de carne dacă compostorul este de grădină."
                ],
                ecologicalImpact: en
                    ? "Biowaste turned into compost fertilises the soil and avoids methane production at landfill."
                    : "Biodeșeurile transformate în compost fertilizează solul și evită producerea de gaz metan la groapa de gunoi.",
                isHazardous: false
            )

        case "Shoe", "Rope & strings":
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Textile / Charity Containers or Black Bin" : "Containere Speciale Haine/Textile sau Pubela Neagră",
                binColorName: "gray",
                icon: "shoeprints.fill",
                actionSteps: en ? [
                    "If the footwear is in good condition, donate to textile charity containers.",
                    "If completely destroyed, place in general waste.",
                    "Textile or synthetic ropes go in general waste — they jam sorting station axles."
                ] : [
                    "Dacă încălțămintea este în stare bună, donează la containerele caritabile de textile.",
                    "Dacă este distrusă complet, se aruncă la deșeuri menajere.",
                    "Sforile și frânghiile textile/sintetice merg la deșeuri reziduale (se blochează în axele stațiilor de sortare)."
                ],
                ecologicalImpact: en
                    ? "Footwear contains dozens of composite materials glued together that are difficult to separate mechanically."
                    : "Încălțămintea conține zeci de materiale compozite lipite greu de separat mecanic.",
                isHazardous: false
            )

        case "Unlabeled litter", _:
            return RecyclingAdvice(
                wasteType: localizedTrashName(id),
                binCategory: en ? "Yellow Bin (recyclable) / Black Bin (general waste)" : "Pubela Galbenă (Reciclabil) / Neagră (Menajer)",
                binColorName: "yellow",
                icon: "arrow.triangle.2.circlepath",
                actionSteps: en ? [
                    "Check if the packaging has the recycling symbol (Möbius loop with numbers 1–7).",
                    "Clean and dry the waste before disposal.",
                    "If clean plastic or metal ➜ Yellow. If dirty or undefined composite ➜ Black."
                ] : [
                    "Verifică dacă ambalajul are simbolul reciclării (bucla Möbius cu cifre 1-7).",
                    "Curăță și usucă deșeul înainte de depozitare.",
                    "Dacă este plastic sau metal curat ➜ Galben. Dacă este murdar sau compozit nedefinit ➜ Negru."
                ],
                ecologicalImpact: en
                    ? "Correct sorting at source improves recycled material quality and reduces pollution."
                    : "Sortarea corectă la sursă crește calitatea materialului reciclat și reduce poluarea.",
                isHazardous: false
            )
        }
    }
}

// MARK: - Conversie Orientare UIImage -> CGImagePropertyOrientation
extension CGImagePropertyOrientation {
    init(_ uiOrientation: UIImage.Orientation) {
        switch uiOrientation {
        case .up: self = .up
        case .upMirrored: self = .upMirrored
        case .down: self = .down
        case .downMirrored: self = .downMirrored
        case .left: self = .left
        case .leftMirrored: self = .leftMirrored
        case .right: self = .right
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}
