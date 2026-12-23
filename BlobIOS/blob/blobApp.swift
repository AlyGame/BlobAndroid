//
//  blobApp.swift
//  blob
//
//  Created by Sebastian on 10.07.2026.
//

import SwiftUI
import UIKit
import CloudKit

@main
struct blobApp: App {
    @UIApplicationDelegateAdaptor(CKAppDelegate.self) var appDelegate
    @AppStorage("appTheme") private var storedTheme: String = AppTheme.system.rawValue
    @StateObject private var cloudKit = CloudKitService.shared
    @Environment(\.scenePhase) private var scenePhase
    @State private var didCheckInitialStatus = false

    private var isCloudKitReady: Bool {
        cloudKit.isCloudKitEnabled && !cloudKit.isLocalOnly && cloudKit.iCloudStatus == .available
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if !didCheckInitialStatus {
                    ZStack {
                        Color(uiColor: .systemGroupedBackground).ignoresSafeArea()
                        ProgressView()
                            .controlSize(.large)
                            .tint(Color(uiColor: .systemGreen))
                    }
                } else if isCloudKitReady {
                    ContentView()
                } else {
                    CloudKitRequiredView(cloudKit: cloudKit)
                }
            }
            .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
            .task {
                await cloudKit.checkAccountStatus()
                didCheckInitialStatus = true
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(8))
                    guard !Task.isCancelled else { break }
                    await cloudKit.checkAccountStatus()
                    didCheckInitialStatus = true
                }
            }
            .onChange(of: scenePhase) { _, newPhase in
                guard newPhase == .active else { return }
                Task {
                    await cloudKit.checkAccountStatus()
                    didCheckInitialStatus = true
                }
            }
            .onReceive(NotificationCenter.default.publisher(for: .ckAccountDidChange)) { _ in
                Task {
                    await cloudKit.checkAccountStatus()
                    didCheckInitialStatus = true
                }
            }
        }
    }
}

private struct CloudKitRequiredView: View {
    @ObservedObject var cloudKit: CloudKitService
    @AppStorage("appLanguage") private var storedLanguage: String = "ro"
    @State private var isRetrying = false

    private var isRomanian: Bool {
        storedLanguage != "en"
    }

    private var statusMessage: String {
        switch cloudKit.iCloudStatus {
        case .restricted:
            return isRomanian
                ? "Accesul la iCloud este restricționat pe acest dispozitiv. Aplicația nu poate funcționa fără CloudKit."
                : "iCloud access is restricted on this device. The app cannot operate without CloudKit."
        case .temporarilyUnavailable:
            return isRomanian
                ? "CloudKit este temporar indisponibil. Verifică conexiunea la internet și reîncearcă."
                : "CloudKit is temporarily unavailable. Check your internet connection and retry."
        default:
            return isRomanian
                ? "Aplicația Blob necesită o conexiune activă la Apple CloudKit (iCloud). Conectează-te din Setări pentru a continua."
                : "Blob requires an active Apple CloudKit (iCloud) connection. Sign in from Settings to continue."
        }
    }

    var body: some View {
        ZStack {
            Color(uiColor: .systemGroupedBackground).ignoresSafeArea()

            VStack(spacing: 24) {
                Spacer()

                ZStack {
                    Circle()
                        .fill(Color(uiColor: .systemRed).opacity(0.12))
                        .frame(width: 88, height: 88)
                    Image(systemName: "icloud.slash.fill")
                        .font(.system(size: 38, weight: .semibold))
                        .foregroundStyle(Color(uiColor: .systemRed))
                }

                VStack(spacing: 10) {
                    Text(isRomanian ? "CloudKit este deconectat" : "CloudKit is disconnected")
                        .font(.title2.weight(.bold))
                        .foregroundStyle(Color(uiColor: .label))
                        .multilineTextAlignment(.center)

                    Text(statusMessage)
                        .font(.subheadline)
                        .foregroundStyle(Color(uiColor: .secondaryLabel))
                        .multilineTextAlignment(.center)
                        .lineSpacing(3)
                        .padding(.horizontal, 24)
                }

                VStack(spacing: 12) {
                    Button {
                        guard !isRetrying else { return }
                        isRetrying = true
                        Task {
                            await cloudKit.checkAccountStatus()
                            isRetrying = false
                        }
                    } label: {
                        HStack(spacing: 8) {
                            if isRetrying {
                                ProgressView()
                                    .tint(.white)
                            } else {
                                Image(systemName: "arrow.clockwise")
                            }
                            Text(isRomanian ? "Reîncearcă conexiunea" : "Retry connection")
                                .font(.headline.weight(.semibold))
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 50)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(uiColor: .systemGreen))
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .disabled(isRetrying)

                    Button {
                        openCloudSettings()
                    } label: {
                        Text(isRomanian ? "Deschide Setări" : "Open Settings")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .frame(height: 46)
                    }
                    .buttonStyle(.bordered)
                    .tint(Color(uiColor: .label))
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .padding(.horizontal, 28)

                Spacer()
            }
            .padding(.vertical, 32)
        }
    }

    private func openCloudSettings() {
        let iCloudURLs = [
            "App-prefs:APPLE_ACCOUNT&path=ICLOUD_SERVICE",
            "App-prefs:APPLE_ACCOUNT",
        ]

        for rawURL in iCloudURLs {
            if let url = URL(string: rawURL),
               UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url)
                return
            }
        }

        if let url = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(url)
        }
    }
}
