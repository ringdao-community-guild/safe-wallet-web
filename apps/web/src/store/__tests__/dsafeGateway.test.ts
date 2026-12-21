import { getAllOwnedSafes } from '@safe-global/safe-gateway-typescript-sdk'
import { getDelegates } from '@safe-global/safe-client-gateway-sdk'
import useAllOwnedSafes from '@/features/myAccounts/hooks/useAllOwnedSafes'
import { useGetProposersQuery } from '@/store/api/gateway'
import { renderHook, waitFor } from '@/tests/test-utils'

jest.mock('@/config/gateway', () => ({ ...jest.requireActual('@/config/gateway'), IS_DSAFE_GATEWAY: true }))
jest.mock('@safe-global/safe-gateway-typescript-sdk', () => ({
  ...jest.requireActual('@safe-global/safe-gateway-typescript-sdk'),
  getAllOwnedSafes: jest.fn(),
}))

describe('DSafe gateway', () => {
  const address = '0x0000000000000000000000000000000000000123'

  it('loads the chain-indexed v1 owner response', async () => {
    const safes = { '46': [address] }
    jest.mocked(getAllOwnedSafes).mockResolvedValueOnce(safes)
    const { result } = renderHook(() => useAllOwnedSafes(address))

    await waitFor(() => expect(result.current[0]).toEqual(safes))
    expect(getAllOwnedSafes).toHaveBeenCalledWith(address)
  })

  it('queries v1 delegates for the selected Safe', async () => {
    const delegate = { safe: address, delegate: address, delegator: address, label: 'Proposer' }
    jest.mocked(getDelegates).mockResolvedValueOnce({ results: [delegate], next: null, previous: null })
    const { result } = renderHook(() => useGetProposersQuery({ chainId: '46', safeAddress: address }))

    await waitFor(() => expect(result.current.data?.results).toEqual([delegate]))
    expect(getDelegates).toHaveBeenCalledWith({ params: { path: { chainId: '46' }, query: { safe: address } } })
  })
})
