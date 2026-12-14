export async function charge({ decline = false } = {}) {
  return decline ? { status: 'declined' } : { status: 'success' };
}

export async function refund({ amountCents }) {
  return { status: 'success', amountCents };
}

export const mockPaymentGateway = { charge, refund };
