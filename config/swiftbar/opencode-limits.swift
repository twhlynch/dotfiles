import AppKit
import CoreGraphics
import CoreText
import Foundation

let args = CommandLine.arguments

func number(_ index: Int) -> CGFloat {
	CGFloat(Double(args[index]) ?? 0)
}

let percentages = [
	Double(args[1]) ?? 0,
	Double(args[3]) ?? 0,
	Double(args[5]) ?? 0,
]

let colors = [
	NSColor(hex: args[2]),
	NSColor(hex: args[4]),
	NSColor(hex: args[6]),
]

let trackColor = NSColor(hex: args[7])

let displayScale = number(8)
let renderScale = number(9)

let radius = number(10)
let ringThickness = number(11)
let fontSize = number(12)

let circleSpacing = number(13)
let canvasHeight = number(14)
let sideMargin = number(15)

let pixelScale = displayScale * renderScale

let logicalWidth = sideMargin * 2 + circleSpacing * 2
let logicalHeight = canvasHeight

let width = Int((logicalWidth * pixelScale).rounded())
let height = Int((logicalHeight * pixelScale).rounded())

let bitmap = CGContext(
	data: nil,
	width: width,
	height: height,
	bitsPerComponent: 8,
	bytesPerRow: 0,
	space: CGColorSpaceCreateDeviceRGB(),
	bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
)!

bitmap.setAllowsAntialiasing(true)
bitmap.setShouldAntialias(true)
bitmap.interpolationQuality = .high

let scaledRadius = radius * pixelScale
let scaledThickness = ringThickness * pixelScale

let font = NSFont.systemFont(
	ofSize: fontSize * pixelScale,
	weight: .semibold
)

for index in 0..<3 {
	let cx = (sideMargin + CGFloat(index) * circleSpacing) * pixelScale
	let cy = (canvasHeight / 2) * pixelScale

	let rect = CGRect(
		x: cx - scaledRadius,
		y: cy - scaledRadius,
		width: scaledRadius * 2,
		height: scaledRadius * 2
	)

	// Background ring
	bitmap.setStrokeColor(trackColor.cgColor)
	bitmap.setLineWidth(scaledThickness)
	bitmap.strokeEllipse(in: rect)

	// Usage arc
	let percentage = max(0, min(100, percentages[index]))
	let startAngle = CGFloat.pi / 2
	let endAngle = startAngle - (CGFloat(percentage) / 100 * 2 * .pi)

	let path = CGMutablePath()
	path.addArc(
		center: CGPoint(x: cx, y: cy),
		radius: scaledRadius,
		startAngle: startAngle,
		endAngle: endAngle,
		clockwise: true
	)

	bitmap.setStrokeColor(colors[index].cgColor)
	bitmap.setLineWidth(scaledThickness)
	bitmap.setLineCap(.round)
	bitmap.addPath(path)
	bitmap.strokePath()

	// Percentage text
	let text = "\(Int(percentage.rounded()))%"

	let attributes: [NSAttributedString.Key: Any] = [
		.font: font,
		.foregroundColor: NSColor.white,
	]

	let attributed = NSAttributedString(
		string: text,
		attributes: attributes
	)

	let line = CTLineCreateWithAttributedString(attributed)

	let textBounds = CTLineGetBoundsWithOptions(line, [])
	let textWidth = textBounds.width
	let textHeight = textBounds.height

	bitmap.textMatrix = .identity
	bitmap.textPosition = CGPoint(
		x: cx - textWidth / 2 - textBounds.origin.x,
		y: cy - textHeight / 2 - textBounds.origin.y
	)

	CTLineDraw(line, bitmap)
}

guard let image = bitmap.makeImage() else {
	fputs("Failed to render indicators\n", stderr)
	exit(1)
}

let representation = NSBitmapImageRep(cgImage: image)

guard let png = representation.representation(using: .png, properties: [:]) else {
	fputs("Failed to encode PNG\n", stderr)
	exit(1)
}

print(png.base64EncodedString())

extension NSColor {
	convenience init(hex: String) {
		let hex = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
		let value = UInt64(hex, radix: 16) ?? 0xFFFFFF

		self.init(
			red: CGFloat((value >> 16) & 0xFF) / 255,
			green: CGFloat((value >> 8) & 0xFF) / 255,
			blue: CGFloat(value & 0xFF) / 255,
			alpha: 1
		)
	}
}
