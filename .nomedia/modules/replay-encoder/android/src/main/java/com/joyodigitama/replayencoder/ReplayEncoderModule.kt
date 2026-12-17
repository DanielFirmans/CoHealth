package com.joyodigitama.replayencoder

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.media.MediaMetadataRetriever
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** `EncoderConfigInput` in `ReplayEncoder.types.ts`. Numbers stay doubles so the pure config check sees what JS sent. */
class EncoderConfigRecord : Record {
  @Field var path: String = ""
  @Field var width: Double = 0.0
  @Field var height: Double = 0.0
  @Field var fps: Double = 0.0
  @Field var bitrate: Double? = null
}

/** The session the module owns: the video plus the single thread all its work runs on. */
private class ActiveSession(val id: String, val executor: ExecutorService) {
  /** Set by the first task on [executor]; every later task sees it. */
  @Volatile var video: VideoSession? = null

  @Volatile var cancelled = false

  /** Set once `finish` was accepted: no more frames. */
  @Volatile var closing = false
}

/**
 * Expo module implementing `ReplayEncoder.ts`. One session at a time. All encoding runs on the session's own single-thread
 * executor, never the JS or main thread. A promise settles from that thread when the work it asked for is done.
 */
class ReplayEncoderModule : Module() {
  private val lock = Any()
  private var active: ActiveSession? = null

  override fun definition() = ModuleDefinition {
    Name("ReplayEncoder")

    OnDestroy {
      synchronized(lock) { active.also { active = null } }?.let { stop(it, deleteFile = true, promise = null) }
    }

    AsyncFunction("getSupport") { CodecSupport.support() }

    AsyncFunction("begin") { input: EncoderConfigRecord, promise: Promise ->
      try {
        begin(input, promise)
      } catch (e: Throwable) {
        promise.fail(e)
      }
    }

    AsyncFunction("appendFrame") { id: String, frameUri: String, index: Double, promise: Promise ->
      try {
        appendFrame(id, frameUri, index, promise)
      } catch (e: Throwable) {
        promise.fail(e)
      }
    }

    AsyncFunction("finish") { id: String, promise: Promise ->
      try {
        finish(id, promise)
      } catch (e: Throwable) {
        promise.fail(e)
      }
    }

    AsyncFunction("cancel") { id: String, promise: Promise ->
      val session = synchronized(lock) { active?.takeIf { it.id == id }?.also { active = null } }
      if (session == null) promise.resolve() else stop(session, deleteFile = true, promise = promise)
    }

    AsyncFunction("extractVideoPoster") { videoUri: String, outPath: String, promise: Promise ->
      Executors.newSingleThreadExecutor { Thread(it, "video-poster") }.let { exec ->
        exec.execute {
          try {
            promise.resolve(extractPosterSync(videoUri, outPath))
          } catch (e: Throwable) {
            promise.fail(e)
          } finally {
            exec.shutdown()
          }
        }
      }
    }

    AsyncFunction("compositeVideoOverlay") {
      videoUri: String,
      overlayPngUri: String,
      outPath: String,
      width: Double,
      height: Double,
      fps: Double,
      maxDurationMs: Double,
      promise: Promise ->
      Executors.newSingleThreadExecutor { Thread(it, "video-composite") }.let { exec ->
        exec.execute {
          try {
            promise.resolve(
              compositeOverlaySync(
                videoUri = videoUri,
                overlayPngUri = overlayPngUri,
                outPath = outPath,
                width = width,
                height = height,
                fps = fps,
                maxDurationMs = maxDurationMs,
              ),
            )
          } catch (e: Throwable) {
            promise.fail(e)
          } finally {
            exec.shutdown()
          }
        }
      }
    }
  }

  private fun begin(input: EncoderConfigRecord, promise: Promise) {
    val config = EncoderConfig.resolve(input.width, input.height, input.fps, input.bitrate)
    val file = File(FilePaths.fromUri(input.path, ErrorCodes.CONFIG))
    val session = ActiveSession(UUID.randomUUID().toString(), Executors.newSingleThreadExecutor { Thread(it, "replay-encoder") })
    synchronized(lock) {
      if (active != null) {
        session.executor.shutdown()
        throw EncoderException(ErrorCodes.STATE, "An encoder session is already active")
      }
      active = session
    }
    session.executor.execute {
      try {
        val video = VideoSession.open(config, file)
        session.video = video
        if (session.cancelled) throw EncoderException(ErrorCodes.STATE, "The encoder session was cancelled")
        promise.resolve(
          mapOf(
            "id" to session.id,
            "width" to config.width,
            "height" to config.height,
            "fps" to config.fps,
            "bitrate" to config.bitrate,
            "path" to input.path,
          ),
        )
      } catch (e: Throwable) {
        // A failed or cancelled open leaves nothing behind; a cancelled one is cleaned up by the stop task queued behind this.
        drop(session)
        session.video?.release(deleteFile = true)
        session.executor.shutdown()
        promise.fail(e)
      }
    }
  }

  private fun appendFrame(id: String, frameUri: String, index: Double, promise: Promise) {
    val session = find(id)
    if (session.closing) throw EncoderException(ErrorCodes.STATE, "The encoder session is finishing")
    if (index != Math.rint(index) || index < 0 || index > Int.MAX_VALUE) {
      throw EncoderException(ErrorCodes.FRAME, "Frame index must be a non-negative integer, got $index")
    }
    val frame = File(FilePaths.fromUri(frameUri, ErrorCodes.FRAME))
    submit(session, promise) {
      val video = session.video ?: throw EncoderException(ErrorCodes.STATE, "The encoder session is not open")
      try {
        video.append(frame, index.toLong())
      } catch (e: EncoderException) {
        // A bad frame or index leaves the session consistent; anything else (codec, muxer, cancel) is fatal.
        if (e.code != ErrorCodes.FRAME) teardown(session)
        throw e
      } catch (e: Throwable) {
        teardown(session)
        throw e
      }
      promise.resolve()
    }
  }

  private fun finish(id: String, promise: Promise) {
    val session = find(id)
    if (session.closing) throw EncoderException(ErrorCodes.STATE, "The encoder session is already finishing")
    session.closing = true
    submit(session, promise) {
      val video = session.video ?: throw EncoderException(ErrorCodes.STATE, "The encoder session is not open")
      val result = try {
        video.finish()
      } catch (e: Throwable) {
        teardown(session)
        throw e
      }
      drop(session)
      session.executor.shutdown()
      promise.resolve(
        mapOf(
          "uri" to Uri.fromFile(File(result.path)).toString(),
          "bytes" to result.bytes.toDouble(),
          "frames" to result.frames.toDouble(),
          "durationMs" to result.durationMs.toDouble(),
        ),
      )
    }
  }

  private fun find(id: String): ActiveSession =
    synchronized(lock) { active?.takeIf { it.id == id } } ?: throw EncoderException(ErrorCodes.STATE, "Unknown or finished encoder session: $id")

  /** Runs [work] on the session thread; a cancelled session or a rejected task fails the promise instead. */
  private fun submit(session: ActiveSession, promise: Promise, work: () -> Unit) {
    try {
      session.executor.execute {
        try {
          if (session.cancelled) throw EncoderException(ErrorCodes.STATE, "The encoder session was cancelled")
          work()
        } catch (e: Throwable) {
          promise.fail(if (session.cancelled && e !is EncoderException) EncoderException(ErrorCodes.STATE, "The encoder session was cancelled", e) else e)
        }
      }
    } catch (e: RejectedExecutionException) {
      throw EncoderException(ErrorCodes.STATE, "The encoder session was cancelled", e)
    }
  }

  private fun drop(session: ActiveSession) {
    synchronized(lock) { if (active === session) active = null }
  }

  /** Called on the session thread after a fatal failure: frees the codec, deletes the file and lets a new session begin. */
  private fun teardown(session: ActiveSession) {
    session.cancelled = true
    drop(session)
    session.video?.release(deleteFile = true)
    session.executor.shutdown()
  }

  /**
   * Cancels [session] from any thread: flags it so queued work fails and the polling loops give up, then queues the cleanup
   * behind whatever is in flight on the session thread, so the codec is never released under a running frame.
   */
  private fun stop(session: ActiveSession, deleteFile: Boolean, promise: Promise?) {
    session.cancelled = true
    session.video?.abort()
    try {
      session.executor.execute {
        session.video?.release(deleteFile)
        promise?.resolve()
      }
    } catch (e: RejectedExecutionException) {
      // The session thread already shut down after tearing itself down, so there is nothing left to release.
      promise?.resolve()
    }
    session.executor.shutdown()
  }

  private fun extractPosterSync(videoUri: String, outPath: String): Map<String, Any> {
    val retriever = MediaMetadataRetriever()
    val outFile = File(FilePaths.fromUri(outPath, ErrorCodes.CONFIG))
    outFile.parentFile?.mkdirs()
    try {
      setRetrieverDataSource(retriever, videoUri)
      val durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 5_000L
      val frame = retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        ?: throw EncoderException(ErrorCodes.FRAME, "Could not read video frame")
      try {
        FileOutputStream(outFile).use { fos ->
          frame.compress(Bitmap.CompressFormat.JPEG, 90, fos)
        }
        return mapOf(
          "uri" to Uri.fromFile(outFile).toString(),
          "width" to frame.width.toDouble(),
          "height" to frame.height.toDouble(),
          "durationMs" to durationMs.toDouble(),
        )
      } finally {
        frame.recycle()
      }
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun compositeOverlaySync(
    videoUri: String,
    overlayPngUri: String,
    outPath: String,
    width: Double,
    height: Double,
    fps: Double,
    maxDurationMs: Double,
  ): Map<String, Any> {
    val config = EncoderConfig.resolve(width, height, fps, null)
    val outFile = File(FilePaths.fromUri(outPath, ErrorCodes.CONFIG))
    val overlayFile = File(FilePaths.fromUri(overlayPngUri, ErrorCodes.FRAME))
    val overlayBmp = BitmapFactory.decodeFile(overlayFile.absolutePath)
      ?: throw EncoderException(ErrorCodes.FRAME, "Could not decode overlay PNG")

    val retriever = MediaMetadataRetriever()
    val tmpFrameFile = File(outFile.parentFile ?: appContext.reactContext?.cacheDir ?: File("/tmp"), "comp-frame-${UUID.randomUUID()}.jpg")
    val canvasBmp = Bitmap.createBitmap(config.width, config.height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(canvasBmp)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    val dstFull = Rect(0, 0, config.width, config.height)
    var videoSession: VideoSession? = null

    try {
      setRetrieverDataSource(retriever, videoUri)
      val rawDurationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 5_000L
      val clipMs = min(rawDurationMs.coerceAtLeast(1_000L), maxDurationMs.toLong().coerceAtLeast(1_000L))
      val totalFrames = max(1, ((clipMs / 1000.0) * config.fps).roundToInt())
      val stepUs = (1_000_000L / config.fps).coerceAtLeast(1L)

      videoSession = VideoSession.open(config, outFile)
      for (i in 0 until totalFrames) {
        val timeUs = i.toLong() * stepUs
        val bg = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST)
          ?: retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        canvas.drawColor(Color.BLACK)
        if (bg != null) {
          try {
            // Center-crop the video frame to fill the canvas cleanly without distortion.
            val srcRatio = bg.width.toFloat() / max(1, bg.height).toFloat()
            val dstRatio = config.width.toFloat() / max(1, config.height).toFloat()
            val srcRect = if (srcRatio > dstRatio) {
              val cropW = (bg.height * dstRatio).roundToInt().coerceIn(1, bg.width)
              val left = (bg.width - cropW) / 2
              Rect(left, 0, left + cropW, bg.height)
            } else {
              val cropH = (bg.width / dstRatio).roundToInt().coerceIn(1, bg.height)
              val top = (bg.height - cropH) / 2
              Rect(0, top, bg.width, top + cropH)
            }
            canvas.drawBitmap(bg, srcRect, dstFull, paint)
          } finally {
            bg.recycle()
          }
        }
        canvas.drawBitmap(overlayBmp, null, dstFull, paint)
        FileOutputStream(tmpFrameFile).use { fos ->
          canvasBmp.compress(Bitmap.CompressFormat.JPEG, 90, fos)
        }
        videoSession.append(tmpFrameFile, i.toLong())
      }
      val res = videoSession.finish()
      videoSession = null
      return mapOf(
        "uri" to Uri.fromFile(File(res.path)).toString(),
        "bytes" to res.bytes.toDouble(),
        "frames" to res.frames.toDouble(),
        "durationMs" to res.durationMs.toDouble(),
      )
    } catch (e: Throwable) {
      videoSession?.release(deleteFile = true)
      throw e
    } finally {
      runCatching { retriever.release() }
      runCatching { tmpFrameFile.delete() }
      overlayBmp.recycle()
      canvasBmp.recycle()
    }
  }

  private fun setRetrieverDataSource(retriever: MediaMetadataRetriever, videoUri: String) {
    val parsed = Uri.parse(videoUri)
    val ctx = appContext.reactContext
    if (parsed.scheme == "content" && ctx != null) {
      retriever.setDataSource(ctx, parsed)
    } else {
      val path = FilePaths.fromUri(videoUri, ErrorCodes.FRAME)
      retriever.setDataSource(path)
    }
  }

  private fun Promise.fail(error: Throwable) {
    if (error is EncoderException) reject(error.code, error.message, error) else reject(ErrorCodes.IO, error.message ?: error.javaClass.simpleName, error)
  }
}
