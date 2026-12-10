package com.yinxing.launcher.common.lobster

import org.json.JSONArray
import org.json.JSONObject

/** Diagnostic data only. No node handles, personal text, bounds, or action executor. */
data class LobsterFailureStructureNode(
    val index: Int, val parent: Int, val role: String, val flags: Int, val token: String,
    val targetExact: Boolean? = null, val queryExact: Boolean? = null,
) {
    internal fun toJson() = JSONObject().apply {
        put("index", index); put("parent", parent); put("role", role); put("flags", flags); put("token", token)
        targetExact?.let { put("target_exact", it) }; queryExact?.let { put("query_exact", it) }
    }
}

data class LobsterFailureStructure(
    val observationId: Long, val partial: Boolean, val truncationReason: String,
    val nodes: List<LobsterFailureStructureNode>,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("schema_version", 1); put("criteria_version", 1); put("observation_id", observationId)
        put("partial", partial); put("truncation_reason", truncationReason)
        put("nodes", JSONArray().apply { nodes.forEach { put(it.toJson()) } })
    }

    companion object {
        const val MAX_NODES = 128
        const val MAX_DEPTH = 24
        val roles: Set<String> = LobsterDiagnosticContract.structureRoles
        val tokens: Map<String, String> = LobsterDiagnosticContract.structureTokens
        private val reasons = LobsterDiagnosticContract.structureReasons
        private val graphKeys = setOf("schema_version", "criteria_version", "observation_id", "partial", "truncation_reason", "nodes")
        private val requiredNodeKeys = setOf("index", "parent", "role", "flags", "token")
        private val nodeKeys = requiredNodeKeys + setOf("target_exact", "query_exact")

        /** Unknown fields or malformed topology invalidate the entire structure, never silently retain them. */
        fun fromJson(json: JSONObject): LobsterFailureStructure? {
            if (json.keys().asSequence().toSet() != graphKeys || json.opt("schema_version") != 1 ||
                json.opt("criteria_version") != 1) return null
            val id = json.opt("observation_id") as? Number ?: return null
            if (id.toDouble() < 0 || id.toDouble() > 9_007_199_254_740_991.0 || id.toDouble() != id.toLong().toDouble()) return null
            val partial = json.opt("partial") as? Boolean ?: return null
            val reason = json.optString("truncation_reason")
            if (reason !in reasons || partial == (reason == "none")) return null
            val array = json.optJSONArray("nodes") ?: return null
            if (array.length() !in 1..MAX_NODES) return null
            val nodes = mutableListOf<LobsterFailureStructureNode>()
            val depths = mutableListOf<Int>()
            for (index in 0 until array.length()) {
                val node = array.optJSONObject(index) ?: return null
                val keys = node.keys().asSequence().toSet()
                if (!nodeKeys.containsAll(keys) || !keys.containsAll(requiredNodeKeys)) return null
                if (node.opt("index") != index) return null
                val parent = node.opt("parent") as? Int ?: return null
                if (if (index == 0) parent != -1 else parent !in 0 until index) return null
                val depth = if (index == 0) 0 else depths[parent] + 1
                if (depth > MAX_DEPTH) return null
                depths += depth
                val role = node.optString("role"); val token = node.optString("token")
                val flags = node.opt("flags") as? Int ?: return null
                if (role !in roles || token !in tokens || flags !in 0..255) return null
                if (listOf("target_exact", "query_exact").any { node.has(it) && node.opt(it) !is Boolean }) return null
                nodes += LobsterFailureStructureNode(index, parent, role, flags, token,
                    node.opt("target_exact") as? Boolean, node.opt("query_exact") as? Boolean)
            }
            return LobsterFailureStructure(id.toLong(), partial, reason, nodes)
        }
    }
}
