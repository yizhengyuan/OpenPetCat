import Foundation
import Vision
import CoreImage
import AppKit

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: swift matte.swift <input> <output.png>\n", stderr)
    exit(1)
}

let inputURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[2])

guard let ciInput = CIImage(contentsOf: inputURL) else {
    fputs("Failed to load image: \(inputURL.path)\n", stderr)
    exit(1)
}

let handler = VNImageRequestHandler(ciImage: ciInput, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()

do {
    try handler.perform([request])
    guard let result = request.results?.first else {
        fputs("No foreground mask detected.\n", stderr)
        exit(1)
    }

    let pixelBuffer = try result.generateMaskedImage(
        ofInstances: result.allInstances,
        from: handler,
        croppedToInstancesExtent: false
    )

    let maskedCI = CIImage(cvPixelBuffer: pixelBuffer)
    let context = CIContext()
    guard let cgImage = context.createCGImage(maskedCI, from: maskedCI.extent) else {
        fputs("Failed to create CGImage.\n", stderr)
        exit(1)
    }

    let rep = NSBitmapImageRep(cgImage: cgImage)
    guard let pngData = rep.representation(using: .png, properties: [:]) else {
        fputs("Failed to encode PNG.\n", stderr)
        exit(1)
    }
    try pngData.write(to: outputURL)
    print("OK: \(outputURL.path) (\(cgImage.width)x\(cgImage.height))")
} catch {
    fputs("Vision error: \(error)\n", stderr)
    exit(1)
}
