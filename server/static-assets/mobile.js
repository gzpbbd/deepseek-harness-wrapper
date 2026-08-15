/* deepseek-harness-wrapper mobile runtime (injected into dsh index.html).
   Runs before the dsh bundle mounts. It tags the viewport class and mirrors
   the dsh sidebar state into the dsh-mob-drawer class so the CSS can lay the
   expanded sidebar out full-screen on phones. No injected buttons: the dsh
   icon rail stays visible and is the drawer entry point. DOM readiness is
   observed, never assumed (the shell is a Cordis plugin tree). */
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

  /** Mirror the frame's sidebar state into the drawer class. */
  function applyDrawerClass() {
    var collapsed = document.querySelector('[data-sidebar-collapsed]')
    if (collapsed === null) html.classList.add('dsh-mob-drawer')
    else html.classList.remove('dsh-mob-drawer')
  }

  // Wait for the dsh shell to mount, then watch the frame state.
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
    applyDrawerClass()
    var observer = new MutationObserver(applyDrawerClass)
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-sidebar-collapsed', 'data-details-collapsed'],
      subtree: true,
    })
  }, 100)
})()
