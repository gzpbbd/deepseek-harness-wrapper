/* deepseek-harness-wrapper mobile runtime (injected into dsh index.html).
   Runs before the dsh bundle mounts; it tags the viewport class and waits
   for the dsh UI before applying DOM patches (M4 fills those in). */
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

  // Wait for the dsh shell to mount, then run DOM adaptations. The shell is
  // a Cordis plugin tree, so readiness is observed rather than assumed.
  var root = document.getElementById('root')
  var attempts = 0
  var timer = setInterval(function () {
    attempts += 1
    if (attempts > 200) {
      clearInterval(timer)
      return
    }
    if (!root || root.childElementCount === 0) return
    clearInterval(timer)
    if (isNarrow()) {
      // M4: hamburger drawer, full-screen details, keyboard handling.
    }
  }, 100)
})()
