import AppIntents
import UIKit

// „Hey Siri, Bus oder laufen?“ öffnet die App und lässt sie sofort rechnen.
struct WegBerechnen: AppIntent {
  static let title: LocalizedStringResource = "Weg berechnen"
  static let description = IntentDescription("Öffnet die App und berechnet sofort, womit du am schnellsten in der Schule oder zu Hause bist.")
  static let openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    // Nach einem Neustart rechnet die App von selbst. Lief sie schon, gibt dieser Verweis den Anstoß.
    if let url = URL(string: "busoderlaufen://start") {
      _ = await UIApplication.shared.open(url)
    }
    return .result()
  }
}

// Jeder Satz muss den Namen der App enthalten. Er darf auch nur aus ihm bestehen.
struct SiriSaetze: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: WegBerechnen(),
      phrases: [
        "\(.applicationName)",
        "Frag \(.applicationName)",
        "Starte \(.applicationName)",
        "Berechne den Weg mit \(.applicationName)",
      ],
      shortTitle: "Weg berechnen",
      systemImageName: "tram.fill"
    )
  }
}
