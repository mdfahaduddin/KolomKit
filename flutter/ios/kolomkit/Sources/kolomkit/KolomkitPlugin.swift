import Flutter
import UIKit
import WebKit

/// Prints, and says where drafts can be kept. Everything else is in Dart.
public class KolomkitPlugin: NSObject, FlutterPlugin, WKNavigationDelegate {
  private var page: WKWebView?
  private var title = ""
  private var answer: FlutterResult?

  public static func register(with registrar: FlutterPluginRegistrar) {
    let channel = FlutterMethodChannel(name: "kolomkit", binaryMessenger: registrar.messenger())
    registrar.addMethodCallDelegate(KolomkitPlugin(), channel: channel)
  }

  public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    switch call.method {
    case "draftsFolder":
      do {
        result(try draftsFolder())
      } catch {
        result(FlutterError(code: "draftsFolder", message: error.localizedDescription, details: nil))
      }
    case "print":
      print(call.arguments as? [String: Any] ?? [:], result)
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private func draftsFolder() throws -> String {
    let files = FileManager.default
    var folder = try files.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent("kolomkit", isDirectory: true)
    try files.createDirectory(at: folder, withIntermediateDirectories: true)
    // Not in the backup that iOS makes in the cloud.
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
    return folder.path
  }

  private func print(_ arguments: [String: Any], _ result: @escaping FlutterResult) {
    let window = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }.first { $0.isKeyWindow }
    guard let html = arguments["html"] as? String, let title = arguments["title"] as? String, let screen = window?.rootViewController?.view
    else {
      return result(FlutterError(code: "print", message: "There is nothing to print, or no screen to show it on.", details: nil))
    }
    close()
    let settings = WKWebViewConfiguration()
    // The text has no scripts.
    settings.preferences.javaScriptEnabled = false
    settings.websiteDataStore = .nonPersistent()
    // As wide as A4. It has to be on the screen to be drawn, so it is there without being seen.
    let page = WKWebView(frame: CGRect(x: 0, y: 0, width: 595, height: 842), configuration: settings)
    page.alpha = 0
    page.isUserInteractionEnabled = false
    page.navigationDelegate = self
    screen.addSubview(page)
    self.page = page
    self.title = title
    answer = result
    page.loadHTMLString(html, baseURL: (arguments["baseUrl"] as? String).flatMap { URL(string: $0) })
  }

  public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard webView == page, let screen = webView.superview, let result = answer else { return }
    answer = nil
    let info = UIPrintInfo(dictionary: nil)
    info.jobName = title
    info.outputType = .general
    let window = UIPrintInteractionController.shared
    window.printInfo = info
    let text = webView.viewPrintFormatter()
    // 18 mm.
    text.perPageContentInsets = UIEdgeInsets(top: 51, left: 51, bottom: 51, right: 51)
    window.printFormatter = text
    let done: UIPrintInteractionController.CompletionHandler = { [weak self] _, _, _ in
      if self?.page == webView { self?.close() }
    }
    let isShown =
      UIDevice.current.userInterfaceIdiom == .pad
      ? window.present(from: CGRect(x: screen.bounds.midX, y: screen.bounds.midY, width: 1, height: 1), in: screen, animated: true, completionHandler: done)
      : window.present(animated: true, completionHandler: done)
    result(isShown ? nil : FlutterError(code: "print", message: "This device cannot print.", details: nil))
    if !isShown { close() }
  }

  public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    if webView == page { fail(error.localizedDescription) }
  }

  public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    if webView == page { fail(error.localizedDescription) }
  }

  private func fail(_ message: String) {
    answer?(FlutterError(code: "print", message: message, details: nil))
    answer = nil
    close()
  }

  private func close() {
    page?.removeFromSuperview()
    page = nil
    answer?(nil)
    answer = nil
  }
}
