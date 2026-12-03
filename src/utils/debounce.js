/**
 * 函数节流 / 防抖工具（无第三方依赖）
 *
 * throttle：连续触发时每 wait 毫秒最多执行一次。
 *   - leading=true（默认）：首次触发立即执行，适合按钮防重复点击；
 *   - trailing=false（默认）：冷却期内的后续触发直接丢弃（即把"抖动点击"防抖掉），
 *     不会延迟补一次执行，避免提交类按钮在点完确认后又莫名执行一次。
 *   - 返回的函数带 .cancel() 可清除待执行/重置计时。
 *
 * debounce：连续触发只在停止 wait 毫秒后执行一次；immediate=true 时改为首次立即执行。
 *   适合搜索输入等场景，也一并导出备用。
 */

export function throttle(fn, wait = 1000, { leading = true, trailing = false } = {}) {
  let lastCall = 0
  let timer = null
  let lastArgs = null
  let lastThis = null

  const invoke = (ctx, args) => {
    lastCall = Date.now()
    fn.apply(ctx, args)
  }

  function throttled(...args) {
    const now = Date.now()
    lastArgs = args
    lastThis = this

    // 从未执行过：按 leading 决定首次是否立即执行
    if (!lastCall) {
      if (leading) {
        invoke(this, args)
      } else if (trailing) {
        timer = setTimeout(() => {
          timer = null
          invoke(lastThis, lastArgs)
        }, wait)
      }
      return
    }

    const remain = wait - (now - lastCall)
    if (remain <= 0) {
      // 冷却期已过，立即执行
      if (timer) { clearTimeout(timer); timer = null }
      invoke(this, args)
    } else if (trailing && !timer) {
      // 需要补尾调用时，安排一次延迟执行
      timer = setTimeout(() => {
        timer = null
        lastCall = Date.now()
        invoke(lastThis, lastArgs)
      }, remain)
    }
    // 冷却期内的其他触发直接丢弃（防抖效果）
  }

  throttled.cancel = () => {
    if (timer) { clearTimeout(timer); timer = null }
    lastCall = 0
    lastArgs = null
    lastThis = null
  }
  return throttled
}

export function debounce(fn, wait = 300, immediate = false) {
  let timer = null

  function debounced(...args) {
    const callNow = immediate && !timer
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      if (!immediate) fn.apply(this, args)
    }, wait)
    if (callNow) fn.apply(this, args)
  }

  debounced.cancel = () => {
    if (timer) { clearTimeout(timer); timer = null }
  }
  return debounced
}
