import type { ConnectedWallet } from './useOnboard'
import { isWalletConnect } from '@/utils/wallets'

type Connector = {
  chainId: number
  session?: { namespaces: Record<string, { chains?: string[]; accounts: string[]; methods: string[] }> }
  on: (event: 'session_update', listener: () => void) => void
  removeListener: (event: 'session_update', listener: () => void) => void
}

export const getConnector = (wallet: ConnectedWallet) =>
  isWalletConnect(wallet) ? (wallet.provider as unknown as { connector?: Connector }).connector : undefined

export const isWalletReady = (wallet: ConnectedWallet, chainId: string, method?: string): boolean => {
  if (wallet.chainId !== chainId) return false
  if (!isWalletConnect(wallet)) return true

  const connector = getConnector(wallet)
  const network = `eip155:${chainId}`
  const namespaces = connector?.session?.namespaces
  const namespace = namespaces?.[network] ?? namespaces?.eip155
  return Boolean(
    connector?.chainId === Number(chainId) &&
      namespace &&
      (!namespace.chains || namespace.chains.includes(network)) &&
      namespace.accounts.some((account) => account.toLowerCase() === `${network}:${wallet.address.toLowerCase()}`) &&
      (!method || namespace.methods.includes(method)),
  )
}

export const guardWalletConnect = (wallet: ConnectedWallet, chainId: string): ConnectedWallet => {
  if (!isWalletConnect(wallet)) return wallet
  const provider = Object.create(wallet.provider) as ConnectedWallet['provider']
  provider.request = async (request) => {
    if (
      /^(personal_sign|eth_sign|eth_send|wallet_send)/.test(request.method) &&
      !isWalletReady(wallet, chainId, request.method)
    ) {
      throw new Error(`Switch to chain ${chainId} and reconnect your wallet to authorize ${request.method}.`)
    }
    return wallet.provider.request(request)
  }
  return { ...wallet, provider }
}
