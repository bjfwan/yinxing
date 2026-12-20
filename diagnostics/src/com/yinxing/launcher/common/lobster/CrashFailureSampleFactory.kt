package com.yinxing.launcher.common.lobster

import java.security.MessageDigest

/**
 * 崩溃失败样本工厂：诊断系统升级 P3 第三个验证域。
 *
 * 跟来电域/天气域一样，UI 快照固定留空——崩溃发生时读无障碍节点树既不可靠（进程可能已经
 * 处于不稳定状态）也不是判定失败的依据。指纹按异常类型 + 线程种类分组（不下探到具体堆栈行，
 * 那是 P4"结构化调用栈 frames[]"要做的事，这里只做域接入，不重复 P4 的工作量）。
 */
internal object CrashFailureSampleFactory {
    private val emptyUiState = LobsterFailureUiState(
        windowClass = null,
        semanticPage = null,
        route = null,
        resourceIds = emptyList(),
        nodeClasses = emptyList(),
        nodeCount = 0,
        clickableCount = 0,
        editableCount = 0,
        maxDepth = 0,
    )
    private val safeReason = Regex("^[A-Za-z0-9_.-]{1,120}$")

    fun create(
        exceptionType: String,
        threadKind: String,
        targetVersionName: String? = null,
        targetVersionCode: Long? = null,
    ): LobsterFailureSample {
        val canonical = listOf("v1", "crash", "UNCAUGHT_EXCEPTION", threadKind, exceptionType).joinToString("|")
        return LobsterFailureSample(
            fingerprint = sha256(canonical),
            domain = "crash",
            failureCode = "UNCAUGHT_EXCEPTION",
            failedStep = threadKind,
            capability = null,
            capabilityFailure = null,
            reason = exceptionType.takeIf(safeReason::matches),
            uiState = emptyUiState,
            targetVersionName = targetVersionName,
            targetVersionCode = targetVersionCode,
        )
    }

    private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { byte -> "%02x".format(byte) }
}
