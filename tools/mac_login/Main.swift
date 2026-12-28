import AppKit

let loginURL = "dnevnik-router-login://login"

if CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "--check-url" {
    exit(CommandLine.arguments[2] == loginURL ? 0 : 1)
}

final class LoginLauncher: NSObject, NSApplicationDelegate {
    private var handled = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [self] in
            if !handled { launch() }
        }
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        guard !handled else { return }
        guard urls.count == 1, urls[0].absoluteString == loginURL else {
            handled = true
            application.terminate(nil)
            return
        }
        launch()
    }

    private func launch() {
        handled = true
        NSApplication.shared.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "Открыть вход через Госуслуги?"
        alert.informativeText = "Помощник откроет официальный сайт и передаст вход в Дневник.ру на роутер, настроенный на этом Mac."
        alert.addButton(withTitle: "Открыть вход")
        alert.addButton(withTitle: "Отмена")
        if alert.runModal() == .alertFirstButtonReturn,
           let command = Bundle.main.url(forResource: "Login", withExtension: "command"),
           !NSWorkspace.shared.open(command) {
            let error = NSAlert()
            error.messageText = "Помощник не открылся"
            error.informativeText = "Запустите «Войти.command» в папке проекта."
            error.runModal()
        }
        NSApplication.shared.terminate(nil)
    }
}

let app = NSApplication.shared
let launcher = LoginLauncher()
app.delegate = launcher
app.setActivationPolicy(.regular)
app.run()
