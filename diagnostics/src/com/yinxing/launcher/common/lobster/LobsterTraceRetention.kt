package com.yinxing.launcher.common.lobster

object LobsterTraceRetention {
    const val LIMIT = 100
    fun bound(steps: List<LobsterTraceStep>): List<LobsterTraceStep> {
        if (steps.size <= LIMIT) return steps.toList()
        val previousOmissions = steps.filter { it.action == "trace_truncated" }.sumOf {
            Regex("omitted_count=([0-9]+)").find(it.detail.orEmpty())?.groupValues?.get(1)?.toLongOrNull() ?: 0L
        }
        val real = steps.filterNot { it.action == "trace_truncated" }
        val keep = sortedSetOf<Int>()
        real.indices.take(20).forEach(keep::add)
        val critical = real.indices.filter { index ->
            val event = real[index]
            event.outcome == LobsterStepOutcome.ERROR || event.phase in setOf("terminal", "route_switch", "retry", "decision", "action", "postcondition", "cancel") ||
                event.action.lowercase().let { code -> listOf("route", "fallback", "recover", "cancel", "terminal", "failed").any(code::contains) }
        }
        critical.takeLast(78).forEach(keep::add)
        if (real.isNotEmpty()) keep.add(real.lastIndex)
        real.indices.reversed().forEach { if (keep.size < LIMIT - 1) keep.add(it) }
        val omitted = previousOmissions + real.size - keep.size
        if (omitted == 0L) return keep.map(real::get)
        val result = keep.map(real::get).toMutableList()
        val markerIndex = keep.zipWithNext().indexOfFirst { (a, b) -> b > a + 1 }.let { if (it < 0) 20.coerceAtMost(result.size) else it + 1 }
        result.add(markerIndex, LobsterTraceStep("diagnostics", "diagnostics", "trace_truncated",
            LobsterStepOutcome.REPORTED, "omitted_count=$omitted", occurredAt = real.getOrNull(20)?.occurredAt ?: real.last().occurredAt))
        return result
    }
}
