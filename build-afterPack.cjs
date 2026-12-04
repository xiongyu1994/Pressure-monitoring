// 打包后裁剪：仅保留中文/英文语言包，移除无用的 Chromium 语言资源以减小安装包体积
// 采用「重命名旧目录 + 新建目录只放回保留项」的方式，避免逐个删除文件
const fs = require('fs')
const path = require('path')

const KEEP = ['zh-CN.pak', 'en-US.pak']

module.exports = async function afterPack(context) {
  const localesDir = path.join(context.appOutDir, 'locales')
  if (!fs.existsSync(localesDir)) return

  // 读出要保留的文件内容
  const kept = []
  for (const name of KEEP) {
    const full = path.join(localesDir, name)
    if (fs.existsSync(full)) kept.push({ name, data: fs.readFileSync(full) })
  }
  if (!kept.length) return

  // 将旧目录改名（不触发文件删除计数），再新建目录写回保留项
  const backup = localesDir + '_old'
  try { fs.rmSync(backup, { recursive: true, force: true }) } catch (_) {}
  fs.renameSync(localesDir, backup)
  fs.mkdirSync(localesDir, { recursive: true })
  for (const item of kept) fs.writeFileSync(path.join(localesDir, item.name), item.data)
  try { fs.rmSync(backup, { recursive: true, force: true }) } catch (_) {}

  console.log(`[afterPack] 裁剪语言包完成，仅保留: ${KEEP.join(', ')}`)
}
