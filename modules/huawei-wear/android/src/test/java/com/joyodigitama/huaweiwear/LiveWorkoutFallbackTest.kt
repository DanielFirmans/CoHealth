package com.joyodigitama.huaweiwear

import java.io.File
import java.sql.Connection
import java.sql.DriverManager
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Verifies [WorkoutWriter.saveLiveFallbackIfMissing] so workouts shorter than the watch's ~60 s threshold are saved from the live
 * phone session, never advance the watch's sync cursor, and are cleanly replaced if the watch later syncs a real record.
 */
class LiveWorkoutFallbackTest {
  private val address = "AA:AA:AA:AA:AA:01"
  private val connection: Connection = DriverManager.getConnection("jdbc:sqlite::memory:")
  private val db = JdbcWatchDb(connection)
  private val writer = WorkoutWriter(db, address)

  init {
    val migrations = JSONArray(File("../schema/joyofit-db-migrations.json").readText())
    for (i in 0 until migrations.length()) {
      val statements = migrations.getJSONArray(i)
      for (j in 0 until statements.length()) {
        connection.createStatement().use { it.execute(statements.getString(j)) }
      }
    }
    db.exec("INSERT INTO device (address, name) VALUES (?, ?)", address, "Band 10")
  }

  @After
  fun close() = connection.close()

  private fun shortSummary(startSec: Long = 1_700_000_000L, durationSec: Int = 20): LiveWorkoutSummary {
    val endSec = startSec + durationSec
    return LiveWorkoutSummary(
      id = startSec * 1000L,
      startSec = startSec,
      endSec = endSec,
      durationSec = durationSec,
      sportType = 1,
      sportName = "Running",
      distanceM = 65,
      calories = 4,
      steps = 38,
      avgHr = 128,
      maxHr = 136,
      riseM = 1.5,
      gpsPoints = listOf(
        TrackFix(startSec * 1000L, -6.2000, 106.8000, 12.0, 5.0f, 3.1f, null),
        TrackFix((startSec + 10L) * 1000L, -6.2003, 106.8002, 13.5, 4.0f, 3.3f, null),
      ),
      hrPoints = listOf(
        startSec to 120,
        (startSec + 10L) to 136,
      ),
      isOutdoor = true,
    )
  }

  @Test
  fun savesShortWorkoutUnderSixtySecondsWithHrAndGps() {
    val summary = shortSummary(durationSec = 20)
    assertTrue(writer.saveLiveFallbackIfMissing(summary))

    val rows = db.query("SELECT id, start, end, duration, distance, avg_hr, max_hr, summary_json, complete, phone_gps FROM workouts")
    assertEquals(1, rows.size)
    val row = rows[0]
    val workoutId = row[0] as Long
    assertEquals(1_700_000_000L, row[1])
    assertEquals(1_700_000_020L, row[2])
    assertEquals(20L, row[3])
    assertEquals(65L, row[4])
    assertEquals(128L, row[5])
    assertEquals(136L, row[6])
    assertEquals(1L, row[8])
    assertEquals(1L, row[9])

    val meta = JSONObject(row[7] as String)
    assertEquals("live_fallback", meta.getString("source"))
    assertTrue(meta.getBoolean("shortWorkoutFallback"))
    assertEquals("ok", meta.getString("gps"))
    assertEquals(2, meta.getInt("gpsPoints"))

    val pts = db.query("SELECT ts, lat, lon, hr FROM workout_points WHERE workout_id = ? ORDER BY ts", workoutId)
    assertEquals(2, pts.size)
    assertEquals(120L, pts[0][3])
    assertEquals(136L, pts[1][3])
    assertEquals(-6.2000, pts[0][1] as Double, 1e-6)
  }

  @Test
  fun doesNotDuplicateWhenOverlappingWorkoutExists() {
    writer.save(
      WorkoutRecord(
        number = 1,
        start = 1_700_000_000L,
        end = 1_700_000_120L,
        sportType = 1,
        sportName = "Running",
        duration = 120,
        distance = 400,
        calories = 20,
        steps = 200,
        avgHr = 140,
        maxHr = 155,
        summaryJson = "{\"kind\":\"RUNNING\"}",
        points = emptyList(),
        complete = true,
      ),
    )

    assertFalse(writer.saveLiveFallbackIfMissing(shortSummary(startSec = 1_700_000_010L, durationSec = 25)))
    val count = db.query("SELECT COUNT(*) FROM workouts")[0][0] as Long
    assertEquals(1L, count)
  }

  @Test
  fun syncCursorIgnoresLiveFallbackAndRealWorkoutReplacesIt() {
    assertTrue(writer.saveLiveFallbackIfMissing(shortSummary(startSec = 1_700_000_000L, durationSec = 25)))
    assertEquals(WorkoutStore.DEFAULT_START_SEC.toInt(), writer.syncStart(false))

    val synced = writer.save(
      WorkoutRecord(
        number = 4,
        start = 1_700_000_002L,
        end = 1_700_000_030L,
        sportType = 1,
        sportName = "Running",
        duration = 28,
        distance = 90,
        calories = 6,
        steps = 45,
        avgHr = 130,
        maxHr = 142,
        summaryJson = "{\"kind\":\"RUNNING\"}",
        points = emptyList(),
        complete = true,
      ),
    )
    assertTrue(synced)

    val rows = db.query("SELECT workout_number, start, summary_json FROM workouts")
    assertEquals(1, rows.size)
    assertEquals(4L, rows[0][0])
    assertEquals(1_700_000_002L, rows[0][1])
    assertFalse((rows[0][2] as String).contains("live_fallback"))
  }
}
