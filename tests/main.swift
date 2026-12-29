import Foundation
let page = try previewPage(CommandLine.arguments[1],Int(CommandLine.arguments[2])!)
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:page))
