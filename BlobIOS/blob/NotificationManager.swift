//
//  NotificationManager.swift
//  blob
//
//  Created by Sebastian on 10.07.2026.
//

import Foundation
import UserNotifications
import Combine

@MainActor
final class NotificationManager: ObservableObject {
    static let shared = NotificationManager()

    @Published private(set) var isAuthorized: Bool = false

    private init() {
        Task {
            await checkAuthorization()
        }
    }

    func checkAuthorization() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        self.isAuthorized = (settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional)
    }

    func requestAuthorization() async -> Bool {
        do {
            let granted = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])
            self.isAuthorized = granted
            if granted {
                scheduleWeeklyDigest()
            }
            return granted
        } catch {
            print("⚠️ Notification authorization error: \(error.localizedDescription)")
            self.isAuthorized = false
            return false
        }
    }

    func scheduleWeeklyDigest() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ["blob.weeklyDigest"])

        let content = UNMutableNotificationContent()
        content.title = "Rezumatul tău ecologic Blob 🌱"
        content.body = "Descoperă impactul scanărilor tale din această săptămână și noul tău scor ecologic."
        content.sound = .default

        // Programează duminica la ora 18:00
        var dateComponents = DateComponents()
        dateComponents.weekday = 1 // Duminică
        dateComponents.hour = 18
        dateComponents.minute = 0

        let trigger = UNCalendarNotificationTrigger(dateMatching: dateComponents, repeats: true)
        let request = UNNotificationRequest(identifier: "blob.weeklyDigest", content: content, trigger: trigger)

        center.add(request) { error in
            if let error = error {
                print("⚠️ Failed to schedule weekly digest: \(error.localizedDescription)")
            } else {
                print("✅ Weekly digest notification scheduled successfully.")
            }
        }
    }

    func cancelWeeklyDigest() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["blob.weeklyDigest"])
    }

    func sendScanSuccessNotification(zoneName: String, points: Int) {
        guard isAuthorized else { return }
        let content = UNMutableNotificationContent()
        content.title = "Scanare salvată cu succes!"
        content.body = "\(zoneName) a fost adăugată pe hartă. Ai primit +\(points) puncte!"
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request)
    }

    func sendFriendRequestNotification(fromUser: String) {
        guard isAuthorized else { return }
        let content = UNMutableNotificationContent()
        content.title = "Cerere de prietenie nouă! 🤝"
        content.body = "@\(fromUser) ți-a trimis o cerere de prietenie pe Blob."
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.1, repeats: false)
        let request = UNNotificationRequest(
            identifier: "friend_request_\(fromUser)_\(UUID().uuidString)",
            content: content,
            trigger: trigger
        )
        UNUserNotificationCenter.current().add(request) { error in
            if let error = error {
                print("⚠️ Eroare trimitere notificare cerere de prietenie: \(error.localizedDescription)")
            } else {
                print("✅ Notificare cerere de prietenie trimisă pentru @\(fromUser)")
            }
        }
    }
}
