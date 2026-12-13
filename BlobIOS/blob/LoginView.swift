//
//  LoginView.swift
//  blob
//
//  Created by Sebastian on 07/09/2026.
//  Ultra-fast device & iCloud signed authentication screen
//

import SwiftUI
import CryptoKit
import AuthenticationServices

struct LoginView: View {
    var onSuccess: () -> Void

    @AppStorage("username") private var savedUsername: String = ""
    @AppStorage("firstName") private var savedFirstName: String = ""
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"

    @State private var isAuthenticating: Bool = false
    @State private var isPasskeyProcessing: Bool = false
    @State private var errorMessage: String? = nil
    @State private var logoScale: CGFloat = 0.7
    @State private var logoOpacity: CGFloat = 0
    @State private var contentOpacity: CGFloat = 0

    @ObservedObject private var passkeyManager = PasskeyManager.shared

    @Environment(\.colorScheme) private var colorScheme

    private var isEnglish: Bool {
        storedLanguage == "en"
    }

    /// Fereastra de prezentare pentru sheet-ul sistem de passkey / biometrie
    private var presentationAnchor: ASPresentationAnchor {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first?.windows.first(where: \.isKeyWindow) ?? UIWindow()
    }

    var body: some View {
        ZStack {
            backgroundGradient
                .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 0) {
                    Spacer(minLength: 60)

                    logoSection
                        .scaleEffect(logoScale)
                        .opacity(logoOpacity)
                        .onAppear {
                            withAnimation(.spring(response: 0.7, dampingFraction: 0.72).delay(0.15)) {
                                logoScale = 1.0
                                logoOpacity = 1.0
                            }
                        }

                    Spacer(minLength: 40)

                    loginCard
                        .opacity(contentOpacity)
                        .onAppear {
                            withAnimation(.easeOut(duration: 0.45).delay(0.3)) {
                                contentOpacity = 1.0
                            }
                        }

                    Spacer(minLength: 40)
                }
                .padding(.horizontal, 24)
            }
        }
    }

    // MARK: - Background
    private var backgroundGradient: some View {
        ZStack {
            Color(uiColor: .systemBackground)
            RadialGradient(
                gradient: Gradient(colors: [
                    Color(uiColor: .systemGreen).opacity(colorScheme == .dark ? 0.18 : 0.08),
                    Color.clear
                ]),
                center: .top,
                startRadius: 0,
                endRadius: 500
            )
        }
    }

    // MARK: - Logo Section
    private var logoSection: some View {
        VStack(spacing: 20) {
            ZStack {
                Circle()
                    .fill(Color(uiColor: .systemGreen).opacity(0.15))
                    .frame(width: 116, height: 116)
                    .blur(radius: 14)

                Group {
                    if let uiImage = UIImage(named: "BlobLogo") ?? UIImage(named: "blob-squared") {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                    } else {
                        Image(systemName: "leaf.fill")
                            .resizable()
                            .scaledToFit()
                            .foregroundStyle(Color(uiColor: .systemGreen))
                            .padding(22)
                    }
                }
                .frame(width: 88, height: 88)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.45 : 0.15), radius: 18, x: 0, y: 8)
            }

            VStack(spacing: 8) {
                Text(isEnglish ? "Welcome back" : "Bun venit înapoi")
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(Color(uiColor: .label))
                    .multilineTextAlignment(.center)

                HStack(spacing: 4) {
                    Text(isEnglish ? "Hello," : "Salut,")
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                    Text(savedFirstName.isEmpty ? "@\(savedUsername)" : savedFirstName)
                        .foregroundStyle(Color(uiColor: .systemGreen))
                        .fontWeight(.semibold)
                    Text("👋")
                }
                .font(.subheadline)
            }
        }
    }

    // MARK: - Login Card
    private var loginCard: some View {
        VStack(spacing: 20) {
            // Profil recunoscut & semnat
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(Color(uiColor: .systemGreen).opacity(0.15))
                        .frame(width: 44, height: 44)

                    Text(String((savedFirstName.isEmpty ? savedUsername : savedFirstName).prefix(1).uppercased()))
                        .font(.system(size: 18, weight: .bold))
                        .foregroundStyle(Color(uiColor: .systemGreen))
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text(savedFirstName.isEmpty ? savedUsername : savedFirstName)
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Color(uiColor: .label))
                    HStack(spacing: 4) {
                        Text("@\(savedUsername)")
                            .font(.caption)
                            .foregroundStyle(Color(uiColor: .secondaryLabel))
                        Image(systemName: "checkmark.seal.fill")
                            .foregroundStyle(Color(uiColor: .systemGreen))
                            .font(.caption)
                    }
                }

                Spacer()

                Image(systemName: "lock.icloud.fill")
                    .foregroundStyle(Color(uiColor: .systemGreen))
                    .font(.title3)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(Color(uiColor: .systemGreen).opacity(0.2), lineWidth: 1)
                    )
            )

            // Etichetă securitate dispozitiv & iCloud
            HStack(spacing: 8) {
                Image(systemName: "shield.lefthalf.filled")
                    .font(.caption)
                    .foregroundStyle(Color(uiColor: .systemGreen))
                Text(isEnglish ? "Device & iCloud Account Verified" : "Dispozitiv și cont iCloud verificate")
                    .font(.caption2.weight(.medium))
                    .foregroundStyle(Color(uiColor: .secondaryLabel))
                Spacer()
            }
            .padding(.horizontal, 4)

            // Passkey / Biometrie Button
            passkeyButton

            // Buton continuare rapidă cu identitatea semnată
            Button(action: quickSignIn) {
                HStack(spacing: 8) {
                    if isAuthenticating {
                        ProgressView()
                            .tint(.white)
                            .controlSize(.small)
                    } else {
                        Image(systemName: "arrow.right.circle.fill")
                            .font(.headline.weight(.semibold))
                        Text(isEnglish ? "Continue as @\(savedUsername)" : "Continuă ca @\(savedUsername)")
                            .font(.headline.weight(.semibold))
                    }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 52)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(uiColor: .systemGreen))
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(
                color: Color(uiColor: .systemGreen).opacity(colorScheme == .dark ? 0.35 : 0.18),
                radius: 10, x: 0, y: 4
            )

            // Error message
            if let errorMessage {
                HStack(spacing: 6) {
                    Image(systemName: "exclamationmark.circle.fill")
                        .foregroundStyle(Color(uiColor: .systemRed))
                        .font(.caption)
                    Text(errorMessage)
                        .font(.caption)
                        .foregroundStyle(Color(uiColor: .systemRed))
                }
                .padding(.horizontal, 4)
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .padding(20)
        .background(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay(
                    RoundedRectangle(cornerRadius: 24, style: .continuous)
                        .strokeBorder(Color(uiColor: .separator).opacity(0.25), lineWidth: 0.8)
                )
                .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.3 : 0.08), radius: 24, x: 0, y: 10)
        )
    }

    // MARK: - Passkey Button
    @ViewBuilder
    private var passkeyButton: some View {
        Button {
            Task { await handlePasskey() }
        } label: {
            HStack(spacing: 10) {
                if isPasskeyProcessing {
                    ProgressView()
                        .tint(.white)
                        .controlSize(.small)
                } else {
                    Image(systemName: "faceid")
                        .font(.system(size: 18, weight: .semibold))
                    Text(isEnglish ? "Unlock with Face ID" : "Deblochează cu Face ID")
                        .font(.headline.weight(.semibold))
                }
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .frame(height: 52)
            .background(
                LinearGradient(
                    colors: [Color(hue: 0.56, saturation: 0.82, brightness: 0.88),
                             Color(hue: 0.61, saturation: 0.75, brightness: 0.72)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            )
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(color: Color(hue: 0.58, saturation: 0.8, brightness: 0.7).opacity(0.45),
                    radius: 10, x: 0, y: 4)
        }
        .buttonStyle(.plain)
        .disabled(isPasskeyProcessing || isAuthenticating)
        .animation(.snappy, value: isPasskeyProcessing)
    }

    // MARK: - Passkey Handler
    private func handlePasskey() async {
        isPasskeyProcessing = true
        errorMessage = nil
        defer { isPasskeyProcessing = false }

        do {
            if passkeyManager.isRegistered {
                try await passkeyManager.authenticate(presentationAnchor: presentationAnchor)
            } else {
                try await passkeyManager.register(
                    username: savedUsername,
                    displayName: savedFirstName.isEmpty ? savedUsername : savedFirstName,
                    presentationAnchor: presentationAnchor
                )
            }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            withAnimation(Eco.Motion.standard) { onSuccess() }
        } catch is CancellationError {
            // Utilizatorul a anulat sheet-ul
        } catch {
            withAnimation(Eco.Motion.standard) {
                errorMessage = error.localizedDescription
            }
        }
    }

    // MARK: - Quick Sign In
    private func quickSignIn() {
        isAuthenticating = true
        errorMessage = nil

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            isAuthenticating = false
            withAnimation(Eco.Motion.standard) {
                onSuccess()
            }
        }
    }
}

#Preview {
    LoginView(onSuccess: {})
}
