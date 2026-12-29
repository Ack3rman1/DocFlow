import AppKit
import PDFKit

// Coordinates are fractions of the same crop box that is drawn for printing.
func previewPage(_ path: String, _ index: Int) throws -> [String: Any] {
  guard let document = PDFDocument(url: URL(fileURLWithPath: path)),
    let page = document.page(at: index)
  else { throw NSError(domain: "DocFlow", code: 2, userInfo: [NSLocalizedDescriptionKey:"找不到预览页，请刷新"]) }
  let box = page.bounds(for: .cropBox)
  let scale = min(2.5, 2100 / max(box.width,box.height))
  let size = NSSize(width: box.width * scale, height: box.height * scale)
  guard let tiff = page.thumbnail(of:size, for:.cropBox).tiffRepresentation,
    let png = NSBitmapImageRep(data:tiff)?.representation(using:.png,properties:[:])
  else { throw NSError(domain:"DocFlow",code:3,userInfo:[NSLocalizedDescriptionKey:"预览页读取失败"]) }
  let source = page.string ?? ""
  let regex = try NSRegularExpression(pattern:"\\S+")
  var words = [[Any]]()
  for match in regex.matches(in:source, range:NSRange(source.startIndex...,in:source)) {
    guard let selection = page.selection(for:match.range),let value = selection.string else { continue }
    let bounds = selection.bounds(for:page).intersection(box)
    guard !bounds.isEmpty else {continue}
    words.append([value, (bounds.minX-box.minX)/box.width, (box.maxY-bounds.maxY)/box.height,
                  bounds.width/box.width,bounds.height/box.height])
  }
  return ["image":"data:image/png;base64," + png.base64EncodedString(),"words":words]
}
