import { DomainError } from '../domain/errors.js';

export function createSeatService(repository) {
  return {
    async releaseSeats(tierId, quantity) {
      const tier = await repository.releaseSeats(tierId, quantity);
      if (!tier) {
        throw new DomainError('INVALID_STATE', `Could not release ${quantity} seat(s) from tier ${tierId}`);
      }
      return tier;
    },
  };
}
