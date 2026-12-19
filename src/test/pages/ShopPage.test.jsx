import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ShopPage from '../../pages/ShopPage'
import { supabase } from '../../lib/supabase'

// Use actual react-router for this test — we need useParams to work
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual }
})

const HOME_OWNER = {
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
  owners: [HOME_OWNER]
}

function mockShopLookup() {
  supabase.from
    .mockReturnValueOnce({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: SOCIETY_DATA, error: null })
    })
    .mockReturnValueOnce({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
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

async function fillStep0(phone) {
  await screen.findByLabelText(/shop\.name_label/)
  fireEvent.change(screen.getByLabelText(/shop\.name_label/), { target: { value: 'Jane Doe' } })
  fireEvent.change(screen.getByLabelText(/Flat number/), { target: { value: 'B-302' } })
  fireEvent.change(screen.getByLabelText(/shop\.phone_label/), { target: { value: phone } })
  fireEvent.click(screen.getByText('Continue'))
}

describe('ShopPage — customer phone validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a phone number that fails the country phone_regex', async () => {
    mockShopLookup()
    renderShopPage()

    await fillStep0('1234567890') // starts with 1, not 6-9 — invalid for IN
    expect(await screen.findByText('register.validation_phone')).toBeInTheDocument()
  })

  it('accepts a valid phone number and advances to the next step', async () => {
    mockShopLookup()
    renderShopPage()

    await fillStep0('9876543210')
    await waitFor(() => expect(screen.queryByText('register.validation_phone')).not.toBeInTheDocument())
    expect(await screen.findByText('Upload document')).toBeInTheDocument()
  })

  it('ignores spaces in the phone number before validating', async () => {
    mockShopLookup()
    renderShopPage()

    await fillStep0('98765 43210')
    await waitFor(() => expect(screen.queryByText('register.validation_phone')).not.toBeInTheDocument())
    expect(await screen.findByText('Upload document')).toBeInTheDocument()
  })
})

describe('ShopPage — shop not found', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows nav and a link back to find instead of a bare message', async () => {
    supabase.from
      .mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
      })
      .mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
      })
    renderShopPage()

    expect(await screen.findByText('errors.shop_not_found')).toBeInTheDocument()
    expect(screen.getByText('nav.find_printer').closest('a')).toHaveAttribute('href', '/find')
  })
})
