import Foundation
import AVFoundation
import Vision
import CoreImage

// 原生 macOS Apple Neural Engine 人像分割遮罩生成器
// 读取源视频（只读），逐帧用 VNGeneratePersonSegmentationRequest (.accurate) 生成平滑灰度 Alpha 遮罩视频。
// 用法：mac-person-matte <input.mp4> <output-matte.mp4> [scale=0.5]

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: mac-person-matte <input.mp4> <output-matte.mp4> [scale]\n", stderr)
    exit(1)
}

let inputURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[2])
let outScale = CommandLine.arguments.count >= 4 ? (Double(CommandLine.arguments[3]) ?? 0.5) : 0.5

try? FileManager.default.removeItem(at: outputURL)

let asset = AVURLAsset(url: inputURL)
guard let videoTrack = asset.tracks(withMediaType: .video).first else {
    fputs("Error: no video track found\n", stderr)
    exit(1)
}

let naturalSize = videoTrack.naturalSize
let transform = videoTrack.preferredTransform
let transformed = naturalSize.applying(transform)
let srcW = abs(transformed.width)
let srcH = abs(transformed.height)
let outW = max(64, Int((srcW * outScale / 2.0).rounded()) * 2)
let outH = max(64, Int((srcH * outScale / 2.0).rounded()) * 2)
let fps = videoTrack.nominalFrameRate > 0 ? videoTrack.nominalFrameRate : 30.0

let reader = try AVAssetReader(asset: asset)
let readerOutput = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
])
readerOutput.alwaysCopiesSampleData = false
reader.add(readerOutput)

let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)
let writerInput = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: outW,
    AVVideoHeightKey: outH,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 3_500_000,
        AVVideoExpectedSourceFrameRateKey: fps,
        AVVideoMaxKeyFrameIntervalKey: 30
    ]
])
writerInput.expectsMediaDataInRealTime = false

let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: writerInput, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: outW,
    kCVPixelBufferHeightKey as String: outH
])
writer.add(writerInput)

guard reader.startReading(), writer.startWriting() else {
    fputs("Error starting reader/writer: \(reader.error?.localizedDescription ?? "") \(writer.error?.localizedDescription ?? "")\n", stderr)
    exit(1)
}
writer.startSession(atSourceTime: .zero)

let ciContext = CIContext(options: [.useSoftwareRenderer: false])
let seqHandler = VNSequenceRequestHandler()
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .accurate
request.outputPixelFormat = kCVPixelFormatType_OneComponent8

// 根据 preferredTransform 计算 CoreImage 方向
func cgOrientation(for t: CGAffineTransform) -> CGImagePropertyOrientation {
    if t.a == 0 && t.b == 1.0 && t.c == -1.0 && t.d == 0 { return .right }
    if t.a == 0 && t.b == -1.0 && t.c == 1.0 && t.d == 0 { return .left }
    if t.a == -1.0 && t.b == 0 && t.c == 0 && t.d == -1.0 { return .down }
    return .up
}
let orient = cgOrientation(for: transform)

var frameCount = 0
let t0 = Date()

while let sample = readerOutput.copyNextSampleBuffer() {
    autoreleasepool {
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sample) else { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(sample)

        do {
            try seqHandler.perform([request], on: pixelBuffer, orientation: orient)
            guard let maskBuffer = request.results?.first?.pixelBuffer else { return }

            let maskImage = CIImage(cvPixelBuffer: maskBuffer)
            let sx = CGFloat(outW) / maskImage.extent.width
            let sy = CGFloat(outH) / maskImage.extent.height
            let scaled = maskImage
                .transformed(by: CGAffineTransform(scaleX: sx, y: sy))
                .clampedToExtent()
                .applyingGaussianBlur(sigma: 1.0)
                .cropped(to: CGRect(x: 0, y: 0, width: outW, height: outH))

            // 轻微收紧边缘对比，消除半透明灰边，让发丝与肩线更利落
            let contrast = scaled.applyingFilter("CIColorControls", parameters: [
                kCIInputContrastKey: 1.18,
                kCIInputBrightnessKey: -0.02
            ]).cropped(to: CGRect(x: 0, y: 0, width: outW, height: outH))

            while !writerInput.isReadyForMoreMediaData {
                Thread.sleep(forTimeInterval: 0.002)
            }
            var outBuf: CVPixelBuffer?
            if let pool = adaptor.pixelBufferPool {
                CVPixelBufferPoolCreatePixelBuffer(nil, pool, &outBuf)
            }
            if let buf = outBuf {
                ciContext.render(contrast, to: buf, bounds: CGRect(x: 0, y: 0, width: outW, height: outH), colorSpace: CGColorSpaceCreateDeviceRGB())
                adaptor.append(buf, withPresentationTime: pts)
            }
            frameCount += 1
            if frameCount % 400 == 0 {
                let elapsed = Date().timeIntervalSince(t0)
                print(String(format: "matte %d frames (%.1f fps)", frameCount, Double(frameCount) / max(0.01, elapsed)))
                fflush(stdout)
            }
        } catch {
            fputs("Frame \(frameCount) error: \(error)\n", stderr)
        }
    }
}

writerInput.markAsFinished()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()

let elapsed = Date().timeIntervalSince(t0)
print(String(format: "MATTE_DONE %d frames %dx%d in %.2fs (%.1f fps)", frameCount, outW, outH, elapsed, Double(frameCount) / max(0.01, elapsed)))
