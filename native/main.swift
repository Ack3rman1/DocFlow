import AppKit
import ApplicationServices
import PDFKit
import Security
import Vision
import WebKit

func error(_ s: String) -> NSError {
  NSError(domain: "DocFlow", code: 1, userInfo: [NSLocalizedDescriptionKey: s])
}
typealias Object = [String: Any]
let app = NSApplication.shared
let home = FileManager.default.homeDirectoryForCurrentUser
let storage = home.appendingPathComponent("Library/Application Support/DocFlow")
let resource = Bundle.main.resourceURL!
let worker = DispatchQueue(label: "io.docflow.tasks", qos: .userInitiated)
let searchWorker = DispatchQueue(label: "io.docflow.archiveSearch", qos: .utility)
let testing = CommandLine.arguments.contains("--smoke-test")
func ocr(_ data: Data) throws -> String {
  let req = VNRecognizeTextRequest()
  req.recognitionLanguages = ["zh-Hans", "en-US"]
  req.recognitionLevel = .accurate
  try VNImageRequestHandler(data: data).perform([req])
  let rows = (req.results ?? []).compactMap { o -> (CGFloat, CGFloat, String)? in
    guard let s = o.topCandidates(1).first?.string else { return nil }
    return (o.boundingBox.midY, o.boundingBox.minX, s)
  }
  var lines = [[(CGFloat, CGFloat, String)]]()
  for row in rows.sorted(by: { $0.0 > $1.0 }) {
    if let y = lines.last?.first?.0, abs(row.0 - y) < 0.014 {
      lines[lines.count - 1].append(row)
    } else {
      lines.append([row])
    }
  }
  return lines.map { $0.sorted { $0.1 < $1.1 }.map { $0.2 }.joined(separator: "  ") }.joined(
    separator: "\n")
}
func process(_ args: Object) throws -> Any {
  var a = args
  if a["op"] as? String == "upload", let name = a["name"] as? String,
    let b = a["base64"] as? String, let data = Data(base64Encoded: b)
  {
    let ext = (name as NSString).pathExtension.lowercased()
    if ["jpg", "jpeg", "png"].contains(ext) { a["ocr"] = try ocr(data) }
    if ext == "pdf", let pdf = PDFDocument(data: data),
      (pdf.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    {
      var s = ""
      for i in 0..<min(pdf.pageCount, 10) {
        if let bytes = pdf.page(at: i)?.thumbnail(
          of: NSSize(width: 1700, height: 2200), for: .mediaBox
        ).tiffRepresentation {
          s += try ocr(bytes) + "\n"
        }
      }
      a["ocr"] = s
    }
  }
  if a["op"] as? String == "editorPage", let path = a["path"] as? String {
    let url = URL(fileURLWithPath:path).resolvingSymlinksInPath()
    guard url.path.hasPrefix(storage.resolvingSymlinksInPath().path + "/orders/"), url.pathExtension == "pdf" else {
      throw error("无效的预览路径")
    }
    return try previewPage(url.path, a["page"] as? Int ?? 0)
  }
  if a["op"] as? String == "thumb", let p = a["path"] as? String,
    URL(fileURLWithPath: p).standardized.path.hasPrefix(storage.path + "/orders/"),
    let page = PDFDocument(url: URL(fileURLWithPath: p))?.page(at: a["page"] as? Int ?? 0),
    let data = page.thumbnail(of: NSSize(width: 1280, height: 1610), for: .mediaBox)
      .tiffRepresentation,
    let png = NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:])
  {
    return "data:image/png;base64," + png.base64EncodedString()
  }
  let input = try JSONSerialization.data(withJSONObject: a)
  let p = Process()
  let stdin = Pipe()
  let stdout = Pipe()
  p.executableURL = resource.appendingPathComponent("docflow-engine/docflow-engine")
  p.standardInput = stdin
  p.standardOutput = stdout
  p.standardError = FileHandle.nullDevice
  p.environment = [
    "HOME": home.path, "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LANG": "en_US.UTF-8",
    "TMPDIR": NSTemporaryDirectory(),
  ]
  try p.run()
  try stdin.fileHandleForWriting.write(contentsOf: input)
  try stdin.fileHandleForWriting.close()
  let out = stdout.fileHandleForReading.readDataToEndOfFile()
  p.waitUntilExit()
  guard
    let response = try JSONSerialization.jsonObject(with: out, options: .fragmentsAllowed)
      as? Object
  else { throw error("未收到工作台响应") }
  if let e = response["error"] as? String { throw error(e) }
  return response["result"] ?? NSNull()
}
func credential(_ url: String, _ newValue: String? = nil) throws -> String {
  let q =
    [kSecClass: kSecClassGenericPassword, kSecAttrService: "DocFlow.API", kSecAttrAccount: url]
    as [CFString: Any]
  if let value = newValue {
    var attributes = q
    attributes[kSecValueData] = Data(value.utf8)
    let r = SecItemAdd(attributes as CFDictionary, nil)
    if r == errSecDuplicateItem {
      guard
        SecItemUpdate(q as CFDictionary, [kSecValueData: Data(value.utf8)] as CFDictionary)
          == errSecSuccess
      else { throw error("无法更新钥匙串") }
    } else if r != errSecSuccess {
      throw error("无法保存到钥匙串")
    }
    return ""
  }
  var lookup = q
  lookup[kSecReturnData] = true
  var data: CFTypeRef?
  let r = SecItemCopyMatching(lookup as CFDictionary, &data)
  if r == errSecItemNotFound { return "" }
  guard r == errSecSuccess, let raw = data as? Data else { throw error("无法读取钥匙串") }
  return String(decoding: raw, as: UTF8.self)
}
final class Controller: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate,
  WKScriptMessageHandlerWithReply, NSWindowDelegate
{
  var win: NSWindow!
  var web: WKWebView!
  var oldFrame: NSRect?
  var watch: [URL] = [], stamps = ["": ""], timer: Timer?
  var last: NSRunningApplication?
  var ready = false
  var unsaved = false
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    guard unsaved && !testing else { return .terminateNow }
    show()
    let alert = NSAlert()
    alert.messageText = "有未保存的修改"
    alert.informativeText = "退出会放弃当前输入。要保存，请继续编辑并点击“保存修改”。"
    alert.addButton(withTitle: "继续编辑")
    alert.addButton(withTitle: "放弃修改并退出")
    return alert.runModal() == .alertSecondButtonReturn ? .terminateNow : .terminateCancel
  }
  func applicationDidFinishLaunching(_ not: Notification) {
    app.setActivationPolicy(.regular)
    let main = NSMenu()
    let root = NSMenuItem()
    let edit = NSMenuItem()
    main.addItem(root)
    main.addItem(edit)
    let menu = NSMenu()
    root.submenu = menu
    menu.addItem(
      withTitle: "关于 DocFlow", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
      keyEquivalent: "")
    menu.addItem(
      withTitle: "隐藏 DocFlow", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    menu.addItem(
      withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    menu.addItem(
      withTitle: "退出 DocFlow", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    let m = NSMenu(title: "编辑")
    edit.submenu = m
    for (title, sel, key) in [
      ("撤销", "undo:", "z"), ("剪切", "cut:", "x"), ("拷贝", "copy:", "c"), ("粘贴", "paste:", "v"),
      ("全选", "selectAll:", "a"),
    ] { m.addItem(withTitle: title, action: Selector(sel), keyEquivalent: key) }
    app.mainMenu = main
    let cfg = WKWebViewConfiguration()
    cfg.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "docflow")
    web = WKWebView(frame: .zero, configuration: cfg)
    web.uiDelegate = self
    web.navigationDelegate = self
    let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1240, height: 820)
    win = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1320, frame.width - 50), height: min(890, frame.height - 70)),
      styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false
    )
    win.contentMinSize = NSSize(width: 850, height: 580)
    win.title = "DocFlow"
    win.appearance = NSAppearance(named: .aqua)
    win.contentView = web
    win.center()
    win.isReleasedWhenClosed = false
    win.delegate = self
    if !testing { show() }
    web.loadFileURL(
      resource.appendingPathComponent("workspace.html"), allowingReadAccessTo: resource)
    timer = Timer.scheduledTimer(withTimeInterval: 1.2, repeats: true) { [weak self] _ in
      self?.tick()
    }
  }
  func show() {
    win.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
  }
  func applicationDidBecomeActive(_ notification: Notification) {
    guard ready && !testing else { return }
    web.evaluateJavaScript("window.dispatchEvent(new Event('docflow-active'))")
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    show()
    return true
  }
  func stamp(_ file: URL) -> String {
    guard let at = try? FileManager.default.attributesOfItem(atPath: file.path) else { return "" }
    return String((at[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) + "/"
      + String(describing: at[.size])
  }
  func tick() {
    guard ready && !testing else { return }
    let focus = storage.appendingPathComponent("focus.json")
    if let data = try? Data(contentsOf: focus),
      let obj = try? JSONSerialization.jsonObject(with: data) as? Object,
      let id = obj["id"] as? String,
      id.range(of: "^[a-f0-9]{32}$", options: .regularExpression) != nil
    {
      web.evaluateJavaScript("window.receiveOrder?.('\(id)') ?? false") { v, _ in
        if v as? Bool == true {
          try? FileManager.default.removeItem(at: focus)
          self.show()
        }
      }
    }
    for u in watch {
      let st = stamp(u)
      if !st.isEmpty && stamps[u.path] != st {
        stamps[u.path] = st
        web.evaluateJavaScript("window.officeChange?.()")
      }
    }
  }
  func panel(_ flag: Bool) {
    if flag {
      guard oldFrame == nil, let screen = win.screen ?? NSScreen.main else { return }
      oldFrame = win.frame
      let f = screen.visibleFrame
      win.contentMinSize = NSSize(width: 325, height: 520)
      win.setFrame(
        NSRect(x: f.maxX - 370, y: f.minY, width: 370, height: f.height), display: true,
        animate: false)
      win.level = .floating
      win.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
      win.title = "DocFlow · 资料审查"
    } else if let old = oldFrame {
      win.level = .normal
      win.collectionBehavior = []
      win.setFrame(old, display: true)
      win.contentMinSize = NSSize(width: 850, height: 580)
      oldFrame = nil
      win.title = "DocFlow"
      show()
    }
  }
  func arrange(_ proc: NSRunningApplication) -> Bool {
    guard AXIsProcessTrusted(), let screen = win.screen else { return false }
    let target = AXUIElementCreateApplication(proc.processIdentifier)
    var result: CFTypeRef?
    guard
      AXUIElementCopyAttributeValue(target, kAXFocusedWindowAttribute as CFString, &result)
        == .success, let x = result
    else { return false }
    let w = x as! AXUIElement
    let f = screen.visibleFrame
    var pt = CGPoint(x: f.minX, y: (NSScreen.screens.first?.frame.maxY ?? 0) - f.maxY)
    var size = CGSize(width: max(510, win.frame.minX - f.minX - 4), height: f.height)
    guard let pos = AXValueCreate(.cgPoint, &pt), let sz = AXValueCreate(.cgSize, &size) else {
      return false
    }
    let a = AXUIElementSetAttributeValue(w, kAXSizeAttribute as CFString, sz)
    let b = AXUIElementSetAttributeValue(w, kAXPositionAttribute as CFString, pos)
    return a == .success && b == .success
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    ready = true
    if testing {
      DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
        self.web.evaluateJavaScript("document.body.innerText") { x, e in
          let text = x as? String ?? "error"
          try? text.write(
            to: URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent(
              "docflow-smoke.txt"), atomically: true, encoding: .utf8)
          self.web.takeSnapshot(with: nil) { im, _ in
            if let t = im?.tiffRepresentation,
              let bytes = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:])
            {
              try? bytes.write(
                to: URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent(
                  "docflow-smoke.png"))
            }
            app.terminate(nil)
          }
        }
      }
    }
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(
      action.request.url?.standardizedFileURL
        == resource.appendingPathComponent("workspace.html").standardizedFileURL ? .allow : .cancel)
  }
  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) {
    let p = NSOpenPanel()
    p.allowsMultipleSelection = parameters.allowsMultipleSelection
    p.beginSheetModal(for: win) { res in completionHandler(res == .OK ? p.urls : nil) }
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void
  ) {
    guard message.frameInfo.isMainFrame, let a = message.body as? Object,
      let op = a["op"] as? String
    else {
      replyHandler(nil, "未知请求")
      return
    }
    let p = a["path"] as? String ?? ""
    let u = URL(fileURLWithPath: p)
    switch op {
    case "unsaved":
      unsaved = a["value"] as? Bool ?? false
      win.isDocumentEdited = unsaved
      replyHandler(true, nil)
    case "panel":
      panel(a["small"] as? Bool == true)
      replyHandler(true, nil)
    case "watch":
      watch = (a["files"] as? [String] ?? []).map { URL(fileURLWithPath: $0) }
      stamps = [:]
      for u in watch { stamps[u.path] = stamp(u) }
      replyHandler(true, nil)
    case "reveal":
      NSWorkspace.shared.activateFileViewerSelecting([u])
      replyHandler(true, nil)
    case "arrange":
      if let proc = last, proc.isActive || !proc.isTerminated, arrange(proc) {
        replyHandler(true, nil)
      } else {
        replyHandler(false, nil)
      }
    case "office":
      guard FileManager.default.fileExists(atPath: p),
        ["xlsx", "docx", "pdf", "jpg", "jpeg", "png", "txt", "csv"].contains(
          u.pathExtension.lowercased())
      else {
        replyHandler(nil, "文件不存在或不支持打开此格式")
        return
      }
      if !["xlsx", "docx"].contains(u.pathExtension.lowercased()) {
        replyHandler(NSWorkspace.shared.open(u), nil)
        return
      }
      let ident =
        u.pathExtension.lowercased() == "xlsx" ? "com.microsoft.Excel" : "com.microsoft.Word"
      guard let office = NSWorkspace.shared.urlForApplication(withBundleIdentifier: ident) else {
        replyHandler(nil, "找不到 Microsoft Office")
        return
      }
      NSWorkspace.shared.open(
        [u], withApplicationAt: office, configuration: NSWorkspace.OpenConfiguration()
      ) { proc, e in
        self.last = proc
        replyHandler(e == nil, e?.localizedDescription)
      }
    case "print":
      let alert = NSAlert()
      alert.messageText = "确认发送到打印机？"
      alert.informativeText =
        (a["summary"] as? String ?? "") + "\n" + (a["printer"] as? String ?? "")
      alert.addButton(withTitle: "打印")
      alert.addButton(withTitle: "取消")
      guard !testing, alert.runModal() == .alertFirstButtonReturn else {
        replyHandler(nil, "打印已取消，归档仍然保留")
        return
      }
      run(a, replyHandler)
    default:
      if (op == "extract" || op == "templateModel"), let api = a["api"] as? Object, let url = api["url"] as? String {
        let alert = NSAlert()
        alert.messageText = op == "templateModel" ? "发送模板字段到所选模型？" : "将订单文字发送至所选模型？"
        alert.informativeText = op == "templateModel" ? "仅发送标色文字和所在工作表、行号。请先确认标色文字不含敏感信息。\n" + url : "附件提取的文字和补充要求会发送到\n" + url
        alert.addButton(withTitle: "发送")
        alert.addButton(withTitle: "取消")
        if alert.runModal() != .alertFirstButtonReturn {
          replyHandler(nil, "未发送")
          return
        }
      }
      run(a, replyHandler)
    }
  }
  func run(_ args: Object, _ done: @escaping (Any?, String?) -> Void) {
    let queue = args["op"] as? String == "archiveSearch" ? searchWorker : worker
    queue.async {
      do {
        var a = args
        if let url = a["url"] as? String, a["op"] as? String == "credential" {
          let v = try credential(url, a["secret"] as? String)
          DispatchQueue.main.async { done(v, nil) }
          return
        }
        if let config = a["api"] as? Object, let url = config["url"] as? String {
          a["key"] = try credential(url)
        }
        let r = try process(a)
        DispatchQueue.main.async { done(r, nil) }
      } catch { DispatchQueue.main.async { done(nil, error.localizedDescription) } }
    }
  }
}
let delegate = Controller()
app.delegate = delegate
app.run()
