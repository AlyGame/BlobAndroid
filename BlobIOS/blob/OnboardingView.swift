//
//  OnboardingView.swift
//  blob
//
//  Created by Sebastian on 19/07/2026.
//  100% Native Apple HIG Style — System colors, typography & standard controls.
//

import SwiftUI
import Combine
import MapKit
import CryptoKit

// MARK: - Onboarding Step Enum

enum OnboardingStep: Hashable {
    case profileSetup
    case featureShowcase
}

// MARK: - Main Onboarding View

struct OnboardingView: View {
    var onComplete: (() -> Void)? = nil

    @AppStorage("didFinishOnboarding") private var didFinishOnboarding = false
    @AppStorage("username") private var savedUsername: String = ""
    @AppStorage("firstName") private var savedFirstName: String = ""

    @StateObject private var localization = LocalizationManager()
    @ObservedObject private var cloudKit = CloudKitService.shared

    @State private var currentStep: OnboardingStep = .profileSetup
    @State private var firstName: String = ""
    @State private var username: String = ""
    @State private var referralCode: String = ""
    @State private var isSaving: Bool = false
    @State private var errorMessage: String?
    @State private var showcaseIndex: Int = 0

    // Stări validare unicitate username
    @State private var isCheckingUsername: Bool = false
    @State private var isUsernameAvailableState: Bool? = nil
    @State private var usernameCheckTask: Task<Void, Never>? = nil
    @State private var usernameCheckGeneration: Int = 0

    private enum Field: Hashable {
        case firstName
        case username
        case referralCode
    }
    @FocusState private var focusedField: Field?

    @Environment(\.colorScheme) private var colorScheme

    private var trimmedFirstName: String {
        firstName.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var trimmedUsername: String {
        username.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var isFirstNameValid: Bool {
        trimmedFirstName.count >= 2
    }

    private var isCloudKitConnected: Bool {
        cloudKit.iCloudStatus == .available && !cloudKit.isLocalOnly
    }

    private var isUsernameValid: Bool {
        !username.isProhibitedUsername
            && !username.containsDisallowedWhitespace
            && username.isValidUsernameFormat
            && isUsernameAvailableState == true
    }

    private var isFormValid: Bool {
        isCloudKitConnected && isFirstNameValid && isUsernameValid && !isCheckingUsername
    }

    private func clearUsernameValidationError() {
        let validationErrors: Set<String> = [
            localization.text(L10nKey.usernameTaken),
            localization.text(L10nKey.usernameProhibited),
            localization.text(L10nKey.usernameNoSpaces),
            localization.text(L10nKey.usernameInvalidChars),
            localization.text(L10nKey.usernameTooShort),
            localization.text(L10nKey.cloudKitRequiredError)
        ]
        if let current = errorMessage, validationErrors.contains(current) {
            errorMessage = nil
        }
    }

    private func checkUsernameWithTimeout(name: String, seconds: Int = 8) async -> UsernameStatus {
        final class ResumeOnce: @unchecked Sendable {
            private let lock = NSLock()
            private var resumed = false
            private let continuation: CheckedContinuation<UsernameStatus, Never>

            init(_ continuation: CheckedContinuation<UsernameStatus, Never>) {
                self.continuation = continuation
            }

            func resume(_ value: UsernameStatus) {
                lock.lock()
                let shouldResume = !resumed
                if shouldResume { resumed = true }
                lock.unlock()
                if shouldResume {
                    continuation.resume(returning: value)
                }
            }
        }

        return await withCheckedContinuation { continuation in
            let once = ResumeOnce(continuation)
            let timeoutTask = Task {
                try? await Task.sleep(for: .seconds(seconds))
                once.resume(.error("CloudKit nu a răspuns la timp. Încearcă din nou."))
            }

            Task {
                let status = await CloudKitService.shared.checkUsernameStatus(name)
                timeoutTask.cancel()
                once.resume(status)
            }
        }
    }

    private func checkUsernameAvailability(_ name: String) {
        usernameCheckTask?.cancel()
        usernameCheckGeneration += 1
        let activeGeneration = usernameCheckGeneration

        guard !name.isEmpty else {
            isCheckingUsername = false
            isUsernameAvailableState = nil
            clearUsernameValidationError()
            return
        }
        // Verifică mai întâi numele interzise (ex. "Adolf Hitler") pentru a afișa mesajul clar de moderare
        if name.isProhibitedUsername {
            isCheckingUsername = false
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameProhibited)
            return
        }
        if name.containsDisallowedWhitespace {
            isCheckingUsername = false
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameNoSpaces)
            return
        }
        guard name.isValidUsernameFormat else {
            isCheckingUsername = false
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameInvalidChars)
            return
        }
        guard isCloudKitConnected else {
            isCheckingUsername = false
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.cloudKitRequiredError)
            return
        }

        isCheckingUsername = true
        usernameCheckTask = Task {
            try? await Task.sleep(for: .milliseconds(250))
            guard !Task.isCancelled, activeGeneration == self.usernameCheckGeneration else { return }

            let status = await checkUsernameWithTimeout(name: name, seconds: 8)
            guard !Task.isCancelled, activeGeneration == self.usernameCheckGeneration else { return }

            await MainActor.run {
                guard activeGeneration == self.usernameCheckGeneration else { return }
                self.isCheckingUsername = false
                switch status {
                case .available:
                    self.isUsernameAvailableState = true
                    self.clearUsernameValidationError()
                case .ownedByCurrentICloud(let displayName):
                    self.isUsernameAvailableState = true
                    if self.firstName.isEmpty && !displayName.isEmpty && displayName != name {
                        self.firstName = displayName
                    }
                    self.errorMessage = nil
                case .prohibited:
                    self.isUsernameAvailableState = false
                    self.errorMessage = self.localization.text(L10nKey.usernameProhibited)
                    UINotificationFeedbackGenerator().notificationOccurred(.error)
                case .takenByOtherICloud:
                    self.isUsernameAvailableState = false
                    self.errorMessage = self.localization.text(L10nKey.usernameTaken)
                    UINotificationFeedbackGenerator().notificationOccurred(.warning)
                case .invalid:
                    self.isUsernameAvailableState = false
                    if name.containsDisallowedWhitespace {
                        self.errorMessage = self.localization.text(L10nKey.usernameNoSpaces)
                    } else {
                        self.errorMessage = self.localization.text(L10nKey.usernameInvalidChars)
                    }
                case .reserved:
                    self.isUsernameAvailableState = false
                    self.errorMessage = self.localization.text(L10nKey.usernameTooShort)
                case .error(let msg):
                    self.isUsernameAvailableState = false
                    self.errorMessage = msg
                }
            }
        }
    }

    /// Încearcă recuperarea automată a contului dacă username-ul este deja semnat pe acest cont iCloud.
    private func attemptAccountRecovery() async -> Bool {
        let clean = trimmedUsername.sanitizedUsername
        guard let displayName = await CloudKitService.shared.recoverAccount(username: clean) else {
            return false
        }
        // Restaurare sesiune locală
        savedFirstName = displayName
        savedUsername = clean
        UserDefaults.standard.set(displayName, forKey: "firstName")
        UserDefaults.standard.set(clean, forKey: "username")
        UserDefaults.standard.set(true, forKey: "didFinishOnboarding")
        UserDefaults.standard.synchronize()
        didFinishOnboarding = true
        return true
    }


    var body: some View {
        NavigationStack {
            ZStack {
                ZStack {
                    Color(uiColor: .systemGroupedBackground)
                    if currentStep == .profileSetup {
                        RadialGradient(
                            gradient: Gradient(colors: [
                                Color(uiColor: .systemGreen).opacity(colorScheme == .dark ? 0.18 : 0.08),
                                Color.clear
                            ]),
                            center: .top,
                            startRadius: 0,
                            endRadius: 500
                        )
                        .transition(.opacity)
                    }
                }
                .ignoresSafeArea()
                .animation(.easeInOut(duration: 0.35), value: currentStep)

                Group {
                    switch currentStep {
                    case .profileSetup:
                        profileSetupScreen
                            .transition(
                                .asymmetric(
                                    insertion: .move(edge: .leading).combined(with: .opacity),
                                    removal: .move(edge: .leading).combined(with: .opacity)
                                )
                            )
                    case .featureShowcase:
                        featureShowcaseScreen
                            .transition(
                                .asymmetric(
                                    insertion: .move(edge: .trailing).combined(with: .opacity),
                                    removal: .move(edge: .trailing).combined(with: .opacity)
                                )
                            )
                    }
                }
                .animation(.spring(response: 0.45, dampingFraction: 0.85), value: currentStep)
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if currentStep == .featureShowcase {
                        Button {
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            withAnimation(.spring(response: 0.4, dampingFraction: 0.85)) {
                                currentStep = .profileSetup
                            }
                        } label: {
                            HStack(spacing: 4) {
                                Image(systemName: "chevron.left")
                                    .font(.body.weight(.semibold))
                                Text(localization.text(L10nKey.backButton))
                                    .font(.body)
                            }
                            .foregroundStyle(Color(uiColor: .systemGreen))
                        }
                    }
                }

                ToolbarItem(placement: .topBarTrailing) {
                    languageMenu
                }
            }
            .foregroundStyle(Color(uiColor: .label))
            .tint(Color(uiColor: .systemGreen))
            .onChange(of: cloudKit.iCloudStatus) { _, status in
                if status == .available, !username.isEmpty, isUsernameAvailableState != true {
                    checkUsernameAvailability(username)
                }
            }
            .onAppear {
                if firstName.isEmpty {
                    let stored = UserDefaults.standard.string(forKey: "firstName") ?? savedFirstName
                    if !stored.isEmpty { firstName = stored }
                }
                if username.isEmpty {
                    let stored = UserDefaults.standard.string(forKey: "username") ?? savedUsername
                    if !stored.isEmpty { username = stored }
                } else if cloudKit.iCloudStatus == .available {
                    Task {
                        _ = await attemptAccountRecovery()
                        if !didFinishOnboarding {
                            checkUsernameAvailability(username)
                        }
                    }
                }
            }
        }
    }

    // MARK: - SCREEN 1: Profile Setup Screen

    private var profileSetupScreen: some View {
        ScrollView {
            VStack(spacing: 32) {
                // Header Hero
                welcomeHeader
                    .padding(.top, 24)

                // Input Card
                profileCard
                    .padding(.horizontal, 24)

                Spacer(minLength: 24)
            }
            .padding(.bottom, 20)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            setupBottomBar
        }
        .onTapGesture {
            focusedField = nil
        }
    }

    private var welcomeHeader: some View {
        VStack(spacing: 16) {
            // App Hero Icon
            Group {
                if let uiImage = UIImage(named: "BlobLogo") ?? UIImage(named: "blob-squared") ?? UIImage(contentsOfFile: Bundle.main.path(forResource: "blob-squared", ofType: "png") ?? "") {
                    Image(uiImage: uiImage)
                        .resizable()
                        .scaledToFit()
                } else {
                    Image("BlobLogo")
                        .resizable()
                        .scaledToFit()
                }
            }
            .frame(width: 88, height: 88)
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.45 : 0.15), radius: 14, x: 0, y: 6)

            VStack(spacing: 8) {
                Text(localization.text(L10nKey.welcomeTitle))
                    .font(.system(size: 32, weight: .bold, design: .default))
                    .foregroundStyle(Color(uiColor: .label))
                    .multilineTextAlignment(.center)
                    .id("title-\(localization.language.rawValue)")

                Text(localization.text(L10nKey.welcomeSubtitle))
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .multilineTextAlignment(.center)
                    .lineSpacing(3)
                    .padding(.horizontal, 28)
                    .id("subtitle-\(localization.language.rawValue)")
            }
        }
        .frame(maxWidth: .infinity)
    }

    private var cardBorderColor: Color {
        if isFormValid {
            return Color(uiColor: .systemGreen).opacity(0.85)
        } else if focusedField != nil {
            return Color(uiColor: .systemGreen).opacity(0.35)
        } else {
            return Color(uiColor: .separator).opacity(0.25)
        }
    }

    private var cardBorderWidth: CGFloat {
        if isFormValid {
            return 1.6
        } else if focusedField != nil {
            return 1.1
        } else {
            return 0.5
        }
    }

    private var profileCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(localization.text(L10nKey.profileSectionTitle))
                .font(.footnote.weight(.medium))
                .foregroundStyle(Color(uiColor: .secondaryLabel))
                .textCase(.uppercase)
                .padding(.leading, 8)

            VStack(spacing: 0) {
                // Language Selection Row
                HStack {
                    Label {
                        Text(localization.text(L10nKey.chooseLanguage))
                            .font(.body)
                            .foregroundStyle(Color(uiColor: .label))
                    } icon: {
                        Image(systemName: "globe")
                            .foregroundStyle(Color(uiColor: .systemBlue))
                            .frame(width: 24)
                    }

                    Spacer()

                    Picker(localization.text(L10nKey.chooseLanguage), selection: $localization.language) {
                        ForEach(AppLanguage.allCases) { lang in
                            Text("\(lang.flag) \(lang.displayName)").tag(lang)
                        }
                    }
                    .pickerStyle(.menu)
                    .tint(Color(uiColor: .systemGreen))
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)

                Divider()
                    .padding(.leading, 48)

                // First Name Row
                HStack(spacing: 12) {
                    Image(systemName: "person.fill")
                        .font(.title3)
                        .foregroundStyle(
                            isFirstNameValid
                                ? Color(uiColor: .systemGreen)
                                : (focusedField == .firstName ? Color(uiColor: .systemGreen).opacity(0.7) : Color(uiColor: .tertiaryLabel))
                        )
                        .frame(width: 24)
                        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: isFirstNameValid)
                        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: focusedField)

                    TextField(localization.text(L10nKey.firstNamePlaceholder), text: $firstName)
                        .textContentType(.givenName)
                        .textInputAutocapitalization(.words)
                        .focused($focusedField, equals: .firstName)
                        .font(.body)
                        .foregroundStyle(Color(uiColor: .label))
                        .submitLabel(.next)
                        .onSubmit {
                            focusedField = .username
                        }

                    if !firstName.isEmpty {
                        Button {
                            firstName = ""
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundStyle(Color(uiColor: .tertiaryLabel))
                                .font(.body)
                        }
                        .buttonStyle(.plain)
                    }

                    if isFirstNameValid {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Color(uiColor: .systemGreen))
                            .font(.body)
                            .transition(.scale(scale: 0.4).combined(with: .opacity))
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 14)
                .animation(.spring(response: 0.4, dampingFraction: 0.7), value: isFirstNameValid)

                Divider()
                    .padding(.leading, 48)

                // Username Input Row
                HStack(spacing: 12) {
                    Image(systemName: "at")
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(
                            isUsernameAvailableState == false
                                ? Color(uiColor: .systemRed)
                                : (isUsernameValid
                                    ? Color(uiColor: .systemGreen)
                                    : (focusedField == .username ? Color(uiColor: .systemGreen).opacity(0.7) : Color(uiColor: .tertiaryLabel)))
                        )
                        .frame(width: 24)
                        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: isUsernameValid)
                        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: isUsernameAvailableState)
                        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: focusedField)

                    TextField(localization.text(L10nKey.usernamePlaceholder), text: $username)
                        .textContentType(.username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($focusedField, equals: .username)
                        .font(.body)
                        .foregroundStyle(Color(uiColor: .label))
                        .submitLabel(.next)
                        .onChange(of: username) { _, newValue in
                            checkUsernameAvailability(newValue)
                        }
                        .onSubmit {
                            focusedField = .referralCode
                        }

                    if isCheckingUsername {
                        ProgressView()
                            .controlSize(.small)
                    } else if !username.isEmpty {
                        Button {
                            username = ""
                            isUsernameAvailableState = nil
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundStyle(Color(uiColor: .tertiaryLabel))
                                .font(.body)
                        }
                        .buttonStyle(.plain)
                    }

                    if isUsernameValid && isUsernameAvailableState == true {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Color(uiColor: .systemGreen))
                            .font(.body)
                            .transition(.scale(scale: 0.4).combined(with: .opacity))
                    } else if isUsernameAvailableState == false {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .foregroundStyle(Color(uiColor: .systemRed))
                            .font(.body)
                            .transition(.scale(scale: 0.4).combined(with: .opacity))
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 14)
                .animation(.spring(response: 0.4, dampingFraction: 0.7), value: isUsernameValid)

                Divider()
                    .padding(.leading, 48)

                // Referral Code Input Row (Opțional)
                HStack(spacing: 12) {
                    Image(systemName: "gift.fill")
                        .font(.headline)
                        .foregroundStyle(!referralCode.isEmpty ? Color(uiColor: .systemOrange) : (focusedField == .referralCode ? Color(uiColor: .systemOrange).opacity(0.8) : Color(uiColor: .tertiaryLabel)))
                        .frame(width: 24)

                    TextField(localization.text(L10nKey.referralCodePlaceholder), text: $referralCode)
                        .textContentType(.username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($focusedField, equals: .referralCode)
                        .font(.subheadline)
                        .foregroundStyle(Color(uiColor: .label))
                        .submitLabel(.done)
                        .onSubmit {
                            if isFormValid { proceedToShowcase() }
                        }

                    if !referralCode.isEmpty {
                        Text("+5 pts")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.orange)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color.orange.opacity(0.12), in: Capsule())
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)

                Divider()
                    .padding(.leading, 16)

                // Indicator securitate iCloud & Dispozitiv
                HStack(spacing: 10) {
                    Image(systemName: "lock.icloud.fill")
                        .font(.subheadline)
                        .foregroundStyle(Color(uiColor: .systemGreen))
                    Text(localization.text(L10nKey.signedSecurityFooter))
                        .font(.caption2)
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                    Spacer()
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(Color(uiColor: .secondarySystemFill).opacity(0.35))
            }
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(cardBorderColor, lineWidth: cardBorderWidth)
                    .animation(.spring(response: 0.5, dampingFraction: 0.78), value: isFormValid)
                    .animation(.spring(response: 0.35, dampingFraction: 0.82), value: focusedField)
            )
            .shadow(
                color: isFormValid ? Color(uiColor: .systemGreen).opacity(0.18) : Color.black.opacity(colorScheme == .dark ? 0.25 : 0.04),
                radius: isFormValid ? 12 : 6,
                x: 0,
                y: isFormValid ? 4 : 2
            )
            .animation(.spring(response: 0.5, dampingFraction: 0.8), value: isFormValid)

            // Error message if invalid submission attempted
            if let errorMessage {
                Label(errorMessage, systemImage: "exclamationmark.circle.fill")
                    .foregroundStyle(Color(uiColor: .systemRed))
                    .font(.caption)
                    .padding(.leading, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
    }

    private var setupBottomBar: some View {
        VStack(spacing: 8) {
            Button(action: proceedToShowcase) {
                HStack(spacing: 8) {
                    Text(localization.text(L10nKey.continueButton))
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.white)
                    Image(systemName: "arrow.right")
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.white)
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 52)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(uiColor: .systemGreen))
            .foregroundStyle(.white)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .disabled(!isFormValid)
            .animation(.snappy, value: isFormValid)

            Text(localization.text(L10nKey.privacyFooter))
                .font(.caption2)
                .foregroundStyle(Color(uiColor: .tertiaryLabel))
                .multilineTextAlignment(.center)
                .padding(.horizontal, 8)
        }
        .padding(.horizontal, 24)
        .padding(.top, 14)
        .padding(.bottom, 10)
        .background(
            Color(uiColor: .systemGroupedBackground)
                .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.3 : 0.05), radius: 8, x: 0, y: -4)
        )
    }

    private func proceedToShowcase() {
        guard isCloudKitConnected else {
            errorMessage = localization.text(L10nKey.cloudKitRequiredError)
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        guard isFirstNameValid else {
            errorMessage = localization.text(L10nKey.firstNameTooShort)
            focusedField = .firstName
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            return
        }

        if username.isProhibitedUsername {
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameProhibited)
            focusedField = .username
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        if username.containsDisallowedWhitespace {
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameNoSpaces)
            focusedField = .username
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        guard username.isValidUsernameFormat else {
            isUsernameAvailableState = false
            errorMessage = localization.text(L10nKey.usernameInvalidChars)
            focusedField = .username
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            return
        }

        // Dacă username-ul e ocupat sau verificarea a eșuat
        if isUsernameAvailableState == false {
            if errorMessage == nil {
                errorMessage = localization.text(L10nKey.usernameTaken)
            }
            focusedField = .username
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        guard isUsernameValid else {
            errorMessage = localization.text(L10nKey.usernameInvalidChars)
            focusedField = .username
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            return
        }

        focusedField = nil
        errorMessage = nil

        savedFirstName = trimmedFirstName
        savedUsername = username
        UserDefaults.standard.set(trimmedFirstName, forKey: "firstName")
        UserDefaults.standard.set(username, forKey: "username")
        UserDefaults.standard.synchronize()

        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        withAnimation(.spring(response: 0.45, dampingFraction: 0.85)) {
            currentStep = .featureShowcase
        }
    }


    // MARK: - SCREEN 2: Super Animated & Fluid Feature Showcase

    private var featureShowcaseScreen: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                Button(localization.text(L10nKey.skipShowcase)) {
                    finishOnboarding()
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color(uiColor: .systemGreen))
                .padding(.horizontal, 20)
                .padding(.top, 6)
            }

            // Header
            VStack(spacing: 6) {
                Text(localization.text(L10nKey.showcaseTitle))
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(Color(uiColor: .label))
                    .multilineTextAlignment(.center)

                Text(localization.text(L10nKey.showcaseSubtitle))
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 24)
            }
            .padding(.top, 6)
            .padding(.bottom, 14)

            // Animated TabView Carousel
            TabView(selection: $showcaseIndex) {
                ShowcaseCardView(
                    index: 0,
                    tag: localization.text(L10nKey.feature1Tag),
                    title: localization.text(L10nKey.feature1Title),
                    description: localization.text(L10nKey.feature1Desc),
                    accentColor: Color(uiColor: .systemGreen)
                ) {
                    RealtimeMonitoringAnimation(localization: localization)
                }
                .tag(0)

                ShowcaseCardView(
                    index: 1,
                    tag: localization.text(L10nKey.feature2Tag),
                    title: localization.text(L10nKey.feature2Title),
                    description: localization.text(L10nKey.feature2Desc),
                    accentColor: Color(uiColor: .systemTeal)
                ) {
                    AIScanningAnimation(localization: localization)
                }
                .tag(1)

                ShowcaseCardView(
                    index: 2,
                    tag: localization.text(L10nKey.feature3Tag),
                    title: localization.text(L10nKey.feature3Title),
                    description: localization.text(L10nKey.feature3Desc),
                    accentColor: Color(uiColor: .systemBlue)
                ) {
                    MapCommunityAnimation(localization: localization)
                }
                .tag(2)
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .animation(.spring(response: 0.4, dampingFraction: 0.82), value: showcaseIndex)

            // Showcase Pagination & Action Controls
            VStack(spacing: 16) {
                // Page Indicator Dots
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { idx in
                        Capsule()
                            .fill(showcaseIndex == idx ? Color(uiColor: .systemGreen) : Color(uiColor: .tertiaryLabel).opacity(0.4))
                            .frame(width: showcaseIndex == idx ? 24 : 8, height: 8)
                            .animation(.spring(response: 0.35, dampingFraction: 0.75), value: showcaseIndex)
                            .onTapGesture {
                                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                                    showcaseIndex = idx
                                }
                            }
                    }
                }
                .padding(.top, 4)

                // Action Button (Next or Get Started)
                Button {
                    if showcaseIndex < 2 {
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                            showcaseIndex += 1
                        }
                    } else {
                        finishOnboarding()
                    }
                } label: {
                    HStack(spacing: 8) {
                        if isSaving {
                            ProgressView()
                                .tint(.white)
                        } else {
                            Text(showcaseIndex == 2 ? localization.text(L10nKey.getStartedButton) : localization.text(L10nKey.continueButton))
                                .font(.headline.weight(.semibold))
                                .foregroundStyle(.white)
                            Image(systemName: showcaseIndex == 2 ? "sparkles" : "arrow.right")
                                .font(.headline.weight(.semibold))
                                .foregroundStyle(.white)
                        }
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 54)
                }
                .buttonStyle(.borderedProminent)
                .tint(Color(uiColor: .systemGreen))
                .foregroundStyle(.white)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .shadow(
                    color: Color(uiColor: .systemGreen).opacity(colorScheme == .dark ? 0.35 : 0.15),
                    radius: 10,
                    x: 0,
                    y: 4
                )
                .animation(.snappy, value: showcaseIndex)
            }
            .padding(.horizontal, 24)
            .padding(.top, 8)
            .padding(.bottom, 16)
        }
    }

    private func finishOnboarding() {
        guard isCloudKitConnected else {
            errorMessage = localization.text(L10nKey.cloudKitRequiredError)
            currentStep = .profileSetup
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        let finalFirstName = trimmedFirstName.isEmpty ? (UserDefaults.standard.string(forKey: "firstName") ?? savedFirstName) : trimmedFirstName
        let finalUsername = username.isEmpty ? (UserDefaults.standard.string(forKey: "username") ?? savedUsername) : username

        guard !finalUsername.isProhibitedUsername,
              !finalUsername.containsDisallowedWhitespace,
              finalUsername.isValidUsernameFormat else {
            isUsernameAvailableState = false
            errorMessage = finalUsername.isProhibitedUsername
                ? localization.text(L10nKey.usernameProhibited)
                : (finalUsername.containsDisallowedWhitespace
                    ? localization.text(L10nKey.usernameNoSpaces)
                    : localization.text(L10nKey.usernameInvalidChars))
            currentStep = .profileSetup
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }

        isSaving = true
        UIImpactFeedbackGenerator(style: .heavy).impactOccurred()

        savedFirstName = finalFirstName
        savedUsername = finalUsername
        UserDefaults.standard.set(finalFirstName, forKey: "firstName")
        UserDefaults.standard.set(finalUsername, forKey: "username")
        UserDefaults.standard.set(true, forKey: "didFinishOnboarding")
        UserDefaults.standard.synchronize()
        didFinishOnboarding = true

        // Aplică bonus referral dacă utilizatorul a introdus cod de prieten (+5 pct)
        let trimmedRef = referralCode.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if !trimmedRef.isEmpty {
            let currentPts = LocalStore.loadPoints()
            LocalStore.savePoints(currentPts + 5)
            print("🎁 Bonus recomandare acordat noului utilizator: +5 pct")
        }

        // Înregistrează și semnează identitatea pe dispozitiv și iCloud
        Task {
            await CloudKitService.shared.registerUserIdentity(
                username: finalUsername,
                displayName: finalFirstName,
                referredBy: trimmedRef.isEmpty ? nil : trimmedRef
            )
            if !trimmedRef.isEmpty {
                await CloudKitService.shared.recordReferralReward(from: finalUsername, to: trimmedRef)
            }
        }


        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
            isSaving = false
            onComplete?()
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }

    // MARK: - Language Toolbar Menu

    private var languageMenu: some View {
        Menu {
            ForEach(AppLanguage.allCases) { lang in
                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    withAnimation(.snappy) {
                        localization.language = lang
                    }
                } label: {
                    HStack {
                        Text("\(lang.flag) \(lang.displayName)")
                        if localization.language == lang {
                            Image(systemName: "checkmark")
                        }
                    }
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(localization.language.flag)
                Text(localization.language.rawValue.uppercased())
                    .font(.footnote.weight(.semibold))
                Image(systemName: "chevron.down")
                    .font(.caption2.weight(.bold))
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background(Color(uiColor: .secondarySystemGroupedBackground), in: Capsule())
            .overlay(Capsule().strokeBorder(Color(uiColor: .separator).opacity(0.4), lineWidth: 0.5))
            .foregroundStyle(Color(uiColor: .label))
        }
    }
}

// MARK: - Showcase Card Container

struct ShowcaseCardView<Content: View>: View {
    let index: Int
    let tag: String
    let title: String
    let description: String
    let accentColor: Color
    @ViewBuilder let animationContent: () -> Content

    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        VStack(spacing: 16) {
            // Interactive Animation Box (clean Apple HIG style without background glow)
            ZStack {
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
                    .overlay(
                        RoundedRectangle(cornerRadius: 24, style: .continuous)
                            .strokeBorder(Color(uiColor: .separator).opacity(0.3), lineWidth: 0.5)
                    )

                animationContent()
            }
            .frame(maxWidth: .infinity)
            .frame(height: 250)
            .padding(.horizontal, 24)

            // Text Description Box (Clean hierarchy without colored tag badge)
            VStack(spacing: 8) {
                Text(title)
                    .font(.title2.weight(.bold))
                    .foregroundStyle(Color(uiColor: .label))
                    .multilineTextAlignment(.center)

                Text(description)
                    .font(.subheadline)
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                    .multilineTextAlignment(.center)
                    .lineSpacing(2)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 20)
            }
            .padding(.horizontal, 16)

            Spacer(minLength: 0)
        }
    }
}

// MARK: - Animation 1: Real-Time Monitoring Animation (Scan Screen Ring)

struct RealtimeMonitoringAnimation: View {
    var localization: LocalizationManager? = nil
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"

    @State private var animatedScore: Double = 0.0
    @State private var isPulsing: Bool = false

    private var isEnglish: Bool {
        if let loc = localization {
            return loc.language == .english
        }
        return storedLanguage == "en"
    }

    private var currentScore: Double { animatedScore }

    var body: some View {
        VStack(spacing: 12) {
            Text("ECO SCORE")
                .font(.caption.weight(.bold))
                .foregroundStyle(.secondary)
                .tracking(0.8)

            ZStack {
                // Background Track
                Circle()
                    .stroke(Color(uiColor: .tertiarySystemFill), lineWidth: 12)

                // Animated Active Score Trim Arc (exact style from ContentView.swift: score 0...10)
                Circle()
                    .trim(from: 0, to: CGFloat(currentScore / 10.0))
                    .stroke(
                        Eco.Palette.forScore(currentScore),
                        style: StrokeStyle(lineWidth: 12, lineCap: .round)
                    )
                    .rotationEffect(.degrees(-90))
                    .shadow(color: Eco.Palette.forScore(currentScore).opacity(isPulsing ? 0.45 : 0.15), radius: isPulsing ? 10 : 4)

                // Inner Score Counter & "9.4 din 10" / "9.4 out of 10" Label
                VStack(spacing: 1) {
                    Text(String(format: "%.1f", currentScore))
                        .font(.system(size: 38, weight: .bold, design: .rounded))
                        .foregroundStyle(Color(uiColor: .label))
                        .monospacedDigit()
                        .contentTransition(.numericText(value: currentScore))

                    Text(isEnglish ? "out of 10" : "din 10")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                }
            }
            .frame(width: 140, height: 140)

            // Realtime Score Label
            Text(isEnglish ? "Real-time score" : "Scor în timp real")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color(uiColor: .secondaryLabel))
        }
        .padding(.vertical, 4)
        .onAppear {
            withAnimation(.spring(response: 1.1, dampingFraction: 0.72)) {
                animatedScore = 9.4
            }
            withAnimation(.easeInOut(duration: 1.5).repeatForever(autoreverses: true)) {
                isPulsing = true
            }
        }
    }
}

// MARK: - Animation 2: Apple Native Camera & Waste Detection Showcase

struct AIScanningAnimation: View {
    var localization: LocalizationManager? = nil
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"

    @State private var isTargetFocused: Bool = false
    @State private var shutterTriggered: Bool = false
    @State private var showResultCard: Bool = false

    private var isEnglish: Bool {
        if let loc = localization {
            return loc.language == .english
        }
        return storedLanguage == "en"
    }

    var body: some View {
        ZStack {
            // Dark Camera Viewport
            Color.black
                .opacity(0.92)

            // Camera Grid Lines (Apple Camera 3x3 rule of thirds)
            VStack {
                Spacer()
                Divider().background(Color.white.opacity(0.12))
                Spacer()
                Divider().background(Color.white.opacity(0.12))
                Spacer()
            }
            HStack {
                Spacer()
                Divider().background(Color.white.opacity(0.12))
                Spacer()
                Divider().background(Color.white.opacity(0.12))
                Spacer()
            }

            // Target Object (Clean SF Symbol in Native Circular Plate)
            VStack(spacing: 8) {
                ZStack {
                    // Object Base Plate
                    Circle()
                        .fill(Color(uiColor: .tertiarySystemFill))
                        .frame(width: 84, height: 84)

                    Image(systemName: "trash.circle.fill")
                        .font(.system(size: 48, weight: .medium))
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(isTargetFocused ? Color.green : Color.white.opacity(0.85))

                    // Apple Vision Detection Yellow Bounding Box
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(Color.yellow, lineWidth: 2)
                        .frame(width: 96, height: 96)
                        .scaleEffect(isTargetFocused ? 1.0 : 1.15)
                        .opacity(isTargetFocused ? 1.0 : 0.0)

                    // Yellow Corner Pins (iOS Camera Focus)
                    if isTargetFocused {
                        VStack {
                            HStack {
                                Circle().fill(Color.yellow).frame(width: 4, height: 4)
                                Spacer()
                                Circle().fill(Color.yellow).frame(width: 4, height: 4)
                            }
                            Spacer()
                            HStack {
                                Circle().fill(Color.yellow).frame(width: 4, height: 4)
                                Spacer()
                                Circle().fill(Color.yellow).frame(width: 4, height: 4)
                            }
                        }
                        .frame(width: 104, height: 104)
                    }
                }

                // Apple Live Text / Vision Yellow Capsule Tag
                if isTargetFocused {
                    HStack(spacing: 5) {
                        Image(systemName: "arrow.3.trianglepath")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(.black)

                        Text(isEnglish ? "Recyclable Waste" : "Deșeu Reciclabil")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.black)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(Color.yellow, in: Capsule())
                    .shadow(color: Color.yellow.opacity(0.4), radius: 6, y: 2)
                    .transition(.scale.combined(with: .opacity))
                }
            }
            .offset(y: -14)

            // Camera Top Controls (Apple Native Camera HUD)
            VStack {
                HStack(spacing: 12) {
                    Image(systemName: "bolt.badge.automatic.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.yellow)

                    Spacer()

                    HStack(spacing: 8) {
                        Text("1x")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.yellow)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color.white.opacity(0.15), in: Capsule())

                        Text(".RAW")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.white.opacity(0.8))
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 14)

                Spacer()

                // Bottom Apple Result Pill: Auto Logged onto Map (max 10 points)
                if showResultCard {
                    HStack(spacing: 8) {
                        Image(systemName: "mappin.circle.fill")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(Color.green)

                        Text(isEnglish ? "Added to map" : "Adăugat pe hartă")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)

                        Spacer()

                        Text(isEnglish ? "+10 Pts" : "+10 Pct")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(Color.green)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Color.green.opacity(0.18), in: Capsule())
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(Color.white.opacity(0.18), lineWidth: 0.5)
                    )
                    .shadow(color: Color.black.opacity(0.35), radius: 8, y: 3)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }

            // Flash effect on shutter
            if shutterTriggered {
                Color.white.opacity(0.25)
                    .transition(.opacity)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .onAppear {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.75).delay(0.2)) {
                isTargetFocused = true
            }
            withAnimation(.easeInOut(duration: 0.15).delay(0.55)) {
                shutterTriggered = true
            }
            withAnimation(.easeInOut(duration: 0.2).delay(0.7)) {
                shutterTriggered = false
            }
            withAnimation(.spring(response: 0.45, dampingFraction: 0.8).delay(0.75)) {
                showResultCard = true
            }
        }
    }
}

// MARK: - Animation 3: Map & Community Animation (Real In-App Map Mockup, max 10 points)

struct MapCommunityAnimation: View {
    var localization: LocalizationManager? = nil
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"

    @State private var pinPulse: Bool = false
    @State private var showCallout: Bool = false

    private var isEnglish: Bool {
        if let loc = localization {
            return loc.language == .english
        }
        return storedLanguage == "en"
    }

    // Center Coordinate for Preview (Bucharest park/city sample)
    private let centerLocation = CLLocationCoordinate2D(latitude: 44.4396, longitude: 26.0963)
    private let pin1Coord = CLLocationCoordinate2D(latitude: 44.4440, longitude: 26.0920)
    private let pin2Coord = CLLocationCoordinate2D(latitude: 44.4360, longitude: 26.0990)
    private let pin3Coord = CLLocationCoordinate2D(latitude: 44.4410, longitude: 26.1040)

    var body: some View {
        ZStack {
            // Real Native Map Preview
            Map(
                position: .constant(
                    .region(
                        MKCoordinateRegion(
                            center: centerLocation,
                            span: MKCoordinateSpan(latitudeDelta: 0.024, longitudeDelta: 0.024)
                        )
                    )
                ),
                interactionModes: []
            ) {
                // Dispersion Halos (10 points max scale: 2 = curat, 6 = moderat, 10 = ridicat)
                MapCircle(center: pin1Coord, radius: 180)
                    .foregroundStyle(Eco.Palette.forPollution(2).opacity(0.22))
                    .mapOverlayLevel(level: .aboveRoads)

                MapCircle(center: pin2Coord, radius: 180)
                    .foregroundStyle(Eco.Palette.forPollution(6).opacity(0.22))
                    .mapOverlayLevel(level: .aboveRoads)

                MapCircle(center: pin3Coord, radius: 180)
                    .foregroundStyle(Eco.Palette.forPollution(10).opacity(0.22))
                    .mapOverlayLevel(level: .aboveRoads)

                // Waste Pins (max 10 points)
                Annotation("", coordinate: pin1Coord, anchor: .bottom) {
                    WastePin(score: 2, isSelected: false)
                }

                Annotation("", coordinate: pin2Coord, anchor: .bottom) {
                    WastePin(score: 6, isSelected: true)
                }

                Annotation("", coordinate: pin3Coord, anchor: .bottom) {
                    WastePin(score: 10, isSelected: false)
                }
            }
            .mapStyle(.standard(emphasis: .muted))
            .mapControlVisibility(.hidden)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))

            // Floating Native Legend (1-10 points scale)
            VStack {
                HStack {
                    HStack(spacing: 10) {
                        HStack(spacing: 4) {
                            Circle().fill(Color.green).frame(width: 6, height: 6)
                            Text(isEnglish ? "Clean (1-3)" : "Curat (1-3)").font(.system(size: 10, weight: .semibold)).foregroundStyle(.white)
                        }
                        HStack(spacing: 4) {
                            Circle().fill(Color.yellow).frame(width: 6, height: 6)
                            Text(isEnglish ? "Moderate (4-7)" : "Moderat (4-7)").font(.system(size: 10, weight: .semibold)).foregroundStyle(.white)
                        }
                        HStack(spacing: 4) {
                            Circle().fill(Color.red).frame(width: 6, height: 6)
                            Text(isEnglish ? "High (8-10)" : "Ridicat (8-10)").font(.system(size: 10, weight: .semibold)).foregroundStyle(.white)
                        }
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(Color.black.opacity(0.65), in: Capsule())
                    .overlay(Capsule().strokeBorder(Color.white.opacity(0.2), lineWidth: 0.5))

                    Spacer()

                    Image(systemName: "location.fill")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(.green)
                        .frame(width: 28, height: 28)
                        .background(Color.black.opacity(0.65), in: Circle())
                        .overlay(Circle().strokeBorder(Color.white.opacity(0.2), lineWidth: 0.5))
                }
                .padding(.horizontal, 12)
                .padding(.top, 10)

                Spacer()

                // Floating Database Security & Reports Badge (max 10 points)
                if showCallout {
                    HStack(spacing: 8) {
                        Image(systemName: "checkmark.shield.fill")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Color.green)

                        VStack(alignment: .leading, spacing: 1) {
                            Text(isEnglish ? "Centralized reports" : "Rapoarte centralizate")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(.white)
                            Text(isEnglish ? "Live updates" : "Actualizări live")
                                .font(.system(size: 9, weight: .medium))
                                .foregroundStyle(.white.opacity(0.75))
                        }

                        Spacer(minLength: 0)

                        Text(isEnglish ? "+10 Pts" : "+10 Pct")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(.yellow)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 3)
                            .background(Color.black.opacity(0.5), in: Capsule())
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .fill(Color.black.opacity(0.80))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .strokeBorder(Color.white.opacity(0.2), lineWidth: 0.5)
                            )
                    )
                    .shadow(color: Color.black.opacity(0.4), radius: 8, y: 3)
                    .padding(.horizontal, 12)
                    .padding(.bottom, 10)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.6, dampingFraction: 0.75).delay(0.35)) {
                showCallout = true
            }
        }
    }
}

#Preview {
    OnboardingView()
}
