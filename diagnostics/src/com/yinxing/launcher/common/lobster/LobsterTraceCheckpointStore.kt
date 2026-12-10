package com.yinxing.launcher.common.lobster

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Called on the client's serialized IO scope. Uses the existing no-backup SQLite transaction. */
internal class LobsterTraceCheckpointStore(
    private val context: Context,
    private val processIdentity: String = currentProcessIdentity
) {
    private companion object { val currentProcessIdentity = UUID.randomUUID().toString() }
    private val key = "trace_checkpoints_v2"

    fun retainGeneration(generation: String) {
        val existing = read()
        val rows = existing.filter { it.optString("generation") == generation }
        if (rows.size != existing.size) write(rows)
    }

    fun save(details: LobsterReportDetails, generation: String) {
        val id = details.traceId ?: return
        val rows = read().filter {
            it.optString("generation") == generation && it.optString("trace_id") != id
        }.toMutableList()
        check(details.terminal || rows.size < 8) { "trace checkpoint capacity reached" }
        val persisted = details.copy(traceIntegrity = details.traceIntegrity?.copy(checkpointSequence = details.traceIntegrity.emittedCount))
        if (!details.terminal) rows += JSONObject().put("trace_id", id).put("generation", generation)
            .put("process_identity", processIdentity)
            .put("saved_at", System.currentTimeMillis()).put("details", persisted.toJson())
        write(rows)
    }

    fun recover(generation: String): List<LobsterReportDetails> = read().filter {
        it.optString("generation") == generation && it.optString("process_identity") != processIdentity
    }.mapNotNull { row ->
        val source = row.optJSONObject("details") ?: return@mapNotNull null
        val traceId = row.optString("trace_id").takeIf { it.matches(Regex("^[A-Za-z0-9_.:-]{1,120}$")) }
            ?: return@mapNotNull null
        val integrity = source.optJSONObject("trace_integrity") ?: return@mapNotNull null
        val steps = source.optJSONArray("steps") ?: JSONArray()
        val recovered = (0 until steps.length()).mapNotNull { index ->
            val event = steps.optJSONObject(index) ?: return@mapNotNull null
            LobsterTraceStep(event.optString("step_code"), event.optString("step_code"), event.optString("action"),
                LobsterStepOutcome.entries.find { it.wireValue == event.optString("outcome") } ?: LobsterStepOutcome.REPORTED,
                LobsterDiagnosticDetail.sanitize(event.optString("detail")), occurredAt = event.optString("occurred_at"),
                sequence = event.optLong("sequence").takeIf { it > 0 }, phase = event.optString("phase"))
        }
        val lastSequence = integrity.optLong("last_sequence")
        LobsterReportDetails(traceId = traceId, steps = recovered, terminal = true,
            resultCode = "DIAGNOSTIC_INTERRUPTED",
            traceIntegrity = LobsterTraceIntegrity(lastSequence, recovered.count { it.action != "trace_truncated" },
                "interrupted", lastSequence, "process_boundary"))
    }

    fun clear() = LobsterAtomicStorage.write(context, key, null)

    private fun read(): List<JSONObject> {
        val value = LobsterAtomicStorage.read(context, key) ?: return emptyList()
        val array = JSONArray(value)
        return (0 until array.length()).mapNotNull(array::optJSONObject)
    }

    private fun write(rows: List<JSONObject>) = LobsterAtomicStorage.write(context, key,
        if (rows.isEmpty()) null else JSONArray(rows).toString())
}
