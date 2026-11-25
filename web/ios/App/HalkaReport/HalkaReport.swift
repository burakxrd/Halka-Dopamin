import DeviceActivity
import SwiftUI

// Device Activity Report uzantisi: Ekran Suresi verisini yalnizca burada okuyabiliriz.
// Apple bu uzantinin ag erisimini ve uygulamayla veri paylasimini engeller; veri telefonda kalir.
@main
struct HalkaReport: DeviceActivityReportExtension {
    var body: some DeviceActivityReportScene {
        TodayReport { TodayView(summary: $0) }
    }
}

struct AppUsage: Identifiable {
    let id: String
    let name: String
    let duration: TimeInterval
}

struct TodaySummary {
    let total: TimeInterval
    let apps: [AppUsage]
}

struct TodayReport: DeviceActivityReportScene {
    let context: DeviceActivityReport.Context = .today
    let content: (TodaySummary) -> TodayView

    func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> TodaySummary {
        var total: TimeInterval = 0
        var byApp: [String: AppUsage] = [:]
        for await device in data {
            for await segment in device.activitySegments {
                total += segment.totalActivityDuration
                for await category in segment.categories {
                    for await app in category.applications {
                        let id = app.application.bundleIdentifier ?? app.application.localizedDisplayName ?? "?"
                        let name = app.application.localizedDisplayName ?? id
                        let prev = byApp[id]?.duration ?? 0
                        byApp[id] = AppUsage(id: id, name: name, duration: prev + app.totalActivityDuration)
                    }
                }
            }
        }
        let apps = byApp.values.filter { $0.duration >= 60 }.sorted { $0.duration > $1.duration }
        return TodaySummary(total: total, apps: Array(apps.prefix(10)))
    }
}

struct TodayView: View {
    let summary: TodaySummary

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Bugünkü ekran süren").font(.subheadline).foregroundStyle(.secondary)
                    Text(format(summary.total)).font(.system(size: 40, weight: .bold, design: .rounded))
                }
                .padding(.vertical, 6)
            }
            if !summary.apps.isEmpty {
                Section("EN ÇOK KULLANILANLAR") {
                    ForEach(summary.apps) { app in
                        HStack {
                            Text(app.name)
                            Spacer()
                            Text(format(app.duration)).foregroundStyle(.secondary).monospacedDigit()
                        }
                    }
                }
            }
        }
    }

    private func format(_ t: TimeInterval) -> String {
        let m = Int(t) / 60
        return m >= 60 ? "\(m / 60) sa \(m % 60) dk" : "\(m) dk"
    }
}
