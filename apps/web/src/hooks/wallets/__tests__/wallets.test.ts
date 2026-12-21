import walletConnect from '@web3-onboard/walletconnect'
import { chainBuilder } from '@/tests/builders/chains'
import { getSupportedWallets } from '../wallets'

jest.mock('@web3-onboard/injected-wallets', () => jest.fn())
jest.mock('@/config/constants', () => ({ ...jest.requireActual('@/config/constants'), WC_PROJECT_ID: 'test' }))

it('offers the current chain without requiring it for WalletConnect pairing', () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false })
  getSupportedWallets(chainBuilder().with({ chainId: '46', disabledWallets: [] }).build())

  const [options] = jest.mocked(walletConnect).mock.calls[0]
  expect(options.optionalChains).toEqual([46])
  expect(options.requiredChains).toBeUndefined()
})
