/**
 * Encodes a clip for the store's TV with what macOS brings (no ffmpeg):
 * 640×360 H.264, 24 fps at most, no sound, at the given bit rate, ready to
 * stream.
 *
 *   swift scripts/encode-tv.swift <in.mov> <out.mp4> <kbps> [start s] [length s]
 */
import AVFoundation

let a = CommandLine.arguments
guard a.count >= 4, let kbps = Int(a[3]) else { fatalError("usage: encode-tv.swift <in> <out> <kbps> [start] [length]") }
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let out = URL(fileURLWithPath: a[2])
try? FileManager.default.removeItem(at: out)
let start = a.count > 4 ? Double(a[4])! : 0

let done = DispatchSemaphore(value: 0)
Task {
  do {
    let track = try await asset.loadTracks(withMediaType: .video)[0]
    let total = try await asset.load(.duration).seconds
    let length = a.count > 5 ? Double(a[5])! : total - start
    let fps = min(24, Double(try await track.load(.nominalFrameRate)))

    let composition = try await AVMutableVideoComposition.videoComposition(withPropertiesOf: asset)
    let natural = composition.renderSize
    composition.renderSize = CGSize(width: 640, height: 360)
    composition.frameDuration = CMTime(value: 1000, timescale: CMTimeScale(fps * 1000))
    let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
    let scale = max(640 / natural.width, 360 / natural.height)
    let fit = CGAffineTransform(scaleX: scale, y: scale)
      .concatenating(CGAffineTransform(translationX: (640 - natural.width * scale) / 2, y: (360 - natural.height * scale) / 2))
    layer.setTransform(try await track.load(.preferredTransform).concatenating(fit), at: .zero)
    let instruction = AVMutableVideoCompositionInstruction()
    instruction.timeRange = CMTimeRange(start: .zero, duration: try await asset.load(.duration))
    instruction.layerInstructions = [layer]
    composition.instructions = [instruction]

    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), duration: CMTime(seconds: length, preferredTimescale: 600))
    let frames = AVAssetReaderVideoCompositionOutput(videoTracks: [track], videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
    frames.videoComposition = composition
    reader.add(frames)

    let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 640, AVVideoHeightKey: 360,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: kbps * 1000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalDurationKey: 5, AVVideoAllowFrameReorderingKey: true,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    writer.add(input)
    reader.startReading()
    writer.startWriting()
    writer.startSession(atSourceTime: reader.timeRange.start)
    input.requestMediaDataWhenReady(on: DispatchQueue(label: "encode")) {
      while input.isReadyForMoreMediaData {
        if let frame = frames.copyNextSampleBuffer() { input.append(frame); continue }
        input.markAsFinished()
        writer.finishWriting {
          // Naming the reader here also keeps it alive until the last frame.
          print(a[2], writer.status == .completed && reader.status == .completed ? "ok" : "failed \(String(describing: writer.error))", "\(length)s")
          done.signal()
        }
        return
      }
    }
  } catch {
    print("failed:", error)
    done.signal()
  }
}
done.wait()
