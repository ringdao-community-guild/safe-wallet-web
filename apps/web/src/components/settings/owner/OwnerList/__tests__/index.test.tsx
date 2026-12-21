import { render } from '@/tests/test-utils'
import * as contracts from '@safe-global/store/gateway/AUTO_GENERATED/contracts'
import { OwnerList } from '..'

jest.mock('@/config/gateway', () => ({ ...jest.requireActual('@/config/gateway'), IS_DSAFE_GATEWAY: true }))
jest.mock('@/hooks/useSafeInfo', () => () => ({
  safe: {
    chainId: '46',
    owners: [
      { value: '0x0000000000000000000000000000000000000123', name: 'Signer One' },
      { value: '0x0000000000000000000000000000000000000456' },
    ],
  },
}))

it('displays DSafe signers without looking up every address as a contract', () => {
  const lookup = jest.spyOn(contracts, 'useContractsGetContractV1Query')
  const view = render(<OwnerList />)

  expect(view.getByText('Signer One')).toBeInTheDocument()
  expect(view.getByText(/00000456/)).toBeInTheDocument()
  expect(lookup).not.toHaveBeenCalled()
})
