(() => {
  const header = document.querySelector(".site-header")
  const toggle = document.querySelector("[data-nav-toggle]")
  const nav = document.querySelector("#site-nav")
  const status = document.querySelector("[data-download-status]")
  let animateActiveNav
  let animateNavMenu
  let animateViewerOpen
  let animateViewerClose
  let viewerTrigger
  let viewerClosing = false

  if (header && nav && toggle) {
    const isOpen = () => toggle.getAttribute("aria-expanded") === "true"
    const setOpen = open => {
      if (isOpen() === open) return
      toggle.setAttribute("aria-expanded", String(open))
      toggle.setAttribute("aria-label", open ? "关闭导航" : "打开导航")
      if (open) animateNavMenu?.()
    }
    toggle.hidden = false
    header.classList.add("nav-ready")
    toggle.addEventListener("click", () => setOpen(!isOpen()))
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && isOpen()) {
        setOpen(false)
        toggle.focus()
      }
    })
    document.addEventListener("focusin", event => {
      if (!nav.contains(event.target) && event.target !== toggle) setOpen(false)
    })
    document.addEventListener("click", event => {
      if (!toggle.contains(event.target)) setOpen(false)
    })
    window.matchMedia("(max-width: 959px)").addEventListener?.("change", () => setOpen(false))

    if ("IntersectionObserver" in window) {
      const links = [...nav.querySelectorAll('a[href^="#"]')]
      const sections = links.map(link => document.querySelector(link.hash))
      let activeIndex = -1
      // Observe one horizontal line just below the header in either orientation.
      let observer
      const watchSections = () => {
        observer?.disconnect()
        const height = window.innerHeight
        const mark = Math.min(height - 1, header.offsetHeight + Math.round(Math.min(height * .22, 160)))
        observer = new IntersectionObserver(() => {
          let active = 0
          sections.forEach((section, index) => {
            if (section && section.getBoundingClientRect().top <= mark + 1) active = index
          })
          if (active !== activeIndex) {
            activeIndex = active
            links.forEach((link, index) => {
              if (index === active) link.setAttribute("aria-current", "location")
              else link.removeAttribute("aria-current")
            })
            animateActiveNav?.(links[active])
          }
        }, { rootMargin: `-${mark}px 0px -${height - mark - 1}px 0px` })
        sections.forEach(section => { if (section) observer.observe(section) })
      }
      watchSections()
      window.addEventListener("resize", watchSections)
    }
  }

  if (status) {
    let timer
    document.addEventListener("click", event => {
      if (event.defaultPrevented || !event.target.closest('a[download][href="./app-release.apk"]')) return
      status.textContent = "已请求下载，请在浏览器的下载列表查看。"
      clearTimeout(timer)
      timer = setTimeout(() => { status.textContent = "" }, 4200)
    })
  }

  // ---------- Hero SHA-256 copy ----------
  const shaButton = document.querySelector("[data-copy-sha]")
  if (shaButton) {
    const label = shaButton.querySelector("span")
    const originalLabel = label ? label.textContent : ""
    let resetTimer
    shaButton.addEventListener("click", async () => {
      const sha = shaButton.getAttribute("data-copy-sha") || ""
      let copied = false
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(sha)
          copied = true
        }
      } catch {
        copied = false
      }
      if (!copied) {
        const textarea = document.createElement("textarea")
        textarea.value = sha
        textarea.setAttribute("readonly", "")
        textarea.style.position = "fixed"
        textarea.style.opacity = "0"
        document.body.appendChild(textarea)
        textarea.select()
        try { copied = document.execCommand("copy") } catch { copied = false }
        document.body.removeChild(textarea)
      }
      if (!copied) return
      shaButton.setAttribute("data-copied", "true")
      if (label) label.textContent = "已复制 SHA-256"
      clearTimeout(resetTimer)
      resetTimer = setTimeout(() => {
        shaButton.removeAttribute("data-copied")
        if (label) label.textContent = originalLabel
      }, 2400)
    })
  }

  // ---------- Generic screenshot viewer (family section's single large screenshot) ----------
  const viewer = document.querySelector("[data-screen-viewer]")
  if (viewer?.showModal) {
    const image = viewer.querySelector("img")
    const title = viewer.querySelector("#viewer-title")
    const closeViewer = () => {
      if (!viewer.open || viewerClosing) return
      if (!animateViewerClose) return viewer.close()
      viewerClosing = true
      animateViewerClose(() => {
        viewerClosing = false
        if (viewer.open) viewer.close()
      })
    }

    document.querySelectorAll("[data-view-screen]").forEach(link => {
      link.setAttribute("aria-haspopup", "dialog")
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        viewerTrigger = link
        const original = link.querySelector("img")
        title.textContent = original.alt
        image.alt = original.alt
        image.src = original.currentSrc || original.src
        viewerClosing = false
        viewer.showModal()
        viewer.querySelector(".viewer-body").scrollTop = 0
        animateViewerOpen?.()
      })
    })
    viewer.querySelector("form")?.addEventListener("submit", event => {
      if (!animateViewerClose) return
      event.preventDefault()
      closeViewer()
    })
    viewer.addEventListener("cancel", event => {
      if (!animateViewerClose) return
      event.preventDefault()
      closeViewer()
    })
    viewer.addEventListener("close", () => {
      viewerClosing = false
      if (viewerTrigger?.isConnected) viewerTrigger.focus({ preventScroll: true })
    })
    viewer.addEventListener("click", event => {
      if (event.target === viewer) closeViewer()
    })
  }

  // ---------- 真实界面图鉴：分段切换 + 弹窗翻阅（全 8 张循环） ----------
  const galleryGrid = document.querySelector("[data-gallery-grid]")
  if (galleryGrid) {
    const items = [...galleryGrid.querySelectorAll(".gallery-item")]
    const tabs = [...document.querySelectorAll("[data-gallery-tab]")]
    const dialog = document.querySelector("[data-gallery-viewer]")
    const dialogImage = dialog?.querySelector("[data-gallery-viewer-image]")
    const dialogCaption = dialog?.querySelector("[data-gallery-viewer-caption]")
    const dialogCount = dialog?.querySelector("[data-gallery-viewer-count]")
    const prevButton = dialog?.querySelector("[data-gallery-prev]")
    const nextButton = dialog?.querySelector("[data-gallery-next]")
    const jumpButton = dialog?.querySelector("[data-gallery-jump]")
    let currentIndex = 0
    let galleryTrigger = null

    function applyFilter(group) {
      items.forEach(item => {
        const matches = group === "all" ? item.hasAttribute("data-gallery-all") : item.dataset.galleryGroup === group
        item.hidden = !matches
      })
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => {
        tabs.forEach(other => { other.setAttribute("aria-selected", "false"); other.tabIndex = -1 })
        tab.setAttribute("aria-selected", "true")
        tab.tabIndex = 0
        applyFilter(tab.dataset.galleryTab)
      })
      tab.tabIndex = index === 0 ? 0 : -1
      tab.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
        event.preventDefault()
        let nextIndex = index
        if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length
        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length
        if (event.key === "Home") nextIndex = 0
        if (event.key === "End") nextIndex = tabs.length - 1
        tabs[nextIndex].focus()
        tabs[nextIndex].click()
      })
    })
    applyFilter("all")

    function renderDialog(index) {
      if (!items.length) return
      currentIndex = (index + items.length) % items.length
      const item = items[currentIndex]
      const sourceImage = item.querySelector("img")
      if (dialogImage) {
        dialogImage.src = sourceImage.currentSrc || sourceImage.src
        dialogImage.alt = sourceImage.alt
      }
      if (dialogCaption) dialogCaption.textContent = item.querySelector("span")?.textContent ?? ""
      if (dialogCount) dialogCount.textContent = `第 ${currentIndex + 1} / ${items.length} 张`
      if (jumpButton) {
        const targetIndex = Number(jumpButton.getAttribute("data-gallery-jump"))
        jumpButton.disabled = currentIndex === targetIndex
      }
    }

    if (dialog?.showModal) {
      items.forEach((item, index) => {
        item.setAttribute("aria-haspopup", "dialog")
        item.addEventListener("click", () => {
          galleryTrigger = item
          renderDialog(index)
          dialog.showModal()
        })
      })
      prevButton?.addEventListener("click", () => renderDialog(currentIndex - 1))
      nextButton?.addEventListener("click", () => renderDialog(currentIndex + 1))
      dialog.addEventListener("keydown", event => {
        if (event.key === "ArrowLeft") { event.preventDefault(); renderDialog(currentIndex - 1) }
        else if (event.key === "ArrowRight") { event.preventDefault(); renderDialog(currentIndex + 1) }
      })
      jumpButton?.addEventListener("click", () => {
        if (jumpButton.disabled) return
        renderDialog(Number(jumpButton.getAttribute("data-gallery-jump")))
        // 跳转后按钮会被禁用，浏览器会把焦点甩到 body，方向键就失灵了，这里手动接回弹窗内
        dialog.querySelector(".gallery-viewer-body")?.focus()
      })
      dialog.addEventListener("close", () => {
        if (galleryTrigger?.isConnected) galleryTrigger.focus({ preventScroll: true })
      })
      dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close()
      })
    } else {
      items.forEach(item => { item.hidden = false })
    }
  }

  // ---------- 先试试看：互动迷你桌面沙盒（纯前端演示，不是真机截图） ----------
  const sandboxMount = document.querySelector("[data-sandbox-mount]")
  if (sandboxMount) buildSandbox(sandboxMount)

  function buildSandbox(root) {
    const CONTACTS = ["女儿", "儿子", "张医生"]
    const APPS = [
      { label: "微信", icon: "M4 12a8 8 0 1 1 7 7.94V21l-2.6-1.56A8 8 0 0 1 4 12Z" },
      { label: "电话", icon: "M6 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2Z" },
      { label: "相机", icon: "M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm8 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" },
      { label: "健康", icon: "M12 20S4 15 4 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20Z" }
    ]
    const SCALE = { standard: 1, large: 1.25, xlarge: 1.5 }

    const demo = document.createElement("section")
    demo.className = "sandbox-demo"
    demo.setAttribute("aria-label", "先试试看互动演示")

    const controls = document.createElement("div")
    controls.className = "sandbox-controls"

    function controlGroup(labelText, options, defaultValue, onSelect) {
      const group = document.createElement("div")
      group.className = "sandbox-control-group"
      const span = document.createElement("span")
      span.textContent = labelText
      const row = document.createElement("div")
      row.className = "sandbox-control-row"
      row.setAttribute("role", "group")
      row.setAttribute("aria-label", labelText)
      const buttons = options.map(option => {
        const button = document.createElement("button")
        button.type = "button"
        button.textContent = option.label
        button.setAttribute("aria-pressed", String(option.value === defaultValue))
        button.addEventListener("click", () => {
          buttons.forEach(other => other.setAttribute("aria-pressed", "false"))
          button.setAttribute("aria-pressed", "true")
          onSelect(option.value)
        })
        row.appendChild(button)
        return button
      })
      group.appendChild(span)
      group.appendChild(row)
      return group
    }

    const phone = document.createElement("div")
    phone.className = "sandbox-phone"
    const screen = document.createElement("div")
    screen.className = "sandbox-screen"
    screen.dataset.weather = "shown"

    const logo = document.createElement("button")
    logo.type = "button"
    logo.className = "sandbox-logo"
    logo.textContent = "银杏"
    logo.setAttribute("aria-label", "银杏徽标，双击或按回车进入家属设置演示")

    const statusLine = document.createElement("div")
    statusLine.className = "sandbox-statusline"
    const time = document.createElement("span")
    time.className = "sandbox-time"
    time.textContent = "14:46"
    const weather = document.createElement("span")
    weather.className = "sandbox-weather"
    weather.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H6a4 4 0 0 1-1-7.87A5.5 5.5 0 0 1 15.9 9H16a4 4 0 0 1 1.5 7.7"/></svg><span>多云 18&deg;</span>'
    statusLine.appendChild(time)
    statusLine.appendChild(weather)

    const cardsWrap = document.createElement("div")
    cardsWrap.className = "sandbox-cards"
    function renderCards(count) {
      cardsWrap.dataset.count = String(count)
      cardsWrap.innerHTML = ""
      CONTACTS.slice(0, count).forEach(name => {
        const card = document.createElement("div")
        card.className = "sandbox-card"
        const avatar = document.createElement("span")
        avatar.className = "sandbox-card-avatar"
        avatar.textContent = name.slice(0, 1)
        const nameEl = document.createElement("span")
        nameEl.className = "sandbox-card-name"
        nameEl.textContent = name
        card.appendChild(avatar)
        card.appendChild(nameEl)
        cardsWrap.appendChild(card)
      })
    }
    renderCards(2)

    const appsWrap = document.createElement("div")
    appsWrap.className = "sandbox-apps"
    APPS.forEach(app => {
      const item = document.createElement("div")
      item.className = "sandbox-app"
      const icon = document.createElement("span")
      icon.className = "sandbox-app-icon"
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${app.icon}"/></svg>`
      const label = document.createElement("span")
      label.className = "sandbox-app-label"
      label.textContent = app.label
      item.appendChild(icon)
      item.appendChild(label)
      appsWrap.appendChild(item)
    })

    screen.appendChild(logo)
    screen.appendChild(statusLine)
    screen.appendChild(cardsWrap)
    screen.appendChild(appsWrap)
    phone.appendChild(screen)

    const fallbackLink = document.createElement("a")
    fallbackLink.href = "#family"
    fallbackLink.className = "sandbox-fallback-link"
    fallbackLink.textContent = "或点击这里进入家属设置"

    const note = document.createElement("p")
    note.className = "sandbox-note"
    note.textContent = "以下为简化演示，实际界面以真机为准。"

    controls.appendChild(controlGroup("卡片数量", [
      { label: "1 张卡片", value: 1 }, { label: "2 张卡片", value: 2 }, { label: "3 张卡片", value: 3 }
    ], 2, renderCards))
    controls.appendChild(controlGroup("字号", [
      { label: "标准", value: "standard" }, { label: "较大", value: "large" }, { label: "特大", value: "xlarge" }
    ], "standard", value => { screen.style.setProperty("--mini-scale", String(SCALE[value])) }))

    const weatherToggleGroup = document.createElement("div")
    weatherToggleGroup.className = "sandbox-toggle-row"
    const weatherLabel = document.createElement("span")
    weatherLabel.id = "sandbox-weather-toggle-label"
    weatherLabel.textContent = "收起天气"
    const weatherSwitch = document.createElement("button")
    weatherSwitch.type = "button"
    weatherSwitch.className = "sandbox-switch"
    weatherSwitch.setAttribute("role", "switch")
    weatherSwitch.setAttribute("aria-checked", "false")
    weatherSwitch.setAttribute("aria-labelledby", "sandbox-weather-toggle-label")
    weatherSwitch.addEventListener("click", () => {
      const next = weatherSwitch.getAttribute("aria-checked") !== "true"
      weatherSwitch.setAttribute("aria-checked", String(next))
      screen.dataset.weather = next ? "hidden" : "shown"
    })
    weatherToggleGroup.appendChild(weatherLabel)
    weatherToggleGroup.appendChild(weatherSwitch)
    controls.appendChild(weatherToggleGroup)
    controls.appendChild(note)

    demo.appendChild(controls)
    demo.appendChild(phone)
    root.appendChild(demo)
    root.appendChild(fallbackLink)

    // ---------- 双击（或触屏两次点击 300ms 内）徽标，弹出防误触确认框 ----------
    const overlay = document.createElement("div")
    overlay.className = "sandbox-dialog-overlay"
    overlay.hidden = true
    overlay.innerHTML = `
      <div class="sandbox-dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="sandbox-dialog-title">
        <div class="sandbox-dialog-head">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.32 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
          <strong id="sandbox-dialog-title">要进入家属设置吗？</strong>
        </div>
        <p>这里只是演示：真实产品里，这一步会打开字号、联系人和来电接听等设置。</p>
        <div class="sandbox-dialog-actions">
          <button type="button" class="sandbox-dialog-cancel">取消</button>
          <button type="button" class="sandbox-dialog-continue">继续</button>
        </div>
      </div>`
    root.appendChild(overlay)

    let dialogOpen = false
    let lastTriggerFocus = null
    function openSandboxDialog() {
      if (dialogOpen) return
      dialogOpen = true
      lastTriggerFocus = document.activeElement
      overlay.hidden = false
      overlay.querySelector(".sandbox-dialog-cancel").focus()
    }
    function closeSandboxDialog() {
      if (!dialogOpen) return
      dialogOpen = false
      overlay.hidden = true
      if (lastTriggerFocus?.focus) lastTriggerFocus.focus()
    }
    overlay.querySelector(".sandbox-dialog-cancel").addEventListener("click", closeSandboxDialog)
    overlay.querySelector(".sandbox-dialog-continue").addEventListener("click", closeSandboxDialog)
    overlay.addEventListener("click", event => { if (event.target === overlay) closeSandboxDialog() })
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && dialogOpen) closeSandboxDialog()
    })

    let lastTouchTap = 0
    logo.addEventListener("dblclick", openSandboxDialog)
    logo.addEventListener("touchend", () => {
      const now = Date.now()
      if (now - lastTouchTap < 300) openSandboxDialog()
      lastTouchTap = now
    })
    logo.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        openSandboxDialog()
      }
    })
  }

  // ---------- 微信视频悬浮胶囊（Hero 装饰性演示，自动循环播放） ----------
  const capsuleMount = document.querySelector("[data-wechat-capsule]")
  if (capsuleMount && typeof window.initWeChatCapsule === "function") {
    window.initWeChatCapsule(capsuleMount, { playback: "loop" })
  }

  if (!window.gsap) {
    document.documentElement.dataset.motion = "fallback"
    return
  }

  const { gsap, ScrollTrigger } = window
  if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger)
  document.documentElement.dataset.motion = `gsap-${gsap.version}`
  const media = gsap.matchMedia()
  let introduced = false

  media.add(
    {
      finePointer: "(hover: hover) and (pointer: fine)",
      reduceMotion: "(prefers-reduced-motion: reduce)"
    },
    context => {
      const { finePointer, reduceMotion } = context.conditions
      if (reduceMotion) return

      if (!introduced) {
        introduced = true
        gsap.timeline({ defaults: { duration: .5, ease: "power3.out" } })
          .from(".site-header .brand", { opacity: 0, y: -8, clearProps: "transform,opacity" }, 0)
          .from(".site-header .site-nav a", {
            opacity: 0, y: -6, stagger: .035, clearProps: "transform,opacity"
          }, .08)
          .from(".site-header .header-download", {
            opacity: 0, y: -7, clearProps: "transform,opacity"
          }, .12)
          .from("[data-hero-item]", {
            opacity: .3, y: 18, stagger: .075, clearProps: "transform,opacity"
          }, .16)
          .from("[data-hero-visual]", {
            autoAlpha: .45, scale: 1.02, duration: .78, clearProps: "transform,opacity"
          }, .12)
      }

      animateActiveNav = link => {
        if (!link) return
        gsap.fromTo(link, { y: -2 }, {
          y: 0, duration: .3, ease: "power2.out", overwrite: "auto", clearProps: "transform"
        })
      }
      animateNavMenu = () => {
        gsap.fromTo(nav.querySelectorAll("a"), { autoAlpha: 0, y: -7 }, {
          autoAlpha: 1, y: 0, duration: .26, stagger: .035, ease: "power2.out",
          overwrite: "auto", clearProps: "transform,opacity,visibility"
        })
      }
      if (viewer?.showModal) {
        animateViewerOpen = () => gsap.fromTo(viewer, { autoAlpha: 0, y: 10, scale: .99 }, {
          autoAlpha: 1, y: 0, scale: 1, duration: .28, ease: "power2.out",
          overwrite: "auto", clearProps: "transform,opacity,visibility"
        })
        animateViewerClose = complete => gsap.to(viewer, {
          autoAlpha: 0, y: 7, scale: .99, duration: .18, ease: "power2.in",
          overwrite: true,
          onComplete() {
            gsap.set(viewer, { clearProps: "transform,opacity,visibility" })
            complete()
          }
        })
      }

      const interactionCleanups = []
      if (finePointer && document.addEventListener) {
        const selector = 'a[href], button:not(:disabled), summary'
        const enter = event => {
          const target = event.target.closest?.(selector)
          if (!target || target.contains(event.relatedTarget)) return
          gsap.to(target, {
            y: target.matches("button, .button, .header-download") ? -2 : -1,
            duration: .18, ease: "power2.out", overwrite: "auto"
          })
        }
        const leave = event => {
          const target = event.target.closest?.(selector)
          if (!target || target.contains(event.relatedTarget)) return
          gsap.to(target, { y: 0, duration: .2, ease: "power2.out", overwrite: "auto" })
        }
        const press = event => {
          const target = event.target.closest?.(selector)
          if (target) gsap.to(target, { scale: .985, duration: .1, ease: "power1.out", overwrite: "auto" })
        }
        const release = event => {
          const target = event.target.closest?.(selector)
          if (target) gsap.to(target, { scale: 1, duration: .18, ease: "power2.out", overwrite: "auto" })
        }
        document.addEventListener("pointerover", enter)
        document.addEventListener("pointerout", leave)
        document.addEventListener("pointerdown", press)
        document.addEventListener("pointerup", release)
        document.addEventListener("pointercancel", release)
        interactionCleanups.push(() => {
          document.removeEventListener("pointerover", enter)
          document.removeEventListener("pointerout", leave)
          document.removeEventListener("pointerdown", press)
          document.removeEventListener("pointerup", release)
          document.removeEventListener("pointercancel", release)
        })
      }
      const cleanupInteractions = () => interactionCleanups.forEach(cleanup => cleanup())

      // Start on entry without hiding links or content while scripts and images load.
      let observer
      if (!("IntersectionObserver" in window)) {
        return () => { cleanupInteractions() }
      }
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const node = entry.target
          observer.unobserve(node)
          gsap.from(node.hasAttribute("data-reveal-group") ? node.children : node, {
            opacity: .42, y: 18, duration: .56, ease: "power2.out", stagger: .07,
            clearProps: "transform,opacity"
          })
        }
      })
      document.querySelectorAll("[data-reveal], [data-reveal-group]").forEach(node => {
        observer.observe(node)
      })
      return () => {
        observer.disconnect()
        cleanupInteractions()
        animateActiveNav = undefined
        animateNavMenu = undefined
        animateViewerOpen = undefined
        animateViewerClose = undefined
      }
    }
  )

  window.addEventListener("pagehide", event => {
    if (!event.persisted) media.revert()
  })
})()
