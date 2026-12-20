package com.yinxing.launcher.common.lobster

/**
 * 设置失败样本的上传封装。对应服务端 `_failure-sample.ts` 新登记的 settings 域
 * （report_type=settings_failure_sample_v1，category=settings），与崩溃域/天气域/来电域/
 * 微信域/ANR 域/进程退出域并列、互不影响；是并列上传的新事件，不替代
 * [LobsterSettingEventFactory.permissionGuidanceResult] 原有的诊断事件。
 */
internal object SettingsFailureReportFactory {
    const val REPORT_TYPE = "settings_failure_sample_v1"

    fun create(sample: LobsterFailureSample, traceId: String? = null): LobsterUsageEvent {
        return LobsterUsageEvent(
            scene = "设置失败样本",
            status = LobsterReportStatus.ERROR,
            summary = "$REPORT_TYPE ${sample.failureCode}",
            logLine = buildString {
                append("[设置失败样本] report_type=").append(REPORT_TYPE)
                append(", fingerprint=").append(sample.fingerprint)
                append(", error=").append(sample.failureCode)
                sample.failedStep?.let { append(", evidence=").append(it) }
                sample.reason?.let { append(", action=").append(it) }
            },
            details = LobsterReportDetails(
                traceId = traceId,
                errorCode = sample.failureCode,
                terminal = true,
                resultCode = sample.failureCode,
                failedStep = sample.failedStep,
                reportType = REPORT_TYPE,
                failureSample = sample,
            ),
            category = LobsterLogCategory.SETTINGS,
            eventType = LobsterEventType.ERROR,
            action = "upload_settings_failure_sample",
        )
    }
}
