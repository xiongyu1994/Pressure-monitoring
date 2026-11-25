// 打标 TCP 应答服务（对接金特镭 SeaCAD「变量文本 → 网络通讯」元素，说明书 4.8.4.5）
//
// 工作方式：打标软件标刻到网络通讯文本对象时，会作为 TCP 客户端向「IP + 端口号」
// （在打标软件的变量文本元素里配置，IP 填操作员电脑的局域网 IP）发起连接，
// 发送命令字符串后一直等待；本服务把暂存的打标文本回给它，软件收到后自动标刻。
//
// 应答文本格式（参考打标机实拍样例「36006,0.30,26,11,24,27,11,23,<二维码URL>」，
// 与一键打标 txt 的 9 行一一对应，按逗号拼接成一行）：
//   校验编号,整定压力,校验年(2位),月,日,下次校验年(2位),月,日,二维码内容
//
// 字段选择（推荐用法）：打标软件每个文本对象的「网络通讯」元素都有独立的「命令」字段，
// 命令里带 GETn（如 GET1、GET2...GET9）时，本服务只回第 n 段字段——
// 每个框位各自绑定一个元素、各填一个 GETn，即可一一对应，无需依赖模板的分割字符串配置；
// 命令里不带 GETn（或不发命令）时，回完整 9 段逗号行（兼容老模板的分割字符串用法）。
//
// 端口默认 3000（打标模板「网络通讯」元素里实际配置的端口号），可在 C 端控制台执行
//   localStorage.setItem('markTcpPort', '端口号')
// 后刷新页面修改（需与打标软件元素里配置的端口号一致）。

let stagedText = ''   // 当前暂存、等待打标软件请求的应答文本
let stagedCode = ''   // 暂存文本对应的校验编号（仅用于提示）
let server = null     // net.Server 实例
let listeningPort = 0 // 当前监听端口（0 = 未监听）
let lastReqAt = 0     // 最近一次收到打标软件请求的时间戳

const getNet = () => {
  try {
    return typeof window.require === 'function' ? window.require('net') : null
  } catch (e) {
    return null
  }
}

export const markTcpAvailable = () => !!getNet()
export const markTcpConfigPort = () => Number(localStorage.getItem('markTcpPort')) || 3000
export const markTcpInfo = () => ({ port: listeningPort, code: stagedCode, staged: !!stagedText, lastReqAt })

// 暂存本次要打标的文本，并确保应答服务在监听
// 返回 { ok, port, error }；浏览器环境（无 node net）返回 ok:false，前端降级只用 txt 文件模式
export const stageMarkText = (text, code) => {
  stagedText = text
  stagedCode = code || ''
  const n = getNet()
  if (!n) return Promise.resolve({ ok: false, port: 0, error: '当前运行环境不支持 TCP 服务（需在 Electron 客户端内使用）' })
  if (server) return Promise.resolve({ ok: true, port: listeningPort })
  const port = markTcpConfigPort()
  return new Promise((resolve) => {
    let settled = false
    const done = (r) => { if (!settled) { settled = true; resolve(r) } }
    const s = n.createServer()
    s.on('connection', (conn) => {
      let gotData = false
      const send = (text) => {
        lastReqAt = Date.now()
        // 说明书：不勾 Unicode 时收发均为 ASCII，结尾补换行便于软件按行读取
        if (!conn.destroyed) conn.write(Buffer.from(text + '\r\n', 'utf8'))
      }
      conn.on('data', (d) => {
        gotData = true
        const str = String(d)
        // 兼容一条连接上连续发多个命令（GET1/GET3/... 或逗号、换行分隔）
        const ms = [...str.matchAll(/GET\s*[-_=]?\s*(\d+)/gi)]
        if (ms.length && stagedText) {
          for (const m of ms) {
            const seg = stagedText.split(',')[Number(m[1]) - 1]
            send(seg !== undefined ? seg : '')
          }
        } else {
          // 命令里没有 GETn → 回完整 9 段行（兼容老模板分割字符串用法）
          send(stagedText)
        }
      })
      conn.on('error', () => {})
      // 兼容打标软件连接后不发命令、直接等应答的配置：建连后短暂延时主动应答一次
      setTimeout(() => { if (!gotData) send(stagedText) }, 500)
      // 空闲 30 秒自动断开，防止连接堆积
      conn.setTimeout(30000, () => { if (!conn.destroyed) conn.end() })
    })
    s.on('error', (e) => {
      server = null
      listeningPort = 0
      done({ ok: false, port, error: e.message })
    })
    s.listen(port, '0.0.0.0', () => {
      server = s
      listeningPort = port
      done({ ok: true, port })
    })
  })
}
