import SwiftUI
import AVFoundation

@main
struct RuinedFPVApp: App {
    init() {
        // .playback ignores the hardware ringer/silent switch so game audio always plays.
        // .mixWithOthers keeps the player's own music running if they want it.
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            NSLog("RuinedFPV: audio session setup failed: \(error.localizedDescription)")
        }
    }

    var body: some Scene {
        WindowGroup {
            GameWebView()
                .ignoresSafeArea()
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
                .background(Color(red: 0.043, green: 0.051, blue: 0.071))
        }
    }
}
