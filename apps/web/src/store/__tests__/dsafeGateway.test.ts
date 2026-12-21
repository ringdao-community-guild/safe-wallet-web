import { getAllOwnedSafes } from '@safe-global/safe-gateway-typescript-sdk'
import {
  deleteSafeDelegate,
  getDelegates,
  postDelegate,
  postDelegateV2,
  deleteDelegateV2,
} from '@safe-global/safe-client-gateway-sdk'
import type { JsonRpcSigner } from 'ethers'
import type { ConnectedWallet } from '@/hooks/wallets/useOnboard'
import { signProposer } from '@/features/proposers/utils/utils'
import useAllOwnedSafes from '@/features/myAccounts/hooks/useAllOwnedSafes'
import { useAddProposerMutation, useDeleteProposerMutation, useGetProposersQuery } from '@/store/api/gateway'
import { act, renderHook, waitFor } from '@/tests/test-utils'

jest.mock('@/config/gateway', () => ({ ...jest.requireActual('@/config/gateway'), IS_DSAFE_GATEWAY: true }))
jest.mock('@safe-global/safe-gateway-typescript-sdk', () => ({
  ...jest.requireActual('@safe-global/safe-gateway-typescript-sdk'),
  getAllOwnedSafes: jest.fn(),
}))

describe('DSafe gateway', () => {
  const address = '0x0000000000000000000000000000000000000123'

  it.each(['WalletConnect', 'MetaMask', 'Trezor'])(
    'uses v1 delegate signatures and Safe-scoped writes for %s',
    async (label) => {
      const delegate = '0x0000000000000000000000000000000000000456'
      const delegator = '0x0000000000000000000000000000000000000789'
      const signature = `0x${'00'.repeat(64)}1b`
      const signMessage = jest.fn().mockResolvedValue(signature)
      const now = jest.spyOn(Date, 'now').mockReturnValue(3600001)
      const signed = await signProposer(
        '46',
        delegate,
        { label } as ConnectedWallet,
        { signMessage } as unknown as JsonRpcSigner,
      )
      now.mockRestore()
      expect(signMessage).toHaveBeenCalledWith(`${delegate}1`)
      expect(signed).toEqual({ signature, shouldEthSign: true })

      const { result } = renderHook(() => [useAddProposerMutation()[0], useDeleteProposerMutation()[0]] as const)
      const args = { chainId: '46', safeAddress: address, delegator, ...signed }
      await act(async () => {
        await result.current[0]({ ...args, delegate, label }).unwrap()
        await result.current[1]({ ...args, delegateAddress: delegate }).unwrap()
      })
      expect(postDelegate).toHaveBeenCalledWith({
        params: { path: { chainId: '46' } },
        body: { safe: address, delegate, delegator, label, signature },
      })
      expect(deleteSafeDelegate).toHaveBeenCalledWith({
        params: { path: { chainId: '46', safeAddress: address, delegateAddress: delegate } },
        body: { safe: address, delegate, signature },
      })
      expect(postDelegateV2).not.toHaveBeenCalled()
      expect(deleteDelegateV2).not.toHaveBeenCalled()
    },
  )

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
