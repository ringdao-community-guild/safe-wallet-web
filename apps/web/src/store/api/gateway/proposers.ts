import { buildQueryFn, gatewayApi } from '@/store/api/gateway/index'
import { IS_DSAFE_GATEWAY } from '@/config/gateway'
import { type fakeBaseQuery } from '@reduxjs/toolkit/query/react'
import type { EndpointBuilder } from '@reduxjs/toolkit/query/react'
import {
  deleteDelegate,
  deleteDelegateV2,
  deleteSafeDelegate,
  getDelegates as getDelegatesV1,
  postDelegate,
  postDelegateV2,
} from '@safe-global/safe-client-gateway-sdk'
import { getDelegates } from '@safe-global/safe-gateway-typescript-sdk'
import type { Delegate, DelegateResponse } from '@safe-global/safe-gateway-typescript-sdk/dist/types/delegates'

export const proposerEndpoints = (
  builder: EndpointBuilder<ReturnType<typeof fakeBaseQuery<Error>>, 'OwnedSafes' | 'Submissions', 'gatewayApi'>,
) => ({
  getProposers: builder.query<DelegateResponse, { chainId: string; safeAddress: string }>({
    queryFn({ chainId, safeAddress }) {
      if (IS_DSAFE_GATEWAY) {
        return buildQueryFn(async () => {
          const page = await getDelegatesV1({ params: { path: { chainId }, query: { safe: safeAddress } } })
          return {
            next: page.next ?? undefined,
            previous: page.previous ?? undefined,
            results: page.results.map((delegate) => ({ ...delegate, safe: delegate.safe ?? undefined })),
          }
        })
      }
      return buildQueryFn(() => getDelegates(chainId, { safe: safeAddress }))
    },
  }),
  deleteProposer: builder.mutation<
    void,
    {
      chainId: string
      safeAddress: string
      delegateAddress: string
      delegator: string
      signature: string
      shouldEthSign: boolean
    }
  >({
    queryFn({ chainId, safeAddress, delegateAddress, delegator, signature, shouldEthSign }) {
      if (IS_DSAFE_GATEWAY) {
        const path = { chainId, safeAddress, delegateAddress }
        return buildQueryFn(() =>
          deleteSafeDelegate({
            params: { path },
            body: { delegate: delegateAddress, safe: safeAddress, signature },
          }),
        )
      }
      const options = {
        params: { path: { chainId, delegateAddress } },
        body: { safe: safeAddress, signature, delegator },
      }
      return buildQueryFn(() =>
        shouldEthSign
          ? deleteDelegate({ params: options.params, body: { ...options.body, delegate: delegateAddress } })
          : deleteDelegateV2(options),
      )
    },
    // Optimistically update the cache and roll back in case the mutation fails
    async onQueryStarted({ chainId, safeAddress, delegateAddress, delegator }, { dispatch, queryFulfilled }) {
      const patchResult = dispatch(
        gatewayApi.util.updateQueryData('getProposers', { chainId, safeAddress }, (draft) => {
          draft.results = draft.results.filter(
            (delegate: Delegate) => delegate.delegate !== delegateAddress || delegate.delegator !== delegator,
          )
        }),
      )
      try {
        await queryFulfilled
      } catch {
        patchResult.undo()
      }
    },
  }),
  addProposer: builder.mutation<
    Delegate,
    {
      chainId: string
      safeAddress: string
      delegate: string
      delegator: string
      label: string
      signature: string
      shouldEthSign: boolean
    }
  >({
    queryFn({ chainId, safeAddress, delegate, delegator, label, signature, shouldEthSign }) {
      const options = {
        params: { path: { chainId } },
        body: { delegate, delegator, label, signature, safe: safeAddress },
      }

      return buildQueryFn(() => (IS_DSAFE_GATEWAY || shouldEthSign ? postDelegate(options) : postDelegateV2(options)))
    },
    // Optimistically update the cache and roll back in case the mutation fails
    async onQueryStarted({ chainId, safeAddress, delegate, delegator, label }, { dispatch, queryFulfilled }) {
      const patchResult = dispatch(
        gatewayApi.util.updateQueryData('getProposers', { chainId, safeAddress }, (draft) => {
          const existingProposer = draft.results.findIndex(
            (proposer: Delegate) => proposer.delegate === delegate && delegator === proposer.delegator,
          )

          if (existingProposer !== -1) {
            // Update the existing delegate's label
            draft.results[existingProposer] = {
              ...draft.results[existingProposer],
              label,
            }
          } else {
            draft.results.push({ delegate, delegator, label, safe: safeAddress })
          }
        }),
      )
      try {
        await queryFulfilled
      } catch {
        patchResult.undo()
      }
    },
  }),
})
