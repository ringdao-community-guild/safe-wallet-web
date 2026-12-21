import type { AsyncResult } from '@safe-global/utils/hooks/useAsync'
import type { OwnersGetAllSafesByOwnerV2ApiResponse } from '@safe-global/store/gateway/AUTO_GENERATED/owners'
import { useOwnersGetAllSafesByOwnerV2Query } from '@safe-global/store/gateway/AUTO_GENERATED/owners'
import { asError } from '@safe-global/utils/services/exceptions/utils'
import { IS_DSAFE_GATEWAY } from '@/config/gateway'
import { useGetAllOwnedSafesQuery } from '@/store/api/gateway'

const useAllOwnedSafes = (address: string): AsyncResult<OwnersGetAllSafesByOwnerV2ApiResponse> => {
  const legacy = useGetAllOwnedSafesQuery({ walletAddress: address }, { skip: !IS_DSAFE_GATEWAY || !address })
  const current = useOwnersGetAllSafesByOwnerV2Query({ ownerAddress: address }, { skip: IS_DSAFE_GATEWAY || !address })
  const { currentData, error, isLoading } = IS_DSAFE_GATEWAY ? legacy : current

  return [address ? currentData : undefined, asError(error), isLoading]
}

export default useAllOwnedSafes
