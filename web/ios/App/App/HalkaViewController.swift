import Capacitor

// Uygulama icindeki (npm paketi olmayan) eklentiler burada kaydedilir.
// Main.storyboard'daki gorunum denetleyicisi bu sinifi kullanir.
class HalkaViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenTimePlugin())
    }
}
