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

    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(AppTheme(rawValue: storedTheme)?.colorScheme)
                .task {
                    // checkAccountStatus is a no-op when isCloudKitEnabled == false
                    await CloudKitService.shared.checkAccountStatus()
                }
                .onReceive(NotificationCenter.default.publisher(for: .ckAccountDidChange)) { _ in
                    guard CloudKitService.shared.isCloudKitEnabled else { return }
                    Task {
                        await CloudKitService.shared.checkAccountStatus()
                    }
                }
        }
    }
}
