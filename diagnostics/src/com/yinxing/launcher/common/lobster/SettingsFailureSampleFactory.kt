package com.yinxing.launcher.common.lobster

import java.security.MessageDigest

/**
 * 设置失败样本工厂：诊断系统升级 P3 续作域之一。
 *
 * 接入前先判断过这个域有没有真实失败场景——[LobsterSettingEventFactory] 里大多数事件
 * （toggleChanged/screenOpened 等）只是"设置变更成功"的操作记录，没有失败概念；但权限
 * 引导闭环（[LobsterSettingEventFactory.permissionGuidanceResult]，系统页返回/运行时
 * 对话框结果判定）会产出 SYSTEM_RESTRICTED/LAUNCH_FAILED/VERIFICATION_FAILED 三类明确的
 * "权限被拒导致设置没生效"结果，这是本次接入的范围。联系人变更失败
 * （CONTACT_*_FAILED）、应用更新失败（appUpdateFailed）等设置页其它错误分支，以及手机
 * 专属权限引导（`SettingsPhoneActions.kt`）、默认桌面校验回执
 * （`SettingsActivity.kt` 里的 `enabled == null` 分支）两处独立的权限结果上报点，暂未
 * 接入——它们各自独立调用上报客户端、不经过这里，留给后续迭代
 * 一并扩大覆盖范围，不在本次强行覆盖以免改动面失控。
 *
 * 跟其它域一样，UI 快照固定留空——系统设置页/系统弹窗的结果判定不涉及无障碍节点树，这是
 * 设计决定，不是遗漏。指纹按"结果码 + 触发动作"分组，不含用户可见的中文标签（避免同一类
 * 失败因文案/多语言差异被拆散成大量小组）。
 */
internal object SettingsFailureSampleFactory {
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
        resultCode: String,
        action: String,
        evidenceWireValue: String,
        targetVersionName: String? = null,
        targetVersionCode: Long? = null,
    ): LobsterFailureSample {
        val canonical = listOf("v1", "settings", resultCode, action).joinToString("|")
        return LobsterFailureSample(
            fingerprint = sha256(canonical),
            domain = "settings",
            failureCode = resultCode,
            failedStep = evidenceWireValue,
            capability = null,
            capabilityFailure = null,
            reason = action.takeIf(safeReason::matches),
            uiState = emptyUiState,
            targetVersionName = targetVersionName,
            targetVersionCode = targetVersionCode,
        )
    }

    private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { byte -> "%02x".format(byte) }
}
