package com.yinxing.launcher.common.lobster

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

enum class LobsterSetting(val action: String, val label: String) {
    AUTO_ANSWER("change_auto_answer", "自动接听"),
    WECHAT_AUTO_ANSWER("change_wechat_auto_answer", "微信来电自动接听"),
    RETURN_HOME_AFTER_CALL("change_return_home_after_call", "通话结束返回首页"),
    CALL_AUDIO_ASSIST("change_call_audio_assist", "通话自动最大音量并开免提"),
    FALL_DETECTION("change_fall_detection", "跌倒检测"),
    LOW_PERFORMANCE_MODE("change_low_performance_mode", "低性能模式"),
    FULL_CARD_TAP("change_full_card_tap", "整卡点击"),
    DIAGNOSTICS_SHARING("change_diagnostics_sharing", "诊断日志上报"),
    LOCATION_SHARING("change_location_sharing", "定位数据贡献"),
    SPLASH_AD_SKIP("change_splash_ad_skip", "自动跳过开屏广告")
}

enum class LobsterContactChannel(val actionPart: String, val label: String) {
    PHONE("phone", "电话联系人"),
    WECHAT("wechat", "微信视频联系人")
}

enum class LobsterContactChange(val actionPart: String, val label: String) {
    ADDED("add", "已新增"),
    UPDATED("update", "已修改"),
    DELETED("delete", "已删除")
}

enum class LobsterPermissionTarget(val actionPart: String, val label: String) {
    PHONE("phone", "电话权限"),
    NOTIFICATION("notification", "通知权限"),
    LOCATION("location", "定位权限"),
    CONTACTS("contacts", "通讯录权限")
}

/** 只按已观测的结果归类，不把系统设置未变化当成人为取消。 */
enum class LobsterPermissionGuidanceOutcome(val wireValue: String, val label: String, val isError: Boolean = false) {
    GRANTED("granted", "已就绪"),
    USER_CANCELLED("user_cancelled", "用户取消"),
    NOT_GRANTED("not_granted", "仍未开启（原因未确认）"),
    SYSTEM_RESTRICTED("system_restricted", "受系统限制", isError = true),
    LAUNCH_FAILED("launch_failed", "无法打开授权入口", isError = true),
    VERIFICATION_FAILED("verification_failed", "无法核实授权结果", isError = true)
}

enum class LobsterPermissionEvidence(val wireValue: String) {
    SETTINGS_RETURN("settings_return"),
    RUNTIME_CALLBACK("runtime_callback"),
    ROLE_RESULT_CANCELLED("role_result_cancelled"),
    ROLE_RESULT_OK("role_result_ok"),
    ROLE_RESULT_OTHER("role_result_other"),
    ROLE_UNAVAILABLE("role_unavailable"),
    ROLE_CHECK_FAILED("role_check_failed"),
    CANCEL_BUTTON("cancel_button"),
    SETTINGS_LAUNCH("open_permission_settings"),
    RUNTIME_LAUNCH("launch_permission_dialog")
}

object LobsterSettingEventFactory {
    private val screenActions = mapOf(
        "StandardOverview" to "open_settings_standard",
        "Contacts" to "open_settings_contacts",
        "Calls" to "open_settings_calls",
        "Safety" to "open_settings_safety",
        "Permissions" to "open_settings_permissions",
        "Device" to "open_settings_device",
        "System" to "open_settings_system",
        "About" to "open_settings_about"
    )

    fun screenOpened(screenName: String): LobsterUsageEvent = LobsterUsageEvent(
        scene = "设置操作",
        status = LobsterReportStatus.REPORTED,
        summary = "打开设置页面",
        logLine = "[设置] 打开设置页面",
        category = LobsterLogCategory.SETTINGS,
        eventType = LobsterEventType.OPERATION,
        action = screenActions[screenName] ?: "open_settings"
    )

    fun toggleChanged(setting: LobsterSetting, enabled: Boolean): LobsterUsageEvent {
        val state = if (enabled) "开启" else "关闭"
        return LobsterUsageEvent(
            scene = "设置操作",
            status = LobsterReportStatus.SUCCESS,
            summary = "${setting.label}已$state",
            logLine = "[设置] ${setting.label}已$state",
            category = LobsterLogCategory.SETTINGS,
            eventType = LobsterEventType.OPERATION,
            action = setting.action
        )
    }

    fun contactChanged(
        channel: LobsterContactChannel,
        change: LobsterContactChange
    ) = operation(
        summary = "${channel.label}${change.label}",
        action = "${change.actionPart}_${channel.actionPart}_contact",
        category = if (channel == LobsterContactChannel.WECHAT) {
            LobsterLogCategory.WECHAT_VIDEO
        } else {
            LobsterLogCategory.PHONE
        }
    )

    fun contactChangeFailed(
        channel: LobsterContactChannel,
        change: LobsterContactChange
    ) = operation(
        summary = "${channel.label}${change.label}失败",
        action = "${change.actionPart}_${channel.actionPart}_contact",
        category = if (channel == LobsterContactChannel.WECHAT) {
            LobsterLogCategory.WECHAT_VIDEO
        } else {
            LobsterLogCategory.PHONE
        },
        status = LobsterReportStatus.ERROR,
        eventType = LobsterEventType.ERROR,
        errorCode = "CONTACT_${change.actionPart.uppercase()}_FAILED",
        failedStep = "${change.actionPart}_contact"
    )

    fun homeAppSelectionChanged(selected: Boolean) = operation(
        summary = if (selected) "首页应用已添加" else "首页应用已移除",
        action = if (selected) "add_home_app" else "remove_home_app",
        category = LobsterLogCategory.NAVIGATION
    )

    fun homeAppsReordered() = operation(
        summary = "首页应用顺序已调整",
        action = "reorder_home_apps",
        category = LobsterLogCategory.NAVIGATION
    )

    fun homeCardSizeChanged() = operation(
        summary = "首页卡片大小已调整",
        action = "resize_home_card",
        category = LobsterLogCategory.NAVIGATION
    )

    fun cacheCleaned(freedText: String) = operation(
        summary = "缓存已清理，释放 $freedText",
        action = "clean_cache"
    )

    fun permissionResult(
        target: LobsterPermissionTarget,
        granted: Boolean,
        deniedOutcome: LobsterPermissionGuidanceOutcome? = null
    ): LobsterUsageEvent {
        val outcome = if (granted) LobsterPermissionGuidanceOutcome.GRANTED
            else deniedOutcome ?: LobsterPermissionGuidanceOutcome.NOT_GRANTED
        return permissionEvent(
            scene = "权限申请",
            targetLabel = target.label,
            action = "request_${target.actionPart}_permission",
            outcome = outcome,
            evidence = LobsterPermissionEvidence.RUNTIME_CALLBACK,
            codePrefix = "PERMISSION",
            errorCode = "PERMISSION_DENIED",
        )
    }

    /** 跳转系统设置返回后的闭环结果：只报结论与证据，不展开设备细节。 */
    fun permissionGuidanceResult(
        targetLabel: String,
        action: String,
        outcome: LobsterPermissionGuidanceOutcome,
        evidence: LobsterPermissionEvidence = LobsterPermissionEvidence.SETTINGS_RETURN,
    ) = permissionEvent(
        scene = "权限引导", targetLabel = targetLabel, action = action, outcome = outcome,
        evidence = evidence, codePrefix = "PERMISSION_GUIDANCE",
    )

    private fun permissionEvent(
        scene: String,
        targetLabel: String,
        action: String,
        outcome: LobsterPermissionGuidanceOutcome,
        evidence: LobsterPermissionEvidence,
        codePrefix: String,
        errorCode: String? = null,
    ): LobsterUsageEvent {
        val status = when {
            outcome == LobsterPermissionGuidanceOutcome.GRANTED -> LobsterReportStatus.SUCCESS
            outcome.isError -> LobsterReportStatus.ERROR
            else -> LobsterReportStatus.REPORTED
        }
        val resultCode = "${codePrefix}_${outcome.name}"
        val summary = "$targetLabel${outcome.label}"
        val detail = "result=${outcome.wireValue} evidence=${evidence.wireValue}"
        return LobsterUsageEvent(
            scene = scene,
            status = status,
            summary = summary,
            logLine = "[$scene] $summary $detail",
            details = LobsterReportDetails(
                resultCode = resultCode,
                errorCode = if (outcome.isError) errorCode ?: resultCode else null,
                failedStep = if (outcome.isError) evidence.wireValue else null,
                steps = listOf(LobsterTraceStep(
                    stepCode = evidence.wireValue,
                    stepName = "权限结果",
                    action = action,
                    outcome = when (status) {
                        LobsterReportStatus.SUCCESS -> LobsterStepOutcome.SUCCESS
                        LobsterReportStatus.ERROR -> LobsterStepOutcome.ERROR
                        else -> LobsterStepOutcome.REPORTED
                    },
                    detail = detail,
                    occurredAt = permissionTimestamp(),
                )),
            ),
            category = LobsterLogCategory.SETTINGS,
            eventType = if (outcome.isError) LobsterEventType.ERROR else LobsterEventType.OPERATION,
            action = action,
        )
    }

    private fun permissionTimestamp(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }.format(Date())

    fun permissionGuidanceRequested(targetLabel: String, action: String): LobsterUsageEvent = LobsterUsageEvent(
        scene = "权限引导",
        status = LobsterReportStatus.REPORTED,
        summary = "开始申请$targetLabel",
        logLine = "[权限引导] 开始申请$targetLabel",
        category = LobsterLogCategory.SETTINGS,
        eventType = LobsterEventType.OPERATION,
        action = action
    )

    fun permissionRequested(target: LobsterPermissionTarget) = LobsterUsageEvent(
        scene = "权限申请",
        status = LobsterReportStatus.REPORTED,
        summary = "开始申请${target.label}",
        logLine = "[权限] 开始申请${target.label}",
        category = LobsterLogCategory.SETTINGS,
        eventType = LobsterEventType.OPERATION,
        action = "request_${target.actionPart}_permission"
    )

    fun defaultLauncherSwitchResult(stillDefault: Boolean) = operation(
        summary = if (stillDefault) "仍保留银杏为默认桌面" else "已切换到其他默认桌面",
        action = "switch_default_launcher",
        status = LobsterReportStatus.REPORTED,
        eventType = LobsterEventType.OPERATION
    )

    fun defaultLauncherResult(
        enabled: Boolean,
        evidence: LobsterPermissionEvidence = LobsterPermissionEvidence.SETTINGS_RETURN,
    ) = permissionGuidanceResult(
        targetLabel = "默认桌面",
        action = "set_default_launcher",
        outcome = if (enabled) LobsterPermissionGuidanceOutcome.GRANTED else LobsterPermissionGuidanceOutcome.NOT_GRANTED,
        evidence = evidence,
    )

    fun autoAnswerDelayChanged() = operation(
        summary = "自动接听延迟已修改",
        action = "change_auto_answer_delay"
    )

    fun darkModeChanged() = operation(
        summary = "深色模式已修改",
        action = "change_dark_mode"
    )

    fun appUpdateCheckResult(foundUpdate: Boolean) = operation(
        summary = if (foundUpdate) "检查到新版本" else "已是最新版本",
        action = "check_app_update",
        status = if (foundUpdate) LobsterReportStatus.SUCCESS else LobsterReportStatus.REPORTED
    )

    fun appUpdateDownloaded() = operation(
        summary = "更新包下载完成",
        action = "download_app_update"
    )

    fun appUpdateInstallLaunched() = operation(
        summary = "已拉起系统安装页面",
        action = "install_app_update",
        status = LobsterReportStatus.REPORTED
    )

    fun appUpdateFailed(step: String, errorCode: String) = operation(
        summary = "应用更新失败",
        action = "app_update",
        status = LobsterReportStatus.ERROR,
        eventType = LobsterEventType.ERROR,
        errorCode = errorCode,
        failedStep = step
    )

    private fun operation(
        summary: String,
        action: String,
        category: LobsterLogCategory = LobsterLogCategory.SETTINGS,
        status: LobsterReportStatus = LobsterReportStatus.SUCCESS,
        eventType: LobsterEventType = LobsterEventType.OPERATION,
        errorCode: String? = null,
        failedStep: String? = null
    ) = LobsterUsageEvent(
        scene = "设置操作",
        status = status,
        summary = summary,
        logLine = "[操作] $summary",
        details = LobsterReportDetails(errorCode = errorCode, failedStep = failedStep),
        category = category,
        eventType = eventType,
        action = action
    )
}
