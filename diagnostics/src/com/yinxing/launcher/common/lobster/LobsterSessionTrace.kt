package com.yinxing.launcher.common.lobster

import org.json.JSONObject

data class LobsterTraceIntegrity(
    val emittedCount: Long,
    val retainedCount: Int,
    val terminalState: String = "open",
    val checkpointSequence: Long = 0,
    val recoveryEvidence: String = "none"
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("version", 2)
        put("emitted_count", emittedCount)
        put("retained_count", retainedCount)
        put("omitted_count", (emittedCount - retainedCount).coerceAtLeast(0))
        put("last_sequence", emittedCount)
        put("terminal_state", terminalState)
        put("checkpoint_sequence", checkpointSequence)
        put("recovery_evidence", recoveryEvidence)
    }
}

/** One instance per request. Sequence is assigned before retention; gaps never become business results. */
class LobsterSessionTrace(val traceId: String) {
    private var sequence = 0L
    private var state = "open"
    private var events = emptyList<LobsterTraceStep>()
    private var lastCheckpointAt = 0L

    @Synchronized fun append(step: LobsterTraceStep): LobsterTraceStep {
        val event = step.copy(sequence = ++sequence, detail = LobsterDiagnosticDetail.sanitize(step.detail),
            phase = step.phase ?: phaseFor(step.action))
        events = LobsterTraceRetention.bound(events + event)
        return event
    }

    @Synchronized fun terminal(value: String) {
        require(value in setOf("success", "failure", "cancelled", "interrupted", "pending"))
        if (state == "open") state = value
    }

    @Synchronized fun isOpen(): Boolean = state == "open"

    @Synchronized fun snapshot(): LobsterReportDetails = LobsterReportDetails(
        traceId = traceId, steps = events.toList(), terminal = state != "open",
        resultCode = if (state == "open") null else "DIAGNOSTIC_" + state.uppercase(),
        traceIntegrity = LobsterTraceIntegrity(sequence, events.count { it.action != "trace_truncated" }, state)
    )

    @Synchronized fun checkpointDue(now: Long, critical: Boolean): Boolean {
        if (!critical && now - lastCheckpointAt < 2_000) return false
        lastCheckpointAt = now
        return true
    }

    companion object {
        fun phaseFor(action: String): String {
            val code = action.lowercase()
            return when {
                code == "session_start" -> "start"
                code in setOf("failed", "completed", "session_terminal", "failure") -> "terminal"
                code in setOf("routepageobserved", "routecandidateobserved") -> "observe"
                code in setOf("routeactionobserved", "routecallpending") -> "postcondition"
                code == "routerecoverysubmitted" -> "retry"
                code in setOf("routeactionsubmitted", "routecallsubmitted", "routetabsubmitted", "routescrollsubmitted") -> "action"
                code in setOf("routeunavailable", "routeattemptfailed", "routestop") -> "decision"
                code.contains("cancel") -> "cancel"
                code.contains("verify") || code.contains("postcondition") || code.contains("confirm") || code.contains("pending") -> "postcondition"
                code.contains("route") || code.contains("fallback") -> "route_switch"
                code.contains("recover") || code.contains("retry") -> "retry"
                code.startsWith("capability.") || code.contains("decision") -> "decision"
                code.contains("click") || code.contains("input") || code.contains("launch") || code.contains("submit") -> "action"
                else -> "observe"
            }
        }
    }
}
