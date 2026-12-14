export async function charge({ decline = false } = {}) {
  return decline ? { status: 'declined' } : { status: 'success' };
}

export const mockPaymentGateway = { charge };
