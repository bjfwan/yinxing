package com.yinxing.launcher.common.lobster

import org.json.JSONArray
import org.json.JSONObject

enum class LobsterStepOutcome(val wireValue: String) {
    REPORTED("reported"),
    SUCCESS("success"),
    ERROR("error")
}

data class LobsterTraceStep(
    val stepCode: String,
    val stepName: String,
    val action: String,
    val outcome: LobsterStepOutcome,
    val detail: String? = null,
    val durationMs: Long? = null,
    val occurredAt: String,
    val sequence: Long? = null,
    val phase: String? = null
)

data class LobsterReportDetails(
    val traceId: String? = null,
    val errorCode: String? = null,
    val failedStep: String? = null,
    val exceptionMessage: String? = null,
    val reportType: String? = null,
    val userDescription: String? = null,
    val reproductionSteps: String? = null,
    val stallDurationMs: Long? = null,
    val steps: List<LobsterTraceStep> = emptyList(),
    val failureSample: LobsterFailureSample? = null,
    val sensitiveValues: List<String> = emptyList(),
    val terminal: Boolean = false,
    val resultCode: String? = null,
    val callEvidence: LobsterCallEvidence? = null,
    val traceIntegrity: LobsterTraceIntegrity? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        traceId.clean(120)?.let { put("trace_id", it) }
        errorCode.clean(120)?.let { put("error_code", it) }
        failedStep.clean(120)?.let { put("failed_step", it) }
        exceptionMessage.clean(300)?.let {
            put("exception_message", LobsterLogSanitizer.sanitize(it, sensitiveValues))
        }
        reportType.clean(40)?.let { put("report_type", it) }
        if (terminal) put("terminal", true)
        resultCode.clean(120)?.let { put("result_code", it) }
        callEvidence?.let { put("call_evidence", it.toJson()) }
        traceIntegrity?.let { put("trace_integrity", it.toJson()) }
        userDescription.clean(800)?.let {
            put("user_description", LobsterLogSanitizer.sanitize(it, sensitiveValues))
        }
        reproductionSteps.clean(800)?.let {
            put("reproduction_steps", LobsterLogSanitizer.sanitize(it, sensitiveValues))
        }
        stallDurationMs?.coerceIn(0L, 86_400_000L)?.let { put("stall_duration_ms", it) }
        if (steps.isNotEmpty()) {
            put("steps", JSONArray().apply {
                LobsterTraceRetention.bound(steps).forEach { step ->
                    put(JSONObject().apply {
                        put("step_code", step.stepCode.clean(80).orEmpty())
                        put("step_name", step.stepName.clean(120).orEmpty())
                        put("action", step.action.clean(120).orEmpty())
                        put("outcome", step.outcome.wireValue)
                        step.sequence?.let { put("sequence", it) }
                        step.phase?.let { put("phase", it) }
                        (if (traceIntegrity != null) LobsterDiagnosticDetail.sanitize(step.detail) else step.detail.clean(500))
                            ?.let { put("detail", LobsterLogSanitizer.sanitize(it, sensitiveValues)) }
                        step.durationMs?.takeIf { it >= 0 }?.let { put("duration_ms", it) }
                        put("occurred_at", step.occurredAt.clean(40).orEmpty())
                    })
                }
            })
        }
        failureSample?.let { put("failure_sample", it.toJson()) }
    }
}

private fun String?.clean(maxLength: Int): String? = this?.trim()?.take(maxLength)?.takeIf { it.isNotEmpty() }
