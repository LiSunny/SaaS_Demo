import { ref } from 'vue'
import { getNetworkAddresses } from '@/api/test-data'

/**
 * useShareAddress.ts — 生成「手机扫码访问」用的页面地址
 *
 * 全自动，无需任何手工配置：
 *  - 当前页面不是回环地址（正式域名 / 已用内网 IP 访问）→ 直接用当前 origin
 *  - 当前页面是 localhost → 用服务端探测到的局域网 IPv4，套上当前页面的协议与端口
 *
 * 端口必须沿用「当前页面」的端口而不是后端端口：手机访问的是前端页面，
 * 本地开发时前端在 3200、后端在 3201，混用会导致扫码打不开。
 */

/** 回环地址：手机访问不到，必须换成局域网 IP */
function isLoopbackHost(host: string) {
  return host === 'localhost' || host === '::1' || host === '[::1]' || /^127\./.test(host)
}

/** 用裸 IP 拼出与当前页面同协议、同端口的 origin */
function originWithIp(ip: string) {
  const loc = window.location
  const proto = loc.protocol === 'https:' ? 'https' : 'http'
  const port = loc.port
  const defaultPort = proto === 'https' ? '443' : '80'
  return port && port !== defaultPort ? `${proto}://${ip}:${port}` : `${proto}://${ip}`
}

export function useShareAddress(path = '/test-data') {
  /** 候选地址（多网卡时按可用性排序，用户可手动切换） */
  const candidates = ref<string[]>([])
  /** 当前生效地址 */
  const current = ref('')
  const loading = ref(false)
  /** 探测失败（探测不到局域网 IP）——此时二维码指向 localhost，手机多半打不开 */
  const failed = ref(false)
  /** 当前页面地址手机是否已可直接访问（正式域名 / 内网 IP 访问） */
  const directlyReachable = !isLoopbackHost(window.location.hostname)

  async function load() {
    loading.value = true
    failed.value = false
    try {
      if (directlyReachable) {
        candidates.value = [`${window.location.origin}${path}`]
      } else {
        const ips = await getNetworkAddresses()
        candidates.value = ips.map((ip) => `${originWithIp(ip)}${path}`)
        if (!candidates.value.length) {
          // 探测不到局域网 IP：退回到当前地址，但要提示用户手机可能打不开
          candidates.value = [`${window.location.origin}${path}`]
          failed.value = true
        }
      }
      current.value = candidates.value[0]
    } catch {
      candidates.value = [`${window.location.origin}${path}`]
      current.value = candidates.value[0]
      failed.value = true
    } finally {
      loading.value = false
    }
  }

  /** 手动切换到另一个候选地址（多网卡 / 多个网段时用） */
  function pick(url: string) {
    if (url) current.value = url
  }

  return { candidates, current, loading, failed, load, pick, directlyReachable }
}
