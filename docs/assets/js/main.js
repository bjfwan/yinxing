(() => {
  const header = document.querySelector(".site-header")
  const toggle = document.querySelector("[data-nav-toggle]")
  const nav = document.querySelector("#site-nav")
  const status = document.querySelector("[data-download-status]")
  const scrollProgress = document.querySelector("[data-scroll-progress] span")
  let animateActiveNav
  let animateNavMenu
  let animateViewerOpen
  let animateViewerClose
  let viewerTrigger
  let viewerClosing = false
  let scrollFrame = 0
  const updateScrollProgress = () => {
    scrollFrame = 0
    if (!scrollProgress) return
    header?.classList.toggle("is-scrolled", window.scrollY > 28)
    const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    scrollProgress.style.transform = `scaleX(${Math.min(1, window.scrollY / scrollable)})`
  }
  const requestScrollProgress = () => {
    if (!scrollProgress || scrollFrame) return
    scrollFrame = requestAnimationFrame(updateScrollProgress)
  }
  if (scrollProgress) {
    updateScrollProgress()
    window.addEventListener("scroll", requestScrollProgress, { passive: true })
    window.addEventListener("resize", requestScrollProgress)
  }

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

  // ---------- 真实界面图鉴：功能目录切换 + 截图放大查看 ----------
  const gallery = document.querySelector("[data-gallery]")
  if (gallery) {
    const items = [...gallery.querySelectorAll("[data-gallery-item]")]
    const galleryImage = gallery.querySelector("[data-gallery-image]")
    const galleryTitle = gallery.querySelector("[data-gallery-title]")
    const galleryDescription = gallery.querySelector("[data-gallery-description]")
    const galleryIndex = gallery.querySelector("[data-gallery-index]")
    const galleryOpen = gallery.querySelector("[data-gallery-open]")
    const dialog = document.querySelector("[data-gallery-viewer]")
    const dialogImage = dialog?.querySelector("[data-gallery-viewer-image]")
    const dialogCaption = dialog?.querySelector("[data-gallery-viewer-caption]")
    const dialogCount = dialog?.querySelector("[data-gallery-viewer-count]")
    const dialogPrevButton = dialog?.querySelector("[data-gallery-prev]")
    const dialogNextButton = dialog?.querySelector("[data-gallery-next]")
    const jumpButton = dialog?.querySelector("[data-gallery-jump]")
    let activeIndex = 0
    let dialogIndex = 0
    let galleryTrigger = null

    function setActive(index) {
      if (!items.length) return
      activeIndex = (index + items.length) % items.length
      const item = items[activeIndex]
      const title = item.dataset.title || "银杏功能界面"
      if (galleryImage) {
        galleryImage.src = item.dataset.src || ""
        galleryImage.alt = item.dataset.alt || title
      }
      if (galleryTitle) galleryTitle.textContent = title
      if (galleryDescription) galleryDescription.textContent = item.dataset.description || ""
      if (galleryIndex) galleryIndex.textContent = String(activeIndex + 1).padStart(2, "0")
      galleryOpen?.setAttribute("aria-label", "放大查看：" + title)
      items.forEach((entry, position) => entry.setAttribute("aria-pressed", String(position === activeIndex)))
    }

    setActive(0)
    items.forEach((item, index) => item.addEventListener("click", () => setActive(index)))

    function renderDialog(index) {
      if (!items.length) return
      dialogIndex = (index + items.length) % items.length
      const item = items[dialogIndex]
      const title = item.dataset.title || "银杏功能界面"
      if (dialogImage) {
        dialogImage.src = item.dataset.src || ""
        dialogImage.alt = item.dataset.alt || title
      }
      if (dialogCaption) dialogCaption.textContent = title
      if (dialogCount) dialogCount.textContent = "第 " + (dialogIndex + 1) + " / " + items.length + " 张"
      setActive(dialogIndex)
      if (jumpButton) {
        const targetIndex = Number(jumpButton.getAttribute("data-gallery-jump"))
        jumpButton.disabled = dialogIndex === targetIndex
      }
    }

    if (dialog?.showModal) {
      galleryOpen?.addEventListener("click", () => {
        galleryTrigger = galleryOpen
        renderDialog(activeIndex)
        dialog.showModal()
      })
      dialogPrevButton?.addEventListener("click", () => renderDialog(dialogIndex - 1))
      dialogNextButton?.addEventListener("click", () => renderDialog(dialogIndex + 1))
      dialog.addEventListener("keydown", event => {
        if (event.key === "ArrowLeft") { event.preventDefault(); renderDialog(dialogIndex - 1) }
        else if (event.key === "ArrowRight") { event.preventDefault(); renderDialog(dialogIndex + 1) }
      })
      jumpButton?.addEventListener("click", () => {
        if (jumpButton.disabled) return
        renderDialog(Number(jumpButton.getAttribute("data-gallery-jump")))
        dialog.querySelector(".gallery-viewer-body")?.focus()
      })
      dialog.addEventListener("close", () => {
        if (galleryTrigger?.isConnected) galleryTrigger.focus({ preventScroll: true })
      })
      dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close()
      })
    }
  }  // ---------- 微信视频悬浮胶囊（Hero 装饰性演示，自动循环播放） ----------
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
