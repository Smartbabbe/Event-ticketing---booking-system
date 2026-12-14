import { createBookingService } from '../services/bookingService.js';
import { createSeatService } from '../services/seatService.js';
import { createWaitlistService } from '../services/waitlistService.js';
import { mockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { systemClock } from '../lib/clock.js';

export function createMaintenanceJob({
  repository,
  paymentGateway = mockPaymentGateway,
  clock = systemClock,
}) {
  const seats = createSeatService(repository);
  const waitlist = createWaitlistService(repository, { clock });
  const bookings = createBookingService(repository, paymentGateway, {
    clock,
    seatService: seats,
    waitlistService: waitlist,
  });

  return {
    async run() {
      const now = clock.now();
      const [pendingBookings, expiredOffers] = await Promise.all([
        repository.listPendingBookings(),
        repository.listExpiredWaitlistOffers(now.toISOString()),
      ]);
      let bookingsExpired = 0;
      let offersExpired = 0;

      for (const booking of pendingBookings) {
        if (await bookings.expirePendingBooking(booking.reference, now)) bookingsExpired += 1;
      }
      for (const offer of expiredOffers) {
        if (await waitlist.expireOffer(offer.id, now)) offersExpired += 1;
      }

      return { bookingsExpired, offersExpired };
    },
  };
}
