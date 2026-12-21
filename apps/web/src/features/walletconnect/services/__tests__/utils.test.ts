import { getSupportedEip155ChainIds, splitError } from '../utils'

describe('WalletConnect utils', () => {
  it('only offers networks that satisfy all required chains with one Safe', () => {
    const namespace = { methods: ['personal_sign'], events: [] }
    const optional = { eip155: { ...namespace, chains: ['eip155:46'] } }
    expect(getSupportedEip155ChainIds({}, optional)).toEqual(['eip155:46'])
    expect(getSupportedEip155ChainIds({ 'eip155:1': namespace }, optional)).toEqual(['eip155:1'])
    expect(
      getSupportedEip155ChainIds({ eip155: { ...namespace, chains: ['eip155:1', 'eip155:46'] } }, optional),
    ).toEqual([])
  })

  describe('splitError', () => {
    it('should return the error summary and detail', () => {
      const error = new Error('WalletConnect failed to switch chain: { session: "0x1234", chainId: 1 }')
      const [summary, detail] = splitError(error.message)
      expect(summary).toEqual('WalletConnect failed to switch chain')
      expect(detail).toEqual('{ session: "0x1234", chainId: 1 }')
    })

    it('should return the error summary if no details', () => {
      const error = new Error('WalletConnect failed to switch chain')
      const [summary, detail] = splitError(error.message)
      expect(summary).toEqual('WalletConnect failed to switch chain')
      expect(detail).toBeUndefined()
    })
  })
})
