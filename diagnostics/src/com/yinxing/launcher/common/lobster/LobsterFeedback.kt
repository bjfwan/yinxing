package com.yinxing.launcher.common.lobster

import android.content.Context
import android.util.AtomicFile
import androidx.core.util.writeText
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

internal object LobsterFeedback {
    enum class Status(val wireValue: String) {
        RECEIVED("received"), REVIEWING("reviewing"),
        VERIFICATION_PENDING("verification_pending"), COMPLETED("completed")
    }

    data class Item(val receivedAt: String, val description: String, val status: Status)

    private fun receiptFile(context: Context) = AtomicFile(File(context.noBackupFilesDir, "feedback-receipt"))

    fun hasReceipt(context: Context): Boolean = receiptFile(context).baseFile.isFile

    // 只在现有反馈提交的 IO 队列上创建；查询不创建凭据，也不使用诊断安装标识。
    fun receiptHash(context: Context): String {
        val file = receiptFile(context)
        val token = if (file.baseFile.isFile) {
            file.readFully().decodeToString()
        } else {
            ByteArray(32).apply { SecureRandom().nextBytes(this) }.toHex().also { file.writeText(it) }
        }
        return hash(token)
    }

    fun load(context: Context, uploadEndpoint: String): List<Item> {
        val file = receiptFile(context)
        if (!file.baseFile.isFile) return emptyList()
        val url = URL(uploadEndpoint.substringBeforeLast('/') + "/feedback")
        check(url.protocol == "https")
        val connection = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 5000
            readTimeout = 5000
            instanceFollowRedirects = false
            useCaches = false
            setRequestProperty("Authorization", "Bearer ${file.readFully().decodeToString()}")
        }
        try {
            if (connection.responseCode != HttpURLConnection.HTTP_OK) throw IOException("反馈进度不可用")
            return parse(connection.inputStream.bufferedReader().use { it.readText() })
        } finally {
            connection.disconnect()
        }
    }

    internal fun parse(body: String): List<Item> {
        val response = JSONObject(body)
        if (!response.getBoolean("success")) throw IOException("反馈进度不可用")
        val items = response.getJSONObject("data").getJSONArray("items")
        return buildList {
            for (index in 0 until items.length()) {
                val row = items.getJSONObject(index)
                val status = Status.entries.firstOrNull { it.wireValue == row.optString("feedback_status") } ?: continue
                add(Item(row.getString("received_at"), row.getString("user_description"), status))
            }
        }
    }

    internal fun hash(token: String): String =
        MessageDigest.getInstance("SHA-256").digest(token.toByteArray()).toHex()

    private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }
}
