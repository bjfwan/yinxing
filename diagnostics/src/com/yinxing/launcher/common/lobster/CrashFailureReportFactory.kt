package com.yinxing.launcher.common.lobster

/**
 * 崩溃失败样本的上传封装。对应服务端 `_failure-sample.ts` 新登记的 crash 域
 * （report_type=crash_failure_sample_v1），与微信域/来电域/天气域并列、互不影响。
 */
internal object CrashFailureReportFactory {
    const val REPORT_TYPE = "crash_failure_sample_v1"

    fun create(sample: LobsterFailureSample, traceId: String? = null): LobsterUsageEvent {
        return LobsterUsageEvent(
            scene = "崩溃失败样本",
            status = LobsterReportStatus.ERROR,
            summary = "$REPORT_TYPE ${sample.failureCode}",
            logLine = buildString {
                append("[崩溃失败样本] report_type=").append(REPORT_TYPE)
                append(", fingerprint=").append(sample.fingerprint)
                append(", error=").append(sample.failureCode)
                sample.failedStep?.let { append(", step=").append(it) }
                sample.reason?.let { append(", exception=").append(it) }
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
            category = LobsterLogCategory.CRASH,
            eventType = LobsterEventType.ERROR,
            action = "upload_crash_failure_sample",
        )
    }
}
