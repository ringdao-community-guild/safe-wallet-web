import walletConnect from '@web3-onboard/walletconnect'
import { chainBuilder } from '@/tests/builders/chains'
import { getSupportedWallets } from '../wallets'

jest.mock('@web3-onboard/injected-wallets', () => jest.fn())
jest.mock('@/config/constants', () => ({ ...jest.requireActual('@/config/constants'), WC_PROJECT_ID: 'test' }))

beforeEach(() => {
  jest.clearAllMocks()
})

it('offers Ethereum and the current chain without requiring either for WalletConnect pairing', () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false })
  getSupportedWallets(chainBuilder().with({ chainId: '46', disabledWallets: [] }).build())

  const [options] = jest.mocked(walletConnect).mock.calls[0]
  expect(options.optionalChains).toEqual([46, 1])
  expect(options.requiredChains).toBeUndefined()
})

it('does not duplicate Ethereum when the current chain is Ethereum', () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false })
  getSupportedWallets(chainBuilder().with({ chainId: '1', disabledWallets: [] }).build())

  const [options] = jest.mocked(walletConnect).mock.calls[0]
  expect(options.optionalChains).toEqual([1])
  expect(options.requiredChains).toBeUndefined()
})
