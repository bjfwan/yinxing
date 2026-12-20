export const PAGE_SIZE = 5

const TAG_PATTERN = /^v\d+\.\d+\.\d+$/

function normalizePageNumber(value) {
  const page = Number.parseInt(String(value), 10)
  return Number.isFinite(page) && page > 0 ? page : 1
}

export function filterReleases(items, query) {
  const term = query.trim().toLowerCase()
  return term ? items.filter(item => item.textContent.toLowerCase().includes(term)) : items
}

export function paginateReleases(releases, requestedPage, pageSize = PAGE_SIZE) {
  const safePageSize = Math.max(1, Number.parseInt(String(pageSize), 10) || PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(releases.length / safePageSize))
  const page = Math.min(normalizePageNumber(requestedPage), totalPages)
  const start = (page - 1) * safePageSize

  return {
    page,
    totalPages,
    items: releases.slice(start, start + safePageSize),
  }
}

export function paginationTokens(totalPages, currentPage) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1])
  const ordered = [...pages].filter(page => page >= 1 && page <= totalPages).sort((a, b) => a - b)
  const tokens = []

  ordered.forEach((page, index) => {
    if (index > 0 && page - ordered[index - 1] > 1) tokens.push("ellipsis")
    tokens.push(page)
  })

  return tokens
}

function stripMarkdown(value) {
  return value
    .replace(/^[-*+]\s+/, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .trim()
}

export function extractReleaseSummary(body) {
  if (typeof body !== "string") return "查看本次版本的完整发布说明。"

  const summary = body
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#"))
    .map(stripMarkdown)
    .find(line => (
      line &&
      !/^银杏 v\d+\.\d+\.\d+ 发布$/i.test(line) &&
      // 跳过发布说明的固定前言（发布日期 / 代码基线 / 源码范围说明），
      // 摘要应该落在「本版概括」正文，而不是“发布日期：2026-11-01”。
      !/^发布日期[:：]/i.test(line) &&
      !/^代码基线[:：]/i.test(line) &&
      !/^说明[:：]/i.test(line) &&
      !/^源码范围[:：]/i.test(line) &&
      !/^(发布信息|更新内容|主要更新|兼容性说明|验证|版本|版本号|系统要求|APK)[:：]?/i.test(line)
    ))

  if (!summary) return "查看本次版本的完整发布说明。"
  return summary.length > 96 ? `${summary.slice(0, 95)}…` : summary
}

function releaseTitle(name, tag) {
  if (typeof name !== "string") return "版本更新"

  const cleaned = name
    .replace(tag, "")
    .replace(/银杏|发布/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim()

  return cleaned || "版本更新"
}

function releaseDate(release) {
  // 正文明确标注的发布日可能与 GitHub 的 UTC 日期不同。
  const date = typeof release.body === "string"
    ? release.body.match(/^发布日期[:：][ \t]*(?:\*\*)?(\d{4}-\d{2}-\d{2})\b/m)?.[1]
    : null
  return date && Number.isFinite(Date.parse(date)) ? date : release.published_at.slice(0, 10)
}

export function normalizeGitHubReleases(payload) {
  if (!Array.isArray(payload)) return []

  return payload
    .filter(release => (
      release &&
      release.draft !== true &&
      release.prerelease !== true &&
      typeof release.tag_name === "string" &&
      TAG_PATTERN.test(release.tag_name) &&
      Array.isArray(release.assets) &&
      release.assets.some(asset => asset?.name === "app-release.apk") &&
      typeof release.published_at === "string" &&
      /^\d{4}-\d{2}-\d{2}/.test(release.published_at) &&
      Number.isFinite(Date.parse(release.published_at))
    ))
    .map(release => {
      const tag = release.tag_name
      const date = releaseDate(release)
      return {
        tag,
        title: releaseTitle(release.name, tag),
        summary: extractReleaseSummary(release.body),
        publishedAt: release.published_at,
        date,
        displayDate: date.replaceAll("-", "."),
        downloadUrl: `https://github.com/bjfwan/yinxing/releases/download/${tag}/app-release.apk`,
        detailUrl: `https://github.com/bjfwan/yinxing/releases/tag/${tag}`,
      }
    })
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
}

// 清单可能先于官网包更新。仅当本站版本仍是最新时才使用官网线路。
export function buildReleaseHistory(payload, siteTag, localNotes = new Set()) {
  const releases = normalizeGitHubReleases(payload)
  if (!releases.length || releases.length !== payload.length ||
      new Set(releases.map(release => release.tag)).size !== releases.length) return []
  return releases.map((release, index) => {
    const current = index === 0
    const local = current && release.tag === siteTag
    return {
      ...release,
      current,
      downloadUrl: local ? "./app-release.apk" : release.downloadUrl,
      downloadName: local ? "银杏.apk" : null,
      detailUrl: localNotes.has(release.tag) ? `./release/${release.tag}.md` : release.detailUrl,
    }
  })
}

function escapeHTML(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;")
}

export function downloadAttributes(release) {
  const name = release.downloadName ? ` download="${escapeHTML(release.downloadName)}"` : ""
  return `href="${escapeHTML(release.downloadUrl)}"${name}`
}

// editorialHTML 仅来自本站同标签的 .release-content，保留人工摘要和要点。
// 新标签从清单读取纯文本，链接只由上面的版本模型生成。
export function renderReleaseCard(release, editorialHTML) {
  const content = editorialHTML ?? `<div class="release-content">
              <h3><span>${escapeHTML(release.tag)}</span> ${escapeHTML(release.title)}</h3>
              <p>${escapeHTML(release.summary)}</p>
            </div>`
  const status = release.current ? '\n              <span class="release-status">当前版本</span>' : ""
  const external = release.detailUrl.startsWith("./") ? "" : ' target="_blank" rel="noopener noreferrer"'
  return `        <li>
          <article class="release-entry${release.current ? " release-entry-current" : ""}">
            <div class="release-meta">
              <time datetime="${release.date}">${release.displayDate}</time>${status}
            </div>
            ${content}
            <div class="release-actions">
              <a class="release-download" ${downloadAttributes(release)}>下载 APK</a>
              <a href="${escapeHTML(release.detailUrl)}"${external}>完整说明</a>
            </div>
          </article>
        </li>`
}

function makeElement(tagName, className, text) {
  const element = document.createElement(tagName)
  element.className = className
  element.textContent = text
  return element
}

function updateLatestRelease(release) {
  document.querySelectorAll("[data-latest-version]").forEach(element => {
    element.textContent = release.tag
  })

  document.querySelectorAll("[data-latest-date]").forEach(element => {
    element.textContent = release.displayDate
    element.dateTime = release.date
  })

  document.querySelectorAll("[data-latest-download]").forEach(element => {
    element.href = release.downloadUrl
    if (release.downloadName) element.download = release.downloadName
    else element.removeAttribute("download")
  })
}

function readLocation() {
  const params = new URL(window.location.href).searchParams
  return { page: normalizePageNumber(params.get("page")), query: (params.get("q") ?? "").slice(0, 80) }
}

function writeLocation({ page, query }, replace = false) {
  const url = new URL(window.location.href)
  if (page === 1) url.searchParams.delete("page")
  else url.searchParams.set("page", String(page))
  if (query) url.searchParams.set("q", query)
  else url.searchParams.delete("q")
  url.hash = "all-releases"
  if (replace) window.history.replaceState({ page }, "", url)
  else window.history.pushState({ page }, "", url)
}

function paginationButton(label, page, currentPage, onSelect, disabled = false) {
  const button = makeElement("button", "pagination-button", label)
  button.type = "button"
  button.disabled = disabled
  if (page === currentPage) button.setAttribute("aria-current", "page")
  button.addEventListener("click", () => onSelect(page))
  return button
}

function initReleaseHistory() {
  const list = document.querySelector("[data-release-list]")
  const pagination = document.querySelector("[data-release-pagination]")
  const paginationShell = document.querySelector("[data-pagination-shell]")
  const pageStatus = document.querySelector("[data-release-page-status]")
  const pageSize = document.querySelector("[data-release-page-size]")
  const releaseCount = document.querySelector("[data-release-count]")
  const syncStatus = document.querySelector("[data-release-sync]")
  const retry = document.querySelector("[data-retry]")
  const search = document.querySelector(".release-search input")
  const filterResult = document.querySelector("[data-filter-result]")

  if (!list || !pagination || !paginationShell || !pageStatus) return

  const siteTag = document.querySelector("[data-latest-version]")?.textContent.trim()
  const summaries = new Map()
  const localNotes = new Set()
  for (const item of list.children) {
    const content = item.querySelector(".release-content")
    const tag = content?.querySelector("h3 span")?.textContent.trim()
    if (!tag || !TAG_PATTERN.test(tag)) continue
    summaries.set(tag, content.outerHTML)
    if (item.querySelector(`a[href="./release/${tag}.md"]`)) localNotes.add(tag)
  }

  const state = {
    releases: [...list.children],
    ...readLocation(),
  }

  const render = ({ moveToList = false } = {}) => {
    const matches = filterReleases(state.releases, state.query)
    const result = paginateReleases(matches, state.page)
    if (filterResult) {
      filterResult.textContent = !state.query.trim() ? "" : matches.length
        ? `找到 ${matches.length} 个版本` : "没有匹配的版本，试试其他关键词或清空搜索。"
    }
    state.page = result.page
    list.replaceChildren(...result.items)
    if (releaseCount) releaseCount.textContent = String(state.releases.length)
    if (pageSize) pageSize.textContent = state.releases.length > PAGE_SIZE ? `每页显示 ${PAGE_SIZE} 个` : "当前显示全部版本"
    pageStatus.textContent = `第 ${result.page} 页，共 ${result.totalPages} 页`
    paginationShell.hidden = result.totalPages === 1
    pagination.replaceChildren()

    const selectPage = page => {
      if (page === state.page) return
      state.page = page
      writeLocation(state)
      render({ moveToList: true })
    }

    pagination.append(paginationButton("上一页", result.page - 1, result.page, selectPage, result.page === 1))
    paginationTokens(result.totalPages, result.page).forEach(token => {
      if (token === "ellipsis") {
        pagination.append(makeElement("span", "pagination-ellipsis", "…"))
      } else {
        pagination.append(paginationButton(String(token), token, result.page, selectPage))
      }
    })
    pagination.append(paginationButton("下一页", result.page + 1, result.page, selectPage, result.page === result.totalPages))

    if (moveToList) {
      document.getElementById("all-releases")?.scrollIntoView({ block: "start" })
      const firstEntry = list.querySelector(".release-entry")
      firstEntry?.setAttribute("tabindex", "-1")
      firstEntry?.focus({ preventScroll: true })
    }
  }

  if (search) {
    search.parentElement.hidden = false
    search.value = state.query
    search.addEventListener("input", () => {
      state.page = 1
      state.query = search.value
      render()
      writeLocation(state, true)
    })
  }
  render()

  window.addEventListener("popstate", () => {
    Object.assign(state, readLocation())
    if (search) search.value = state.query
    render()
  })

  async function syncReleases() {
    if (retry) retry.hidden = true
    if (syncStatus) syncStatus.textContent = "正在同步发布记录。"
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const response = await fetch("./releases.json", { cache: "no-cache", signal: controller.signal })
      if (!response.ok) throw new Error(`Release manifest request failed: ${response.status}`)
      const releases = buildReleaseHistory(await response.json(), siteTag, localNotes)
      if (!releases.length) throw new Error("Release manifest was empty or invalid")

      const template = document.createElement("template")
      template.innerHTML = releases.map(release => renderReleaseCard(release, summaries.get(release.tag))).join("")
      state.releases = [...template.content.children]
      updateLatestRelease(releases[0])
      if (syncStatus) {
        syncStatus.textContent = "已同步发布记录。"
        delete syncStatus.dataset.syncError
      }
      render()
    } catch (error) {
      if (syncStatus) {
        syncStatus.textContent = "暂时无法同步，当前显示网站内保存的发布记录。"
        syncStatus.dataset.syncError = error instanceof Error ? error.message : "unknown_error"
      }
      if (retry) retry.hidden = false
    } finally {
      clearTimeout(timer)
    }
  }
  retry?.addEventListener("click", syncReleases)
  syncReleases()
}

if (typeof document !== "undefined") initReleaseHistory()
