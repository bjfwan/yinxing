package com.yinxing.launcher.common.lobster

import java.security.MessageDigest

/**
 * ANR 失败样本工厂：诊断系统升级 P3 续作域之一。
 *
 * 跟崩溃域一样，UI 快照固定留空——主线程卡死时读无障碍节点树不可靠（节点树本身可能正是
 * 卡死的来源之一）也不是判定失败的依据，这是设计决定，不是遗漏。指纹按「第一个本应用帧」
 * （类名+方法名）分组：这正是 [MainThreadStallSampleClassifier] 判定 ACTIONABLE 时依据的
 * 同一条判据（[MainThreadStallFramePolicy.isAppFrame] 排除看门狗自身帧），复用而不是重新
 * 发明一套帧过滤规则，避免本文件顶部注释警告过的那种「分类判 ACTIONABLE、分组用了另一套
 * 帧过滤」的不一致。不下探到完整堆栈文本，那是 P4"结构化调用栈 frames[]"要做的事。
 */
internal object AnrFailureSampleFactory {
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
        frames: List<StackTraceElement>,
        targetVersionName: String? = null,
        targetVersionCode: Long? = null,
    ): LobsterFailureSample {
        val culpritSignature = culpritFrame(frames)?.let { "${it.className}.${it.methodName}" }
        val canonical = listOf("v1", "anr", "MAIN_THREAD_STALLED", culpritSignature ?: "unknown").joinToString("|")
        return LobsterFailureSample(
            fingerprint = sha256(canonical),
            domain = "anr",
            failureCode = "MAIN_THREAD_STALLED",
            failedStep = "main_thread",
            capability = null,
            capabilityFailure = null,
            reason = culpritSignature?.takeIf(safeReason::matches),
            uiState = emptyUiState,
            targetVersionName = targetVersionName,
            targetVersionCode = targetVersionCode,
        )
    }

    /** 与 [MainThreadStallSampleClassifier.classify] 的 ACTIONABLE 判据同源：第一个非看门狗的本应用帧。 */
    internal fun culpritFrame(frames: List<StackTraceElement>): StackTraceElement? =
        frames.firstOrNull { frame ->
            MainThreadStallFramePolicy.isAppFrame(frame) && !MainThreadStallFramePolicy.isWatchdogFrame(frame)
        }

    private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { byte -> "%02x".format(byte) }
}
