import DeviceActivity

// Bu dosya hem App hem HalkaReport hedefine eklenir: iki taraf ayni rapor adini kullanmali.
@available(iOS 16.0, *)
extension DeviceActivityReport.Context {
    static let today = Self("Halka Today")
}
