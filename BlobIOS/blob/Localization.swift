//
//  Localization.swift
//  Blob
//
//  Created by Sebastian on 12/07/2026.
//

import SwiftUI
import Combine

/// Limbile disponibile în aplicație.
enum AppLanguage: String, CaseIterable, Identifiable {
    case romanian = "ro"
    case english = "en"

    var id: String { rawValue }

    var isEnglish: Bool { self == .english }

    /// Numele afișat în selector (chiar în limba respectivă, ca să fie mereu recognoscibil).
    var displayName: String {
        switch self {
        case .romanian: return "Română"
        case .english: return "English"
        }
    }

    var flag: String {
        switch self {
        case .romanian: return "🇷🇴"
        case .english: return "🇬🇧"
        }
    }
}

/// Temele disponibile în aplicație (Sistem / Luminos / Întunecat).
enum AppTheme: String, CaseIterable, Identifiable {
    case system = "system"
    case light = "light"
    case dark = "dark"

    var id: String { rawValue }

    var displayName: String { displayName(isEnglish: false) }

    func displayName(isEnglish: Bool) -> String {
        switch self {
        case .system: return isEnglish ? "Automatic (System)" : "Automat (Sistem)"
        case .light:  return isEnglish ? "Light"             : "Luminos"
        case .dark:   return isEnglish ? "Dark"              : "Întunecat"
        }
    }

    var icon: String {
        switch self {
        case .system: return "circle.lefthalf.filled"
        case .light: return "sun.max.fill"
        case .dark: return "moon.fill"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}

/// Cheile de text folosite în aplicație. Se adaugă aici pe măsură ce apar ecrane noi.
enum L10nKey {
    case welcomeTitle
    case welcomeSubtitle
    case firstNamePlaceholder
    case firstNameHint
    case firstNameTooShort
    case usernamePlaceholder
    case usernameHint
    case usernameTooShort
    case continueButton
    case chooseLanguage
    case profileSectionTitle
    case feature1Title
    case feature1Desc
    case feature2Title
    case feature2Desc
    case feature3Title
    case feature3Desc
    case privacyFooter
    case getStartedButton
    case showcaseTitle
    case showcaseSubtitle
    case feature1Tag
    case feature2Tag
    case feature3Tag
    case backButton
    case usernameTaken
    case usernameAvailable
    case checkingUsername
    case referralCodePlaceholder
    case referralApplied
    case referralBonus
    case visualStyleTitle
    case visualStyleLiquidGlass
    case visualStyleLiquidGlassDesc
    case visualStyleSolid
    case visualStyleSolidDesc
    case clusterCalloutTitle
    case clusterAverageScore
    case skipShowcase
    case signedSecurityFooter
    case usernameProhibited
    case usernameNoSpaces
    case usernameInvalidChars
    case cloudKitRequiredError
}

/// Obiect observabil care ține limba curentă și oferă traducerea pentru o cheie.
/// Se salvează automat în @AppStorage, deci preferința persistă între lansări.
final class LocalizationManager: ObservableObject {
    @AppStorage("appLanguage") private var storedLanguage: String = ""

    @Published var language: AppLanguage = .romanian {
        didSet {
            storedLanguage = language.rawValue
        }
    }

    var isEnglish: Bool {
        language == .english
    }

    init() {
        if let stored = UserDefaults.standard.string(forKey: "appLanguage"), !stored.isEmpty,
           let valid = AppLanguage(rawValue: stored) {
            self.language = valid
        } else {
            // Detecție automată: dacă limba preferată a sistemului conține "ro", folosește Română, altfel Engleză
            let preferred = Locale.preferredLanguages.first?.lowercased() ?? ""
            if preferred.hasPrefix("ro") {
                self.language = .romanian
            } else {
                self.language = .english
            }
            self.storedLanguage = self.language.rawValue
        }
    }

    func text(_ key: L10nKey) -> String {
        switch (key, language) {
        case (.welcomeTitle, .romanian): return "Bine ai venit pe Blob"
        case (.welcomeTitle, .english): return "Welcome to Blob"

        case (.welcomeSubtitle, .romanian): return "Scanează deșeurile, monitorizează scorul ecologic și contribuie activ la o comunitate mai curată."
        case (.welcomeSubtitle, .english): return "Scan waste, monitor your eco score, and actively contribute to a cleaner community."

        case (.feature1Title, .romanian): return "Scor Ecologic & Monitorizare"
        case (.feature1Title, .english): return "Eco Score & Monitoring"

        case (.feature1Desc, .romanian): return "Calculează scorul ecologic al zonei tale în timp real și urmărește progresul comunității."
        case (.feature1Desc, .english): return "Calculate your area's eco score in real-time and track community progress."

        case (.feature2Title, .romanian): return "Scanare & Detecție Deșeuri"
        case (.feature2Title, .english): return "Scan & Detect Waste"

        case (.feature2Desc, .romanian): return "Fotografiază și identifică deșeurile din jur, adăugându-le instant pe harta interactivă."
        case (.feature2Desc, .english): return "Take a photo to automatically identify waste and log it directly onto the interactive map."

        case (.feature3Title, .romanian): return "Hartă & Comunitate"
        case (.feature3Title, .english): return "Map & Community"

        case (.feature3Desc, .romanian): return "Rapoartele sunt centralizate pe hartă, oferind până la 10 puncte per scanare."
        case (.feature3Desc, .english): return "Reports are centralized on the map, earning up to 10 points per scan."

        case (.profileSectionTitle, .romanian): return "Configurare Profil"
        case (.profileSectionTitle, .english): return "Profile Setup"

        case (.firstNamePlaceholder, .romanian): return "Prenume"
        case (.firstNamePlaceholder, .english): return "First Name"

        case (.firstNameHint, .romanian): return "Cum dorești să ți se adreseze aplicația (minim 2 caractere)."
        case (.firstNameHint, .english): return "How the app will greet and address you (min 2 characters)."

        case (.firstNameTooShort, .romanian): return "Prenumele trebuie să aibă cel puțin 2 caractere"
        case (.firstNameTooShort, .english): return "First name must be at least 2 characters"

        case (.usernamePlaceholder, .romanian): return "Nume de utilizator"
        case (.usernamePlaceholder, .english): return "Username"

        case (.usernameHint, .romanian): return "Identificator unic pentru rapoarte (3-20 caractere)."
        case (.usernameHint, .english): return "Unique identifier for reports (3-20 characters)."

        case (.usernameTooShort, .romanian): return "Numele de utilizator trebuie să aibă între 3 și 20 de caractere"
        case (.usernameTooShort, .english): return "Username must be between 3 and 20 characters"

        case (.continueButton, .romanian): return "Continuă"
        case (.continueButton, .english): return "Continue"

        case (.chooseLanguage, .romanian): return "Limbă"
        case (.chooseLanguage, .english): return "Language"

        case (.privacyFooter, .romanian): return "Profilul tău și rapoartele sunt sincronizate în siguranță în cloudul securizat Apple CloudKit."
        case (.privacyFooter, .english): return "Your profile and reports are securely synchronized in Apple CloudKit secure cloud."

        case (.getStartedButton, .romanian): return "Să începem"
        case (.getStartedButton, .english): return "Get Started"

        case (.showcaseTitle, .romanian): return "Descoperă Blob"
        case (.showcaseTitle, .english): return "Discover Blob"

        case (.showcaseSubtitle, .romanian): return "Explorează funcționalitățile create pentru a proteja natura și a câștiga puncte."
        case (.showcaseSubtitle, .english): return "Explore the features designed to protect nature and earn points."

        case (.feature1Tag, .romanian): return "SCOR ECOLOGIC"
        case (.feature1Tag, .english): return "ECO SCORE"

        case (.feature2Tag, .romanian): return "SCANARE & DETECȚIE"
        case (.feature2Tag, .english): return "SCAN & DETECT"

        case (.feature3Tag, .romanian): return "HARTĂ & COMUNITATE"
        case (.feature3Tag, .english): return "MAP & COMMUNITY"

        case (.backButton, .romanian): return "Înapoi"
        case (.backButton, .english): return "Back"

        case (.usernameTaken, .romanian): return "Acest username este deja asociat altui cont iCloud."
        case (.usernameTaken, .english): return "This username is already linked to another iCloud account."

        case (.usernameAvailable, .romanian): return "Nume de utilizator disponibil"
        case (.usernameAvailable, .english): return "Username is available"

        case (.checkingUsername, .romanian): return "Se verifică disponibilitatea…"
        case (.checkingUsername, .english): return "Checking availability…"

        case (.referralCodePlaceholder, .romanian): return "Cod recomandare / prieten (opțional)"
        case (.referralCodePlaceholder, .english): return "Referral / friend code (optional)"

        case (.referralApplied, .romanian): return "+5 puncte bonus de bun venit activate!"
        case (.referralApplied, .english): return "+5 welcome bonus points activated!"

        case (.referralBonus, .romanian): return "Bonus recomandare prieten"
        case (.referralBonus, .english): return "Friend referral bonus"

        case (.visualStyleTitle, .romanian): return "Stil vizual & accesibilitate"
        case (.visualStyleTitle, .english): return "Visual style & accessibility"

        case (.visualStyleLiquidGlass, .romanian): return "Liquid Glass (Modern)"
        case (.visualStyleLiquidGlass, .english): return "Liquid Glass (Modern)"

        case (.visualStyleLiquidGlassDesc, .romanian): return "Efecte de profunzime, reflexii fluide și translucență completă."
        case (.visualStyleLiquidGlassDesc, .english): return "Depth effects, fluid reflections and full translucency."

        case (.visualStyleSolid, .romanian): return "Solid & Clasic (Compatibil iOS 17+)"
        case (.visualStyleSolid, .english): return "Solid & Classic (iOS 17+ Compatible)"

        case (.visualStyleSolidDesc, .romanian): return "Contrast ridicat, fără transparențe solicitante, accesibilitate sporită."
        case (.visualStyleSolidDesc, .english): return "High contrast, solid surfaces, enhanced accessibility."

        case (.clusterCalloutTitle, .romanian): return "Focar deșeuri (Scanări comasate)"
        case (.clusterCalloutTitle, .english): return "Waste cluster (Combined scans)"

        case (.clusterAverageScore, .romanian): return "Medie scor poluare"
        case (.clusterAverageScore, .english): return "Average pollution score"

        case (.skipShowcase, .romanian): return "Sari peste"
        case (.skipShowcase, .english): return "Skip"

        case (.signedSecurityFooter, .romanian): return "Securizat prin iCloud & semnat pe acest dispozitiv."
        case (.signedSecurityFooter, .english): return "Secured via iCloud & signed on this device."

        case (.usernameProhibited, .romanian): return "Acest nume de utilizator nu este permis (referințe extremiste, totalitare sau comuniste). Alege alt nume."
        case (.usernameProhibited, .english): return "This username is not allowed (extremist, totalitarian, or communist references). Choose another name."

        case (.usernameNoSpaces, .romanian): return "Numele de utilizator nu poate conține spații sau caractere invizibile."
        case (.usernameNoSpaces, .english): return "Username cannot contain spaces or invisible characters."

        case (.usernameInvalidChars, .romanian): return "Folosește 3–20 caractere: doar litere mici (a-z), cifre (0-9), _ și ., fără spații."
        case (.usernameInvalidChars, .english): return "Use 3–20 characters: only lowercase letters (a-z), digits (0-9), _, and ., with no spaces."

        case (.cloudKitRequiredError, .romanian): return "CloudKit este deconectat. Conectează-te la iCloud din Setări pentru a folosi aplicația."
        case (.cloudKitRequiredError, .english): return "CloudKit is disconnected. Sign in to iCloud in Settings to use the app."
        }
    }
}
