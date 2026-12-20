package com.yinxing.launcher.common.lobster

/**
 * ANR 失败样本的上传封装。对应服务端 `_failure-sample.ts` 新登记的 anr 域
 * （report_type=anr_failure_sample_v1，category=system）。进程退出域同样挂在
 * category=system 下，靠各自独立的 reportType/action 区分，互不冲突、互不影响；
 * 与崩溃域/天气域/来电域/微信域一样，这是并列上传的新事件，不替代原有的
 * [LobsterAnrEventFactory] 诊断事件。
 */
internal object AnrFailureReportFactory {
    const val REPORT_TYPE = "anr_failure_sample_v1"

    fun create(sample: LobsterFailureSample, traceId: String? = null): LobsterUsageEvent {
        return LobsterUsageEvent(
            scene = "ANR失败样本",
            status = LobsterReportStatus.ERROR,
            summary = "$REPORT_TYPE ${sample.failureCode}",
            logLine = buildString {
                append("[ANR失败样本] report_type=").append(REPORT_TYPE)
                append(", fingerprint=").append(sample.fingerprint)
                append(", error=").append(sample.failureCode)
                sample.failedStep?.let { append(", step=").append(it) }
                sample.reason?.let { append(", frame=").append(it) }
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
            category = LobsterLogCategory.SYSTEM,
            eventType = LobsterEventType.ERROR,
            action = "upload_anr_failure_sample",
        )
    }
}
