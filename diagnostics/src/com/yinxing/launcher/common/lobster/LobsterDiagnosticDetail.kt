package com.yinxing.launcher.common.lobster

/** Only registered enum values, counts and booleans leave the device. Rejection is itself observable. */
object LobsterDiagnosticDetail {
    private val token = Regex("""(?:^|[\s·|;])([a-z_]+)=([^\s·|;]+)""")

    fun sanitize(detail: String?): String? {
        if (detail == null) return null
        val accepted = linkedSetOf<String>()
        var rejected = 0
        var omitted = 0
        var length = 0
        token.findAll(detail.take(8_000)).forEach { match ->
            val key = match.groupValues[1]
            val raw = match.groupValues[2]
            val safe = when {
                key in LobsterDiagnosticContract.enums -> raw.takeIf { it in LobsterDiagnosticContract.enums.getValue(key) }
                key in LobsterDiagnosticContract.counts -> raw.toLongOrNull()?.takeIf { it in 0..86_400_000 }?.toString()
                key in LobsterDiagnosticContract.flags -> raw.takeIf { it == "true" || it == "false" }
                else -> null
            }
            if (safe == null) rejected++ else {
                val value = "$key=$safe"
                if (value !in accepted) {
                    if (accepted.size >= 32 || length + value.length > 850) omitted++
                    else { accepted.add(value); length += value.length + 1 }
                }
            }
        }
        if (rejected > 0) { accepted.add("contract_mismatch=true"); accepted.add("rejected_fields=$rejected") }
        if (omitted > 0 || detail.length > 8_000) { accepted.add("detail_truncated=true"); accepted.add("omitted_fields=$omitted") }
        return accepted.joinToString(" ").takeIf(String::isNotEmpty)
    }
}
