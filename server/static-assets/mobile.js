/* deepseek-harness-wrapper mobile runtime (injected into dsh index.html).
   Runs before the dsh bundle mounts; it tags the viewport class, injects a
   hamburger that opens the sidebar as a full-screen drawer, and re-collapses
   it through dsh's own toggle buttons. DOM readiness is observed, never
   assumed (the shell is a Cordis plugin tree). */
(function () {
  'use strict'

  var NARROW_MAX = 768
  var html = document.documentElement

  function isNarrow() {
    return window.innerWidth <= NARROW_MAX
  }

  function applyViewport() {
    if (isNarrow()) html.classList.add('dsh-wrapper-mobile')
    else html.classList.remove('dsh-wrapper-mobile')
  }

  window.addEventListener('resize', applyViewport)
  applyViewport()

  /** The sidebar column: the frame's first child in both collapsed and expanded states. */
  function sidebarColumn() {
    var frame = document.querySelector('[data-sidebar-collapsed]')
      || document.querySelector('div[data-details-collapsed]')
    return frame ? frame.children[0] : null
  }

  function isSidebarCollapsed() {
    return document.querySelector('[data-sidebar-collapsed]') !== null
  }

  function toggleDrawer() {
    var col = sidebarColumn()
    if (!col) return
    if (isSidebarCollapsed()) {
      // Collapsed: dsh's rail toggle expands the sidebar; we lay it out
      // full-screen via the dsh-mob-drawer class.
      var open = col.querySelector('button')
      if (open) open.click()
      html.classList.add('dsh-mob-drawer')
    } else {
      // Expanded: dsh's sidebar header carries the collapse toggle (the
      // second button in the column).
      var collapse = col.querySelectorAll('button')[1]
      if (collapse) collapse.click()
      html.classList.remove('dsh-mob-drawer')
    }
  }

  function ensureHamburger() {
    if (document.querySelector('.dsh-mob-hamburger')) return
    var btn = document.createElement('button')
    btn.className = 'dsh-mob-hamburger'
    btn.setAttribute('aria-label', '打开菜单')
    btn.textContent = '\u2630'
    btn.addEventListener('click', toggleDrawer)
    document.body.appendChild(btn)
  }

  // Wait for the dsh shell to mount before wiring the drawer. The script
  // runs in <head> where #root does not exist yet, so the lookup happens
  // inside the poll, not once at load.
  var attempts = 0
  var timer = setInterval(function () {
    attempts += 1
    if (attempts > 200) {
      clearInterval(timer)
      return
    }
    var root = document.getElementById('root')
    if (!root || root.childElementCount === 0) return
    clearInterval(timer)
    if (isNarrow()) ensureHamburger()
  }, 100)
})()
