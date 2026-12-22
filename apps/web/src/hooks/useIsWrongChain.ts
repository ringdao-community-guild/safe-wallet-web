import useChainId from '@/hooks/useChainId'
import useWallet from '@/hooks/wallets/useWallet'
import { isWalletReady } from './wallets/walletConnectSession'

const useIsWrongChain = (): boolean => {
  const chainId = useChainId()
  const wallet = useWallet()
  return !wallet || !chainId ? false : !isWalletReady(wallet, chainId)
}

export default useIsWrongChain
