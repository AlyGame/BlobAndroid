import UIKit
import CloudKit
import Foundation
import UserNotifications

extension Notification.Name {
    static let ckAccountDidChange = Notification.Name("ckAccountDidChange")
    static let didReceiveFriendRequestPush = Notification.Name("didReceiveFriendRequestPush")
}

final class CKAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey : Any]? = nil) -> Bool {
        
        UNUserNotificationCenter.current().delegate = self
        UIApplication.shared.registerForRemoteNotifications()
        
        NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { _ in
            NotificationCenter.default.post(name: .ckAccountDidChange, object: nil)
        }

        NotificationCenter.default.addObserver(
            forName: NSNotification.Name.CKAccountChanged,
            object: nil,
            queue: .main
        ) { _ in
            NotificationCenter.default.post(name: .ckAccountDidChange, object: nil)
        }
        
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        // Arată banner și sunet chiar și când aplicația este în prim-plan
        completionHandler([.banner, .badge, .sound])
    }
    
    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let tokenString = deviceToken.map { String(format: "%02x", $0) }.joined()
        print("Successfully registered for remote notifications with token: \(tokenString)")
    }
    
    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: Error) {
        print("Failed to register for remote notifications: \(error)")
    }
    
    func application(_ application: UIApplication,
                     didReceiveRemoteNotification userInfo: [AnyHashable : Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        // Handle CloudKit remote pushes
        if let ckNotification = CKNotification(fromRemoteNotificationDictionary: userInfo) {
            if let queryNotification = ckNotification as? CKQueryNotification {
                let subID = queryNotification.subscriptionID ?? ""
                if subID.starts(with: "friend-requests-") || queryNotification.recordFields?["fromUser"] != nil {
                    let fromUser = queryNotification.recordFields?["fromUser"] as? String
                    Task { @MainActor in
                        NotificationCenter.default.post(
                            name: .didReceiveFriendRequestPush,
                            object: nil,
                            userInfo: ["fromUser": fromUser ?? ""]
                        )
                    }
                    completionHandler(.newData)
                    return
                }
            }

            if CloudKitService.shared.isCloudKitEnabled {
                Task { @MainActor in
                    // Trigger a lightweight refresh of public reports
                    _ = try? await CloudKitService.shared.fetchPublicReports()
                }
                completionHandler(.newData)
                return
            }
        }
        completionHandler(.noData)
    }
}

extension CKAppDelegate {
    func applicationDidBecomeActive(_ application: UIApplication) {
        // CloudKit posts CKAccountChanged; rebroadcast a stable app-level notification
        NotificationCenter.default.post(name: .ckAccountDidChange, object: nil)
    }
}
