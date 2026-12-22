import type { ConnectedWallet } from '@/hooks/wallets/useOnboard'
import { getSafeSDK } from '@/hooks/coreSDK/safeCoreSDK'
import { getChainConfig } from '@safe-global/safe-gateway-typescript-sdk'
import { getConnectedWallet } from '@/hooks/wallets/useOnboard'
import { isHardwareWallet, isWalletConnect } from '@/utils/wallets'
import { getSafeSDKWithSigner, switchWalletChain } from './sdk'
import { guardWalletConnect, isWalletReady } from '@/hooks/wallets/walletConnectSession'

jest.mock('@/hooks/coreSDK/safeCoreSDK', () => ({
  getSafeSDK: jest.fn(),
}))
jest.mock('@safe-global/protocol-kit', () => ({
  SafeProvider: jest.fn(),
  SigningMethod: { ETH_SIGN_TYPED_DATA: 'eth_signTypedData' },
}))
jest.mock('@safe-global/protocol-kit/dist/src/utils', () => ({
  generatePreValidatedSignature: jest.fn(),
  isSafeMultisigTransactionResponse: jest.fn(),
  sameString: jest.fn(),
}))
jest.mock('@safe-global/safe-gateway-typescript-sdk', () => ({
  getChainConfig: jest.fn(),
}))
jest.mock('@/hooks/wallets/useOnboard', () => ({
  connectWallet: jest.fn(),
  getConnectedWallet: jest.fn(),
}))
jest.mock('@/utils/wallets', () => ({
  isHardwareWallet: jest.fn(),
  isWalletConnect: jest.fn(),
}))

const address = '0x0000000000000000000000000000000000000001'
const createWallet = () => ({
  label: 'WalletConnect',
  chainId: '1',
  address,
  provider: {
    request: jest.fn(),
    connector: {
      chainId: 1,
      session: {
        namespaces: {
          eip155: {
            chains: ['eip155:1'],
            accounts: [`eip155:1:${address}`],
            methods: ['personal_sign'],
          },
        },
      },
    },
  },
})

const createOnboard = (wallet: ConnectedWallet) => ({
  state: { get: () => ({ wallets: [wallet] }) },
})

describe('switchWalletChain', () => {
  beforeEach(() => {
    jest.mocked(isHardwareWallet).mockReturnValue(false)
    jest.mocked(isWalletConnect).mockReturnValue(true)
    jest.mocked(getConnectedWallet).mockImplementation((wallets) => wallets[0] as never)
  })

  it('rejects when the wallet refuses the switch instead of returning the wrong-chain wallet', async () => {
    const wallet = createWallet()
    jest.mocked(wallet.provider.request).mockRejectedValue({ code: 4001 })
    const onboard = createOnboard(wallet)

    await expect(switchWalletChain(onboard as never, '46')).rejects.toEqual({ code: 4001 })
  })

  it('adds an unknown chain and resolves only after Onboard reports the target chain', async () => {
    const wallet = createWallet()
    const onboard = createOnboard(wallet)
    jest.mocked(getChainConfig).mockResolvedValue({
      chainName: 'Darwinia Network',
      nativeCurrency: { name: 'RING', symbol: 'RING', decimals: 18 },
      publicRpcUri: { value: 'https://rpc.darwinia.network' },
      blockExplorerUriTemplate: { address: 'https://explorer.darwinia.network/address/{{address}}' },
    } as never)
    jest
      .mocked(wallet.provider.request)
      .mockRejectedValueOnce({ code: 4902 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('0x1')
      .mockImplementationOnce(async () => {
        wallet.chainId = '46'
        wallet.provider.connector.chainId = 46
        setTimeout(() => {
          const namespace = wallet.provider.connector.session.namespaces.eip155
          namespace.chains.push('eip155:46')
          namespace.accounts.push(`eip155:46:${address}`)
        }, 10)
        return null
      })

    await expect(switchWalletChain(onboard as never, '46')).resolves.toBe(wallet)
    expect(wallet.provider.request).toHaveBeenLastCalledWith({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x2e' }],
    })
    expect(wallet.provider.request).toHaveBeenNthCalledWith(1, {
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x2e' }],
    })
    expect(wallet.provider.request).toHaveBeenNthCalledWith(2, {
      method: 'wallet_addEthereumChain',
      params: [
        expect.objectContaining({
          chainId: '0x2e',
          chainName: 'Darwinia Network',
          rpcUrls: ['https://rpc.darwinia.network'],
        }),
      ],
    })
  })
})

describe('WalletConnect authorization', () => {
  beforeEach(() => {
    jest.mocked(isWalletConnect).mockReturnValue(true)
  })

  it.each(['personal_sign', 'eth_signTypedData_v4', 'eth_sendTransaction'])(
    'blocks %s even after a local chain change',
    async (method) => {
      const wallet = createWallet()
      const guarded = guardWalletConnect(wallet, '46')
      await expect(guarded.provider.request({ method })).rejects.toThrow('Switch to chain 46')
      wallet.chainId = '46'
      wallet.provider.connector.chainId = 46
      wallet.provider.connector.session.namespaces.eip155.chains.push('eip155:46')
      expect(isWalletReady(wallet, '46')).toBe(false)
      await expect(guarded.provider.request({ method })).rejects.toThrow('reconnect')
      expect(wallet.provider.request).not.toHaveBeenCalled()
    },
  )

  it('only forwards approved methods for the active account', async () => {
    const wallet = createWallet()
    const guarded = guardWalletConnect(wallet, '1')
    await guarded.provider.request({ method: 'personal_sign' })
    await expect(guarded.provider.request({ method: 'eth_sendTransaction' })).rejects.toThrow('authorize')
    expect(wallet.provider.request).toHaveBeenCalledTimes(1)
  })

  it('stops waiting if the wallet never approves the target', async () => {
    jest.useFakeTimers()
    try {
      const wallet = createWallet()
      jest.mocked(getConnectedWallet).mockReturnValue(wallet)
      const result = expect(switchWalletChain(createOnboard(wallet) as never, '46')).rejects.toThrow('reconnect')
      await jest.advanceTimersByTimeAsync(5100)
      await result
    } finally {
      jest.useRealTimers()
    }
  })
})

describe('getSafeSDKWithSigner', () => {
  it('blocks Safe signing when the wallet provider remains on another chain', async () => {
    const sdk = { getChainId: jest.fn().mockResolvedValue(46n), connect: jest.fn() }
    jest.mocked(getSafeSDK).mockReturnValue(sdk as never)
    const provider = { request: jest.fn().mockResolvedValue('0x1') }

    await expect(getSafeSDKWithSigner(provider as never)).rejects.toThrow('Wallet connected to wrong chain')
    expect(sdk.connect).not.toHaveBeenCalled()
  })

  it('connects the signer only after the provider reports the Safe chain', async () => {
    const connectedSdk = {}
    const sdk = { getChainId: jest.fn().mockResolvedValue(46n), connect: jest.fn().mockResolvedValue(connectedSdk) }
    jest.mocked(getSafeSDK).mockReturnValue(sdk as never)
    const provider = { request: jest.fn().mockResolvedValue('0x2e') }

    await expect(getSafeSDKWithSigner(provider as never)).resolves.toBe(connectedSdk)
    expect(sdk.connect).toHaveBeenCalledWith({ provider })
  })
})
