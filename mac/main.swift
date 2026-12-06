// Radar for Mac: a native window around the same engine the Windows version uses.
// It starts Contents/MacOS/radar-engine, shows its page, and stops it on quit.
import Cocoa
import WebKit

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    let engine = Process()
    var home: URL?

    func applicationDidFinishLaunching(_ n: Notification) {
        makeMenu()
        let conf = WKWebViewConfiguration()
        web = WKWebView(frame: .zero, configuration: conf)
        web.uiDelegate = self
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Radar"
        window.contentView = web
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("Radar")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        startEngine()
    }

    func startEngine() {
        let out = Pipe()
        engine.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/radar-engine")
        engine.arguments = ["--no-open", "--managed"] + CommandLine.arguments.dropFirst().filter { !$0.hasPrefix("-psn") }
        engine.standardOutput = out
        var seen = ""
        out.fileHandleForReading.readabilityHandler = { [weak self] h in
            let data = h.availableData
            if data.isEmpty { h.readabilityHandler = nil; return }
            guard self?.home == nil, let text = String(data: data, encoding: .utf8) else { return }
            seen += text
            if let r = seen.range(of: #"http://127\.0\.0\.1:\d+/(\?t=[0-9a-f]{48})?(?=\s)"#, options: .regularExpression), let url = URL(string: String(seen[r])) {
                DispatchQueue.main.async { self?.home = url; self?.web.load(URLRequest(url: url)) }
            }
        }
        do { try engine.run() } catch {
            let a = NSAlert(error: error); a.runModal(); NSApp.terminate(nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ n: Notification) { if engine.isRunning { engine.terminate() } }

    // macOS may stop the page to free memory: without this the window stays blank.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    // Anything that asks for a new window (a CV, a letter) opens in the normal browser.
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { NSWorkspace.shared.open(outside(u)) }
        return nil
    }
    /// Radar's own address opened in the normal browser carries the key, so that browser may read it too.
    func outside(_ u: URL) -> URL {
        guard u.host == "127.0.0.1", let h = home?.absoluteString, h.contains("?t="),
              let c = URLComponents(url: u, resolvingAgainstBaseURL: false) else { return u }
        let next = c.percentEncodedPath + (c.percentEncodedQuery.map { "?" + $0 } ?? "")
        return URL(string: h + "&next=" + (next.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")) ?? u
    }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if a.shouldPerformDownload || (u.host != "127.0.0.1" && u.scheme != "about") { NSWorkspace.shared.open(outside(u)); return decisionHandler(.cancel) }
        decisionHandler(.allow)
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel(); o.canChooseFiles = true; o.allowsMultipleSelection = p.allowsMultipleSelection
        done(o.runModal() == .OK ? o.urls : nil)
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        done(a.runModal() == .alertFirstButtonReturn)
    }

    // Without an Edit menu, copy and paste do not work in a Mac window.
    func makeMenu() {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [(String, Selector, String)]) {
            let top = NSMenuItem(), m = NSMenu(title: title)
            for (t, s, k) in items { m.addItem(NSMenuItem(title: t, action: s, keyEquivalent: k)) }
            top.submenu = m; bar.addItem(top)
        }
        menu("Radar", [("Hide Radar", #selector(NSApplication.hide(_:)), "h"), ("Quit Radar", #selector(NSApplication.terminate(_:)), "q")])
        menu("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        menu("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Close", #selector(NSWindow.performClose(_:)), "w"), ("Reload", #selector(WKWebView.reload(_:)), "r")])
        NSApp.mainMenu = bar
    }
}

/// `Radar --pdf page.html out.pdf`: prints a page to a PDF without showing anything.
final class Printer: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    let src: URL, out: URL
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 794, height: 1123))
    var window: NSWindow!
    init(_ src: String, _ out: String) { self.src = URL(fileURLWithPath: src); self.out = URL(fileURLWithPath: out) }
    func applicationDidFinishLaunching(_ n: Notification) {
        window = NSWindow(contentRect: web.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.contentView = web
        web.navigationDelegate = self
        web.loadFileURL(src, allowingReadAccessTo: src.deletingLastPathComponent())
        DispatchQueue.main.asyncAfter(deadline: .now() + 50) { exit(2) }
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        let info = NSPrintInfo()
        info.paperSize = NSSize(width: 595.28, height: 841.89)
        info.topMargin = 40; info.bottomMargin = 40; info.leftMargin = 42; info.rightMargin = 42
        info.isHorizontallyCentered = false; info.isVerticallyCentered = false
        info.jobDisposition = .save
        info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = out
        let op = web.printOperation(with: info)
        op.showsPrintPanel = false; op.showsProgressPanel = false
        op.view?.frame = web.bounds
        op.runModal(for: window, delegate: self, didRun: #selector(done(_:success:context:)), contextInfo: nil)
    }
    @objc func done(_ op: NSPrintOperation, success: Bool, context: UnsafeMutableRawPointer?) { exit(success ? 0 : 1) }
}

let app = NSApplication.shared
let args = CommandLine.arguments
if args.count == 4, args[1] == "--pdf" {
    let printer = Printer(args[2], args[3])
    app.delegate = printer
    app.setActivationPolicy(.accessory)
    app.run()
}
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
