import Capacitor
import DeviceActivity
import FamilyControls
import SwiftUI
import UIKit

// Ekran Suresi (iPhone): Apple'in Screen Time API'si (FamilyControls + DeviceActivity).
// Apple ham sureleri uygulamaya vermez; sureler yalnizca HalkaReport uzantisinin
// cizdigi rapor gorunumunde gosterilebilir. Bu yuzden iOS'ta today() yok, showReport() var.
@objc(ScreenTimePlugin)
public class ScreenTimePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenTimePlugin"
    public let jsName = "ScreenTime"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showReport", returnType: CAPPluginReturnPromise),
    ]

    @objc func status(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { return call.resolve(["granted": false, "supported": false]) }
        call.resolve(["granted": AuthorizationCenter.shared.authorizationStatus == .approved, "supported": true])
    }

    // Apple'in kendi izin penceresini acar (Face ID / sifre ister)
    @objc func connect(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { return call.resolve(["granted": false, "supported": false]) }
        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                // Kullanici reddetti ya da cihaz desteklemiyor: granted false doner
            }
            call.resolve(["granted": AuthorizationCenter.shared.authorizationStatus == .approved, "supported": true])
        }
    }

    // Bugunun raporunu sayfa (sheet) olarak acar
    @objc func showReport(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { return call.reject("iOS 16 veya üstü gerekli.", "UNSUPPORTED") }
        DispatchQueue.main.async {
            let host = UIHostingController(rootView: ScreenTimeReportView())
            self.bridge?.viewController?.present(host, animated: true)
            call.resolve()
        }
    }
}

// Uygulamadaki sheet: icerigini HalkaReport uzantisi cizer
@available(iOS 16.0, *)
struct ScreenTimeReportView: View {
    @Environment(\.dismiss) private var dismiss

    private var filter: DeviceActivityFilter {
        let day = Calendar.current.dateInterval(of: .day, for: .now)!
        return DeviceActivityFilter(segment: .daily(during: day), users: .all, devices: .init([.iPhone]))
    }

    var body: some View {
        NavigationStack {
            DeviceActivityReport(.today, filter: filter)
                .navigationTitle("Ekran Süresi")
                .toolbar { Button("Kapat") { dismiss() } }
        }
    }
}
