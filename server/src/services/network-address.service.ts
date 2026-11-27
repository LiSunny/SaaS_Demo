/**
 * network-address.service.ts — 探测本机可被手机访问的局域网 IPv4
 *
 * 背景：浏览器无法获知本机局域网 IP（只能拿到访问页面时用的那个 host），
 * 而「手机扫码打开同一页面」在本地开发时必须用局域网 IP（localhost 手机访问不了）。
 * 所以由服务端用 os.networkInterfaces() 探测，前端只负责拼装 URL。
 *
 * 正式环境不需要本模块 —— 前端会自行判定「当前域名手机已可达」，直接用当前 origin。
 */
import os from 'node:os'

/**
 * 虚拟网卡 / 隧道网卡：这些地址手机访问不到，直接排除。
 * 覆盖 Docker、VirtualBox、VMware、VPN（Tailscale/WireGuard/ZeroTier）、AirPlay 等。
 */
const VIRTUAL_IFACE =
  /(docker|bridge|vmnet|vboxnet|veth|virbr|utun|\btun\b|\btap\b|awdl|lladdr|\bwg\d|tailscale|zerotier|\bzt\d|vethernet|hyper-v)/i

/** APIPA 链路本地地址（169.254.x.x）：手机同样访问不到 */
function isLinkLocal(ip: string) {
  return /^169\.254\./.test(ip)
}

/**
 * 网段优先级：越靠前越可能是「手机连同一个 WiFi 能直达」的那个网段。
 * 家庭/办公局域网绝大多数是 192.168.x.x 或 10.x.x.x。
 */
function segmentRank(ip: string): number {
  if (ip.startsWith('192.168.')) return 0
  if (ip.startsWith('10.')) return 1
  // 172.16.0.0/12 是私网；172.17~172.31 常见于 Docker bridge，故排在最后
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 3
  return 2
}

/**
 * 列出本机所有非虚拟网卡的局域网 IPv4，已去重并按可用性排序。
 *
 * @returns 形如 ['192.168.1.23', '10.0.0.5']；探测不到时返回空数组
 */
export function listLanIPv4(): string[] {
  const interfaces = os.networkInterfaces()
  const hits: { ip: string; rank: number }[] = []

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs || !addrs.length) continue
    if (VIRTUAL_IFACE.test(name)) continue

    for (const addr of addrs) {
      // Node 18+ 的 family 是字符串 'IPv4'，更早版本是数字 4
      const isV4 = addr.family === 'IPv4' || (addr.family as unknown as number) === 4
      if (!isV4) continue
      if (addr.internal) continue
      const ip = addr.address
      if (!ip || isLinkLocal(ip)) continue
      hits.push({ ip, rank: segmentRank(ip) })
    }
  }

  hits.sort((a, b) => a.rank - b.rank || a.ip.localeCompare(b.ip))
  return [...new Set(hits.map((h) => h.ip))]
}
