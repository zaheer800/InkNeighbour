import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ShopPage from '../../pages/ShopPage'
import { supabase } from '../../lib/supabase'

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual }
})

const OWNER = {
  id: 'owner-uuid',
  name: 'Zaheer Khan',
  shop_name: 'Zaheer Prints',
  status: 'active',
  bw_rate: 200,
  color_rate: 500,
  delivery_fee: 0,
  upi_id: null,
  accept_cash: true,
  country_code: 'IN',
  phone: '9876543210',
  max_active_jobs: 5,
  provider_type: 'home',
  manual_state: 'ON',
  system_override: null,
  override_expires_at: null,
  feedback: []
}

const SOCIETY_DATA = {
  id: 'soc-uuid', slug: 'sunshine-apartments', name: 'Sunshine Apartments', postal_code: '560001',
  owners: [OWNER]
}

function mockShopLookup(reliabilityRow) {
  supabase.from
    .mockReturnValueOnce({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: SOCIETY_DATA, error: null })
    })
    .mockReturnValueOnce({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: reliabilityRow, error: null })
    })
}

function renderShopPage() {
  return render(
    <MemoryRouter initialEntries={['/sunshine-apartments']}>
      <Routes>
        <Route path="/:slug" element={<ShopPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ShopPage — reliability stats minimum-sample gate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hides the score and avg-response stats below 5 total jobs, but still shows completed jobs', async () => {
    mockShopLookup({
      reliability_score: 92, avg_response_minutes: 4, completed_jobs: 3, total_jobs: 3,
      active_jobs_count: 0, max_active_jobs: 5
    })
    renderShopPage()

    expect(await screen.findByText('Orders done')).toBeInTheDocument()
    expect(screen.queryByText('Reliable')).not.toBeInTheDocument()
    expect(screen.queryByText('Avg response')).not.toBeInTheDocument()
  })

  it('shows the score and avg-response stats once total jobs reach 5', async () => {
    mockShopLookup({
      reliability_score: 92, avg_response_minutes: 4, completed_jobs: 6, total_jobs: 6,
      active_jobs_count: 0, max_active_jobs: 5
    })
    renderShopPage()

    await waitFor(() => expect(screen.getByText('Reliable')).toBeInTheDocument())
    expect(screen.getByText('92%')).toBeInTheDocument()
    expect(screen.getByText('Avg response')).toBeInTheDocument()
    expect(screen.getByText('~4m')).toBeInTheDocument()
  })
})
