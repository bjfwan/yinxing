package com.yinxing.launcher.common.lobster

import java.security.MessageDigest

/**
 * 进程退出失败样本工厂：诊断系统升级 P3 续作域之一。
 *
 * 跟崩溃域/ANR 域一样，UI 快照固定留空——这组证据代表"上次进程"而非"当前进程"，采集时刻
 * 读无障碍节点树既不可靠也跟这次退出无关，这是设计决定，不是遗漏。指纹按
 * [LobsterProcessExitClassifier] 已经分好的错误码（SIGNALED/LOW_MEMORY/CRASH/...）+
 * 进程类别（main/secondary/unknown）分组，不下探到具体的 pss/rss 数值（那些是现场参考，
 * 不是分组维度，否则同一类退出会被内存读数的细微差异拆成大量小组）。
 *
 * 已知架构局限（P6 记录）：`device_state` 是补传处理时刻现采的，不是上次进程失败发生时刻的
 * 快照，这里不解决，照抄既有模式接入即可。
 */
internal object ProcessExitFailureSampleFactory {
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

    fun create(
        failureCode: String,
        processCategory: String,
        targetVersionName: String? = null,
        targetVersionCode: Long? = null,
    ): LobsterFailureSample {
        val canonical = listOf("v1", "process_exit", failureCode, processCategory).joinToString("|")
        return LobsterFailureSample(
            fingerprint = sha256(canonical),
            domain = "process_exit",
            failureCode = failureCode,
            failedStep = "previous_process",
            capability = null,
            capabilityFailure = null,
            reason = null,
            uiState = emptyUiState,
            targetVersionName = targetVersionName,
            targetVersionCode = targetVersionCode,
        )
    }

    private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { byte -> "%02x".format(byte) }
}
