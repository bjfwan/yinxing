/*
 * 银杏 · 微信视频悬浮胶囊 —— 官网装饰性演示脚本
 * ------------------------------------------------------------
 * 纯原生 JS，不依赖任何框架/库。对外只暴露一个入口函数：
 *
 *   initWeChatCapsule(container, options?)
 *
 * 用法（宿主页面接入时）：
 *   1. 在页面里放一个空容器：<div id="hero-capsule-slot"></div>
 *   2. 引入 capsule.css 和 capsule.js
 *   3. 调用：
 *        const capsule = initWeChatCapsule(
 *          document.getElementById('hero-capsule-slot'),
 *          { playback: 'loop' } // 或 'visible'，见下方 options 说明
 *        );
 *      initWeChatCapsule 会把胶囊的完整 DOM 结构插入该容器内部，
 *      并立即开始播放（除非选择了 'visible' 模式，见下）。
 *   4. 如果要提前销毁（比如页面组件卸载），调用 capsule.destroy()。
 *
 * options：
 *   - playback: 'loop'（默认）—— 自动循环播放完整小剧场，不等待任何交互。
 *               官网访客不会主动触发微信通话，所以必须自己演给访客看。
 *     playback: 'visible'      —— 用 IntersectionObserver 懒播放：容器
 *               进入视口前保持"圆点"静止，进入视口后才播放一遍完整剧场，
 *               播完之后保持在"视频邀请已发出 / 已接通"附近的终态，不收回、
 *               不再重复，离开视口再次进入也不会重播（避免访客反复滚动时
 *               画面一直抢注意力）。如果想要"每次进入视口都重播"，把下面
 *               IntersectionObserver 回调里的 `hasPlayedOnce` 判断去掉即可。
 *
 * 剧情时间线（对应真实源码 WeChatVideoCallModels.kt / WeChatVideoCallController.kt /
 * VideoProgressRail.kt 里的真实文案和真实三段进度条逻辑，不是随便编的两帧跳接）：
 *
 *   1. 圆点 -> 展开
 *   2. 「正在找联系人」          三段进度条 第1段最亮（FIND）
 *   3. 「正在核对王阿姨」        三段进度条 第2段最亮（CHECK，联系人用占位称呼，不影射真人）
 *   4. 「在帮您拨视频」          三段进度条 第3段最亮（DIAL）
 *   5. 「正在确认视频」          进度条位置不变，仍是第3段最亮——这两步在真实产品里共享
 *      同一个进度条位置，只切换文字，这个细节必须还原，不能看起来像卡住了。
 *   6. 「视频邀请已发出，等待对方接听」—— 切到"观察中"模式：三段进度条整体隐藏（真实产品
 *      在这一步会把步骤条收起来），右侧按钮文案从"停止"同步切换成"停止观察"。
 *   7.（可选的收尾强反馈，默认开启）「已接通，正在为您打开免提」—— 这一帧的文案不是真实
 *      胶囊上出现过的原文（真实产品接通后胶囊会直接整体消失），但对应的是真实产品里
 *      "通话声音辅助"默认开启、接通后自动尝试开免提的那段真实逻辑
 *      （CallAudioStrategy.kt / WeChatIncomingAudioController.kt），所以不是瞎编，只是
 *      为了给官网演示一个更明确的收尾感而加的"示意"帧。停止按钮在这一帧淡出。
 *   8. 胶囊整体收回圆点 -> 淡出 -> 间隔 -> （loop 模式下）从头再来一遍。
 *
 * 无障碍 / 视觉舒适度：
 *   - 遵循 prefers-reduced-motion: reduce —— 检测到时只渲染"已接通"附近的静态终态
 *     （展开 + 已接通视觉 + 对勾 + 停止按钮已淡出），不跑任何定时器、不旋转、不循环。
 *   - 整个胶囊 aria-hidden="true"：这是纯装饰性动效，而且会无限循环自动播放，不应该让
 *     屏幕阅读器反复朗读"正在找联系人…正在核对王阿姨…"——纯视觉内容对屏幕阅读器用户
 *     没有实际信息量，反而会一直打断，所以直接整体隐藏，不用 role="status"/aria-live。
 *   - 剧场节奏整体放慢，没有闪烁，参考 App 内"动效可关闭"的克制调性。
 */

(function (global) {
  'use strict';

  // ---------- 文案 & 时间轴常量 ----------
  // 下面这些文案逐条对应真实源码（除标注"示意"的那一条），不是随便写的。

  var TEXT = {
    find: '正在找联系人',
    check: '正在核对王阿姨', // 占位称呼，不影射真实联系人
    dial: '在帮您拨视频',
    dialConfirm: '正在确认视频',
    observing: '视频邀请已发出，等待对方接听',
    connectedBrief: '已接通，正在为您打开免提' // 示意帧：映射真实的免提自动开启逻辑，非逐字复刻的胶囊原文
  };

  var STEP_LABEL = {
    find: '第1步 还剩2步',
    check: '第2步 还剩1步',
    dial: '最后一步',
    dialConfirm: '最后一步' // 和 dial 共享同一个进度条位置，细节必须一致
  };

  var BUTTON_LABEL = {
    running: '停止',
    observing: '停止观察'
  };

  // 各阶段停留时长（ms）。比 App 内真实时长整体放慢，照顾访客的观感节奏，没有闪烁。
  var TIMING = {
    dotAppear: 600, // 圆点淡入
    dotHold: 500, // 圆点停留
    expand: 480, // 圆点 -> 胶囊展开（对应 CSS 的 480ms 曲线）
    textFade: 140, // 文字交叉淡出再换字的半程时长
    stepFindHold: 1700, // 「正在找联系人」停留
    stepCheckHold: 1700, // 「正在核对王阿姨」停留
    stepDialHold: 1500, // 「在帮您拨视频」停留
    stepDialConfirmHold: 1500, // 「正在确认视频」停留（同一进度条位置）
    toObserving: 260, // 切到"观察中"模式的过渡（进度条收起+按钮文案切换）
    observingHold: 2600, // 「视频邀请已发出，等待对方接听」停留
    toConnectedBrief: 260, // 切到收尾强反馈帧的过渡
    connectedBriefHold: 1300, // 「已接通，正在为您打开免提」停留
    buttonFadeBeforeCollapse: 220, // 收回前，停止按钮先淡出
    collapse: 420, // 胶囊 -> 圆点收起（对应 CSS 的 420ms 曲线）
    dotFadeOut: 500, // 圆点淡出
    loopGap: 2200 // 淡出后，到下一轮开始前的间隔
  };

  // ---------- 小工具 ----------

  function prefersReducedMotion() {
    return (
      typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function el(tag, className, attrs) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, attrs[key]);
      });
    }
    return node;
  }

  function svg(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, attrs[key]);
      });
    }
    return node;
  }

  // ---------- DOM 构建 ----------
  // 这一整段对应 INTEGRATION_NOTES.md 里描述的"可复制的 HTML 片段"。
  // 用 JS 拼而不是写死字符串模板，方便将来按需增删节点；
  // 如果宿主页面想直接写死 HTML（不跑 JS 生成），抄 INTEGRATION_NOTES
  // 里给出的那段结构即可，className 完全对应下面这些。

  function buildCapsule() {
    var root = el('div', 'wx-capsule-root');

    var capsule = el('div', 'wx-capsule', {
      'data-phase': 'hidden', // hidden | dot | open
      'data-stage': 'progress', // progress | observing | connected
      'data-step': '1', // 1 | 2 | 3（仅 data-stage="progress" 时有意义，驱动三段进度条）
      'data-show-stop': 'false',
      // 纯装饰性循环动效，对屏幕阅读器没有实际信息量，整体隐藏，
      // 避免无限循环的文字反复打断朗读。
      'aria-hidden': 'true'
    });

    var content = el('div', 'wx-capsule-content');

    // 左侧图标：旋转环（SVG） + 叶子（SVG） + 对勾（SVG，初始隐藏）
    var icon = el('div', 'wx-capsule-icon');

    var ringSvg = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    var ringTrack = svg('circle', {
      class: 'wx-capsule-ring',
      cx: '12', cy: '12', r: '9.2',
      fill: 'none', 'stroke-width': '2.2'
    });
    var ringArc = svg('circle', {
      class: 'wx-capsule-ring-arc',
      cx: '12', cy: '12', r: '9.2',
      fill: 'none', 'stroke-width': '2.2',
      'stroke-dasharray': '18 39' // 一段弧，旋转起来像 App 内的进度环
    });
    ringSvg.appendChild(ringTrack);
    ringSvg.appendChild(ringArc);

    // 叶子：极简银杏叶轮廓，不追求像素级还原 App 图标
    var leafSvg = svg('svg', {
      class: 'wx-capsule-leaf',
      viewBox: '0 0 24 24',
      'aria-hidden': 'true'
    });
    var leafPath = svg('path', {
      d: 'M12 4.2c3.6 1.6 6.2 4.6 6.2 8.1 0 1.1-.3 2-1 2.7-1 1-2.6 1.1-3.8.3-.4 1.1-.5 2.3-.4 3.5l-1 .3c-.2-1.3-.1-2.6.3-3.8-1.3.6-2.8.4-3.7-.6-.7-.8-.9-1.8-.8-2.9C8 8.6 9.9 5.7 12 4.2z'
    });
    leafSvg.appendChild(leafPath);

    // 对勾：收尾强反馈帧（connected）时画出来
    var checkSvg = svg('svg', {
      class: 'wx-capsule-check',
      viewBox: '0 0 24 24',
      'aria-hidden': 'true'
    });
    var checkPath = svg('path', {
      class: 'wx-capsule-check-path',
      d: 'M6.5 12.5l3.6 3.6 7.4-8.4'
    });
    checkSvg.appendChild(checkPath);

    icon.appendChild(ringSvg);
    icon.appendChild(leafSvg);
    icon.appendChild(checkSvg);

    // 中间文案区：标题 + 三段进度条 + 步骤细节行
    var labels = el('div', 'wx-capsule-labels');

    var title = el('p', 'wx-capsule-title');
    var titleFade = el('span', 'wx-capsule-title-fade');
    titleFade.textContent = TEXT.find;
    title.appendChild(titleFade);

    // 三段胶囊细条式进度条（对应 VideoProgressRail.kt：三段圆角细条横排，
    // 当前段最亮、之前段次亮、未到达的段最暗，不用环形百分比或单一填充条）。
    var rail = el('div', 'wx-capsule-rail', { 'aria-hidden': 'true' });
    var railSegs = [1, 2, 3].map(function () {
      var seg = el('span', 'wx-capsule-rail-seg');
      rail.appendChild(seg);
      return seg;
    });

    var detail = el('p', 'wx-capsule-detail');
    var detailFade = el('span', 'wx-capsule-detail-fade');
    detailFade.textContent = STEP_LABEL.find;
    detail.appendChild(detailFade);

    labels.appendChild(title);
    labels.appendChild(rail);
    labels.appendChild(detail);

    // 右侧停止按钮（演示用，不绑定任何真实点击行为）
    var stopBtn = el('button', 'wx-capsule-stop', {
      type: 'button',
      tabindex: '-1',
      'aria-hidden': 'true'
    });
    var stopLabel = el('span', 'wx-capsule-stop-label');
    stopLabel.textContent = BUTTON_LABEL.running;
    stopBtn.appendChild(stopLabel);

    content.appendChild(icon);
    content.appendChild(labels);
    content.appendChild(stopBtn);
    capsule.appendChild(content);
    root.appendChild(capsule);

    return {
      root: root,
      capsule: capsule,
      titleFade: titleFade,
      detailFade: detailFade,
      railSegs: railSegs,
      stopLabel: stopLabel
    };
  }

  // ---------- 播放控制 ----------

  function createPlayer(nodes) {
    var capsule = nodes.capsule;
    var titleFade = nodes.titleFade;
    var detailFade = nodes.detailFade;
    var railSegs = nodes.railSegs;
    var stopLabel = nodes.stopLabel;
    var timers = [];
    var destroyed = false;

    function after(ms, fn) {
      var id = global.setTimeout(function () {
        if (destroyed) return;
        fn();
      }, ms);
      timers.push(id);
      return id;
    }

    function clearTimers() {
      timers.forEach(global.clearTimeout);
      timers = [];
    }

    // 轻量"交叉淡出再换字"效果，而不是真正逐字打字机（更克制、不抢注意力）。
    function crossfadeText(node, text) {
      node.setAttribute('data-fading', 'true');
      after(TIMING.textFade, function () {
        node.textContent = text;
        node.removeAttribute('data-fading');
      });
    }

    function setRailStep(step) {
      railSegs.forEach(function (seg, i) {
        var segIndex = i + 1;
        seg.classList.toggle('is-current', segIndex === step);
        seg.classList.toggle('is-done', segIndex < step);
      });
    }

    // 静态终态（reduced-motion 用）：展开、已接通附近的收尾帧、对勾都在，
    // 停止按钮已淡出（对应"马上要收起"的最终画面），不跑任何动画。
    function renderStaticFinalState() {
      capsule.setAttribute('data-phase', 'open');
      capsule.setAttribute('data-stage', 'connected');
      capsule.setAttribute('data-show-stop', 'false');
      titleFade.textContent = TEXT.connectedBrief;
      detailFade.textContent = '';
    }

    // 完整小剧场，见文件头注释里的 8 步时间线。
    //
    // holdAtEnd: false（默认，loop 模式用）—— 演完"收尾强反馈帧"后正常收回圆点、
    //   淡出，交给调用方决定是否接着再播一轮。
    //   true（'visible' 懒播放一次性模式用）—— 演到"视频邀请已发出，等待对方接听"
    //   （观察中，按钮已变成"停止观察"）就停住，不再往下演收尾帧，也不收回、
    //   不淡出，让访客滚到这里时能看到一个停留在"邀请已发出"的真实画面。
    function playOnce(onDone, holdAtEnd) {
      capsule.setAttribute('data-phase', 'hidden');
      capsule.setAttribute('data-stage', 'progress');
      capsule.setAttribute('data-step', '1');
      capsule.setAttribute('data-show-stop', 'false');
      titleFade.textContent = TEXT.find;
      detailFade.textContent = STEP_LABEL.find;
      stopLabel.textContent = BUTTON_LABEL.running;
      setRailStep(1);

      var t = 0;
      function at(ms, fn) {
        t += ms;
        after(t, fn);
      }

      // 1. 圆点淡入
      at(0, function () {
        capsule.setAttribute('data-phase', 'dot');
      });

      // 2. 停留后展开成胶囊，同时把停止按钮带出来（真实产品里 RUNNING 模式全程显示"停止"）
      at(TIMING.dotAppear + TIMING.dotHold, function () {
        capsule.setAttribute('data-phase', 'open');
        capsule.setAttribute('data-show-stop', 'true');
      });

      // 3. 「正在找联系人」停留
      at(TIMING.expand + TIMING.stepFindHold, function () {
        crossfadeText(titleFade, TEXT.check);
        crossfadeText(detailFade, STEP_LABEL.check);
        setRailStep(2);
      });

      // 4. 「正在核对王阿姨」停留
      at(TIMING.stepCheckHold, function () {
        crossfadeText(titleFade, TEXT.dial);
        crossfadeText(detailFade, STEP_LABEL.dial);
        setRailStep(3);
      });

      // 5. 「在帮您拨视频」停留
      at(TIMING.stepDialHold, function () {
        // 只切换文字，进度条位置不变——这是真实产品里容易被误解成"卡住"的细节，必须还原。
        crossfadeText(titleFade, TEXT.dialConfirm);
        crossfadeText(detailFade, STEP_LABEL.dialConfirm);
      });

      // 6. 「正在确认视频」停留，然后切到"观察中"模式
      at(TIMING.stepDialConfirmHold + TIMING.toObserving, function () {
        capsule.setAttribute('data-stage', 'observing');
        crossfadeText(titleFade, TEXT.observing);
        crossfadeText(detailFade, '');
        crossfadeText(stopLabel, BUTTON_LABEL.observing);
      });

      if (holdAtEnd) {
        // 停在"观察中，等待对方接听，按钮已变成停止观察"，不往下演收尾帧，
        // 也不收回、不淡出。
        at(TIMING.observingHold, function () {
          if (onDone) onDone();
        });
        return;
      }

      // 7.（可选收尾强反馈）「已接通，正在为您打开免提」——停止按钮在这一帧淡出
      at(TIMING.observingHold + TIMING.toConnectedBrief, function () {
        capsule.setAttribute('data-stage', 'connected');
        crossfadeText(titleFade, TEXT.connectedBrief);
        capsule.setAttribute('data-show-stop', 'false');
      });

      // 8. 收尾停留后，收回圆点 -> 淡出
      at(TIMING.connectedBriefHold, function () {
        capsule.setAttribute('data-phase', 'dot');
      });

      at(TIMING.collapse, function () {
        capsule.setAttribute('data-phase', 'hidden');
      });

      at(TIMING.dotFadeOut, function () {
        if (onDone) onDone();
      });
    }

    function loopForever() {
      playOnce(function () {
        after(TIMING.loopGap, loopForever);
      });
    }

    function start(mode) {
      if (prefersReducedMotion()) {
        renderStaticFinalState();
        return;
      }
      if (mode === 'once-hold') {
        // 播到"观察中"终态就停住，不往下演收尾帧，也不收回、不淡出。
        // 'visible' 懒播放模式用这个，避免访客好不容易滚到这里，画面却演完又自己消失。
        playOnce(null, true);
      } else if (mode === 'once') {
        playOnce();
      } else {
        loopForever();
      }
    }

    function destroy() {
      destroyed = true;
      clearTimers();
    }

    return { start: start, destroy: destroy, renderStaticFinalState: renderStaticFinalState };
  }

  // ---------- 对外入口 ----------

  function initWeChatCapsule(container, options) {
    if (!container) {
      throw new Error('initWeChatCapsule: container 不能为空');
    }
    var opts = options || {};
    var playback = opts.playback === 'visible' ? 'visible' : 'loop';

    var nodes = buildCapsule();
    container.appendChild(nodes.root);
    var player = createPlayer(nodes);

    var observer = null;
    var hasPlayedOnce = false;

    if (playback === 'visible' && !prefersReducedMotion() &&
        typeof global.IntersectionObserver === 'function') {
      // 懒播放：容器进入视口前保持圆点静止；进入视口后播放一遍，播到"观察中，
      // 等待对方接听"（按钮已变成"停止观察"）就停住，不收回、不淡出。
      // 想要"每次进入视口都重播"的话，把下面这行 hasPlayedOnce 相关判断删掉，
      // 并在 isIntersecting 为 false 时调用 player.destroy() + 重新 start('once-hold') 即可。
      nodes.capsule.setAttribute('data-phase', 'dot');
      observer = new global.IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && !hasPlayedOnce) {
              hasPlayedOnce = true;
              player.start('once-hold');
              if (observer) observer.disconnect();
            }
          });
        },
        { threshold: 0.4 }
      );
      observer.observe(container);
    } else {
      player.start(playback === 'visible' ? 'once-hold' : 'loop');
    }

    return {
      destroy: function () {
        player.destroy();
        if (observer) observer.disconnect();
        if (nodes.root.parentNode) nodes.root.parentNode.removeChild(nodes.root);
      }
    };
  }

  global.initWeChatCapsule = initWeChatCapsule;
})(typeof window !== 'undefined' ? window : this);
